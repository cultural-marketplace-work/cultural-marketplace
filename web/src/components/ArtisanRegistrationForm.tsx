'use client';

import { useRef, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { compressImage, fileToDataUrl, dataUrlToFile } from '@/lib/imageCompress';
import { extractOcrFields, type OcrApplicantFields } from '@/lib/ocrFields';
import { prepareOcrCanvases, releaseOcrCanvas, rotateCanvas } from '@/lib/ocrPreprocess';
import { VALID_ARTISAN_ID_TYPES } from '@/lib/validArtisanIdTypes';
import {
  createLivenessSession,
  currentLivenessPrompt,
  processLivenessFrame,
  type LivenessChallenge,
  type LivenessSession,
} from '@/lib/livenessChallenges';
import ArtisanHeader from '@/components/ArtisanHeader';
import RegistrationRoleTabs from '@/components/RegistrationRoleTabs';
import WeaveDivider from '@/components/WeaveDivider';
import { LogoLoading, LogoLoadingOverlay } from '@/components/LogoLoading';
import { ArtisanLanguageProvider, type ArtisanMessages } from '@/components/ArtisanLanguageProvider';
import RegistrationLegalConsent from '@/app/auth/register/RegistrationLegalConsent';
import type Tesseract from 'tesseract.js';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';
import {
  ArrowRight,
  UserRound,
  Camera,
  ImagePlus,
  RefreshCw,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
  Home,
  Eye,
  EyeOff,
  LogIn,
  ShoppingBag,
  KeyRound,
  Languages,
  Mail,
  Phone,
  ShieldCheck,
  Fingerprint,
} from 'lucide-react';

type Step = 'account' | 'otp' | 'id' | 'details' | 'face' | 'credentials' | 'done';
type LivenessStatus = 'idle' | 'loading' | 'checking' | 'passed' | 'unavailable' | 'manual_review';

const DRAFT_STORAGE_KEY = 'cm_artisan_reg_draft_v2';
const ACCOUNT_FIELD_ICON_CLASS =
  'pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 transition-all duration-200 group-focus-within:scale-110 group-focus-within:text-crimson-700 motion-reduce:transition-none';

function getDetectedIdTypes(ocr: Partial<Record<'front' | 'back', OcrApplicantFields>> | null): string[] {
  return [...new Set(
    [ocr?.front?.detected_id_type, ocr?.back?.detected_id_type]
      .filter((value): value is string => Boolean(value?.trim()))
      .map((value) => value.trim()),
  )];
}

function getIdTypeValidationError(
  selectedType: string,
  ocr: Partial<Record<'front' | 'back', OcrApplicantFields>> | null,
): string | null {
  const detectedTypes = getDetectedIdTypes(ocr);
  if (detectedTypes.length === 0) {
    return 'We could not identify the ID type from your uploaded photos. Upload clearer photos before continuing.';
  }
  const mismatch = detectedTypes.find((detectedType) => detectedType !== selectedType);
  return mismatch
    ? `The selected ID type (${selectedType}) does not match the document type detected on the uploaded ID (${mismatch}). Select the correct type or upload the matching document.`
    : null;
}

function suppressTensorFlowLiteInfo() {
  const originalConsoleError = console.error;
  const filteredConsoleError: typeof console.error = (...args) => {
    if (
      typeof args[0] === 'string' &&
      args[0].startsWith('INFO: Created TensorFlow Lite XNNPACK delegate for CPU.')
    ) {
      return;
    }
    originalConsoleError.apply(console, args);
  };
  console.error = filteredConsoleError;

  return () => {
    if (console.error === filteredConsoleError) console.error = originalConsoleError;
  };
}

export default function ArtisanRegistrationForm({
  applicant,
  messages = {},
  termsAndConditions = '',
  privacyPolicy = '',
}: {
  applicant?: { name: string; email: string; phone: string | null; location?: string | null };
  messages?: ArtisanMessages;
  termsAndConditions?: string;
  privacyPolicy?: string;
} = {}) {
  const router = useRouter();
  const draftStorageKey = applicant ? `${DRAFT_STORAGE_KEY}_${applicant.email.toLowerCase()}` : DRAFT_STORAGE_KEY;
  const [step, setStep] = useState<Step>(applicant ? 'id' : 'account');
  const [form, setForm] = useState({
    name: applicant?.name ?? '',
    email: applicant?.email ?? '',
    preferred_language: 'en' as 'en' | 'ceb',
    password: '',
    phone: applicant?.phone ?? '',
    location: applicant?.location ?? '',
    id_type: '',
    craft_type: '',
    business_name: '',
    indigenous_affiliation: '',
    id_number: '',
    dob: '',
    id_expiry_date: '',
  });
  const t = (sourceText: string) => form.preferred_language === 'ceb'
    ? messages[sourceText] ?? sourceText
    : sourceText;
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [passwordConfirmationVisible, setPasswordConfirmationVisible] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [noMiddleName, setNoMiddleName] = useState(false);
  const [lastName, setLastName] = useState('');
  const [accountNoticeOpen, setAccountNoticeOpen] = useState(!applicant);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(Array(6).fill(''));
  const otp = otpDigits.join('');
  const [info, setInfo] = useState('');

  const [token, setToken] = useState('');
  const [services, setServices] = useState({ ocr: true, face: false, storage: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submissionDecision, setSubmissionDecision] = useState<'auto_approved' | 'manual_review'>('manual_review');
  const [draftRestored, setDraftRestored] = useState(false);

  // OCR state
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrHint, setOcrHint] = useState('');
  const [cachedOcr, setCachedOcr] = useState<Partial<Record<'front' | 'back', OcrApplicantFields>> | null>(null);
  const cachedOcrRef = useRef<Partial<Record<'front' | 'back', OcrApplicantFields>> | null>(null);
  const ocrRawTextRef = useRef<Partial<Record<'front' | 'back', string>>>({});
  const ocrWorkerRef = useRef<Promise<Tesseract.Worker> | null>(null);

  function updateCachedOcr(
    updater: (
      prev: Partial<Record<'front' | 'back', OcrApplicantFields>> | null
    ) => Partial<Record<'front' | 'back', OcrApplicantFields>> | null
  ) {
    const next = updater(cachedOcrRef.current);
    cachedOcrRef.current = next;
    setCachedOcr(next);
  }

  // Files
  const [idFront, setIdFront] = useState<File | null>(null);
  const [idBack, setIdBack] = useState<File | null>(null);
  const [selfie, setSelfie] = useState<File | null>(null);
  const [affiliationProof, setAffiliationProof] = useState<File | null>(null);
  const [productSamples, setProductSamples] = useState<File[]>([]);

  // Previews (Data URLs, safe across page reloads)
  const [idFrontPreview, setIdFrontPreview] = useState<string>('');
  const [idBackPreview, setIdBackPreview] = useState<string>('');
  const [affiliationProofPreview, setAffiliationProofPreview] = useState<string>('');
  const [productSamplePreviews, setProductSamplePreviews] = useState<string[]>([]);

  const [faceResult, setFaceResult] = useState<'idle' | 'matching' | 'match' | 'mismatch' | 'no_face' | 'manual_review'>('idle');
  const [faceMessage, setFaceMessage] = useState<string>('');
  const [livenessStatus, setLivenessStatus] = useState<LivenessStatus>('idle');
  const [livenessMessage, setLivenessMessage] = useState('');
  const [livenessChallengeOrder, setLivenessChallengeOrder] = useState<LivenessChallenge[]>([]);
  const [livenessCompleted, setLivenessCompleted] = useState<LivenessChallenge[]>([]);

  // Input refs
  const frontRef = useRef<HTMLInputElement>(null);
  const frontCameraRef = useRef<HTMLInputElement>(null);
  const backRef = useRef<HTMLInputElement>(null);
  const backCameraRef = useRef<HTMLInputElement>(null);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const affiliationProofRef = useRef<HTMLInputElement>(null);
  const productSamplesRef = useRef<HTMLInputElement>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const faceLandmarkerRef = useRef<FaceLandmarker | null>(null);
  const livenessSessionRef = useRef<LivenessSession | null>(null);
  const [camOn, setCamOn] = useState(false);
  const [camReady, setCamReady] = useState(false);
  const [camFacing, setCamFacing] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string>('');
  const idVideoRef = useRef<HTMLVideoElement>(null);
  const idStreamRef = useRef<MediaStream | null>(null);
  const [idCamSide, setIdCamSide] = useState<'front' | 'back' | null>(null);
  const [idCamReady, setIdCamReady] = useState(false);
  const [idCamOpening, setIdCamOpening] = useState(false);
  const [liveCamSupported, setLiveCamSupported] = useState(true);
  const [idCamError, setIdCamError] = useState('');
  const [idCamFallbackSide, setIdCamFallbackSide] = useState<'front' | 'back' | null>(null);

  useEffect(() => {
    const supported =
      typeof window !== 'undefined' &&
      window.isSecureContext &&
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia);
    setLiveCamSupported(supported);
  }, []);

  // 1. Accidental Refresh Recovery: Restore draft on initial page mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem(draftStorageKey);
      if (!saved) return;
      const data = JSON.parse(saved);
      if (data && typeof data === 'object') {
        setAccountNoticeOpen(data.step === 'account');
        if (data.form) {
          setForm((prev) => {
            const restored = { ...prev, ...data.form };
            if (typeof restored.id_number === 'string' && restored.id_number.trim().toUpperCase() === 'ENTITY') {
              restored.id_number = '';
            }
            return {
              ...restored,
              preferred_language: data.form.preferred_language === 'ceb' ? 'ceb' : 'en',
            };
          });
        }
        if (typeof data.firstName === 'string' && typeof data.lastName === 'string') {
          setFirstName(data.firstName);
          setLastName(data.lastName);
          setMiddleName(typeof data.middleName === 'string' ? data.middleName : '');
          setNoMiddleName(data.noMiddleName === true);
        } else if (typeof data.form?.name === 'string') {
          const [savedFirstName = '', ...savedLastName] = data.form.name.trim().split(/\s+/);
          setFirstName(savedFirstName);
          setLastName(savedLastName.join(' '));
          setMiddleName('');
          setNoMiddleName(false);
        }
        if (data.token) setToken(data.token);
        if (
          Array.isArray(data.livenessChallengeOrder) &&
          data.livenessChallengeOrder.length === 2 &&
          data.livenessChallengeOrder.includes('blink_twice') &&
          data.livenessChallengeOrder.includes('turn_both_sides')
        ) {
          setLivenessChallengeOrder(data.livenessChallengeOrder);
        }
        if (data.step === 'account' || data.step === 'otp' || data.step === 'id' || data.step === 'details' || data.step === 'face' || data.step === 'credentials') {
          setStep(data.step === 'credentials' ? 'face' : data.step);
        } else if (data.step === 'verify') {
          setStep('face');
        }
        if (data.cachedOcr) {
          cachedOcrRef.current = data.cachedOcr;
          setCachedOcr(data.cachedOcr);
        }
        if (data.ocrHint) setOcrHint(data.ocrHint);

        // Restore image previews & rebuild File objects
        if (data.idFrontPreview) {
          setIdFrontPreview(data.idFrontPreview);
          const f = dataUrlToFile(data.idFrontPreview, 'id-front.jpg');
          if (f) setIdFront(f);
        }
        if (data.idBackPreview) {
          setIdBackPreview(data.idBackPreview);
          const f = dataUrlToFile(data.idBackPreview, 'id-back.jpg');
          if (f) setIdBack(f);
        }
        if (data.affiliationProofPreview) {
          setAffiliationProofPreview(data.affiliationProofPreview);
          const f = dataUrlToFile(data.affiliationProofPreview, 'affiliation-proof.jpg');
          if (f) setAffiliationProof(f);
        }
        const savedSamplePreviews: string[] = Array.isArray(data.productSamplePreviews)
          ? data.productSamplePreviews.filter((preview: unknown): preview is string => typeof preview === 'string')
          : [data.s1Preview, data.s2Preview].filter((preview: unknown): preview is string => typeof preview === 'string');
        setProductSamplePreviews(savedSamplePreviews);
        setProductSamples(
          savedSamplePreviews
            .map((preview, index) => dataUrlToFile(preview, `product-sample-${index + 1}.jpg`))
            .filter((file): file is File => Boolean(file)),
        );

        setDraftRestored(true);
      }
    } catch {
      // Ignore corrupted local storage
    }
  }, []);

  // 2. Auto-save draft changes to localStorage
  useEffect(() => {
    if (step === 'done') {
      localStorage.removeItem(draftStorageKey);
      return;
    }
    const timer = setTimeout(() => {
      const basePayload = {
        step,
        form: { ...form, password: '' },
        firstName,
        middleName,
        noMiddleName,
        lastName,
        token,
        cachedOcr,
        ocrHint,
        livenessChallengeOrder,
      };
      const attempts = [
        {
          ...basePayload,
          idFrontPreview,
          idBackPreview,
          affiliationProofPreview,
          productSamplePreviews,
        },
        {
          ...basePayload,
          idFrontPreview,
          idBackPreview,
        },
        basePayload,
      ];
      for (const candidate of attempts) {
        try {
          localStorage.setItem(draftStorageKey, JSON.stringify(candidate));
          break;
        } catch {
          // Exceeded quota with large previews; retry with a lighter draft payload
        }
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [step, form, firstName, middleName, noMiddleName, lastName, token, cachedOcr, ocrHint, livenessChallengeOrder, idFrontPreview, idBackPreview, affiliationProofPreview, productSamplePreviews, draftStorageKey]);

  useEffect(() => {
    if (!accountNoticeOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountNoticeOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [accountNoticeOpen]);

  useEffect(() => {
    if (step === 'otp') otpInputRefs.current[0]?.focus();
  }, [step]);

  useEffect(() => {
    return () => {
      const workerPromise = ocrWorkerRef.current;
      ocrWorkerRef.current = null;
      if (workerPromise) {
        void workerPromise
          .then((worker) => worker.terminate())
          .catch((error) => console.error('Could not stop the local OCR worker:', error));
      }
    };
  }, []);

  function clearDraft() {
    localStorage.removeItem(draftStorageKey);
    setFirstName('');
    setLastName('');
    setPasswordConfirmation('');
    setPasswordVisible(false);
    setPasswordConfirmationVisible(false);
    setForm({
      name: applicant?.name ?? '', email: applicant?.email ?? '', password: '', phone: applicant?.phone ?? '',
      preferred_language: 'en',
      location: applicant?.location ?? '', id_type: '', craft_type: '', business_name: '',
      indigenous_affiliation: '', id_number: '', dob: '', id_expiry_date: '',
    });
    setToken('');
    setStep(applicant ? 'id' : 'account');
    cachedOcrRef.current = null;
    ocrRawTextRef.current = {};
    setCachedOcr(null);
    setOcrHint('');
    setIdFront(null); setIdBack(null); setSelfie(null); setAffiliationProof(null); setProductSamples([]);
    setIdFrontPreview(''); setIdBackPreview(''); setAffiliationProofPreview(''); setProductSamplePreviews([]);
    setLivenessStatus('idle'); setLivenessMessage(''); setLivenessChallengeOrder([]); setLivenessCompleted([]);
    setDraftRestored(false);
  }

  function set(k: keyof typeof form, v: string) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function blockForMissingFields(section: string, missing: string[]) {
    if (missing.length === 0) return false;
    setError(`Please complete the required fields in ${section}: ${missing.join(', ')}.`);
    return true;
  }

  function updateOtpDigit(index: number, value: string) {
    const digits = value.replace(/\D/g, '');
    if (digits.length > 1) {
      const pastedDigits = digits.slice(0, 6);
      setOtpDigits(Array.from({ length: 6 }, (_, digitIndex) => pastedDigits[digitIndex] ?? ''));
      otpInputRefs.current[Math.min(pastedDigits.length, 5)]?.focus();
      return;
    }

    setOtpDigits((current) => current.map((digit, digitIndex) => (
      digitIndex === index ? digits : digit
    )));
    if (digits && index < 5) otpInputRefs.current[index + 1]?.focus();
  }

  function handleOtpPaste(event: React.ClipboardEvent<HTMLInputElement>) {
    const pastedDigits = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pastedDigits) return;
    event.preventDefault();
    setOtpDigits(Array.from({ length: 6 }, (_, index) => pastedDigits[index] ?? ''));
    otpInputRefs.current[Math.min(pastedDigits.length, 5)]?.focus();
  }

  async function createAccount(e: React.FormEvent) {
    e.preventDefault();
    const normalizedFirstName = firstName.trim();
    const normalizedMiddleName = noMiddleName ? '' : middleName.trim();
    const normalizedLastName = lastName.trim();
    const fullName = [normalizedFirstName, normalizedMiddleName, normalizedLastName].filter(Boolean).join(' ');
    if (!normalizedFirstName || !normalizedLastName || fullName.length > 100) {
      setError('Enter a first and last name using no more than 100 characters.');
      return;
    }
    if (form.password !== passwordConfirmation) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/register-artisan/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fullName,
          email: form.email,
          phone: form.phone,
          preferred_language: form.preferred_language,
          password: form.password,
          password_confirmation: passwordConfirmation,
          terms: termsAccepted,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== 'success') {
        setError(data.message || 'Account creation failed.');
        return;
      }
      setInfo('');
      setStep('otp');
    } catch {
      setError('Unable to connect. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyAccountOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/register-artisan/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email, otp }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== 'success') {
        setError(data.message || 'Email verification failed.');
        return;
      }
      localStorage.removeItem(draftStorageKey);
      router.push(data.redirect);
      router.refresh();
    } catch {
      setError('Unable to connect. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function resendAccountOtp() {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      const res = await fetch('/api/auth/register-artisan/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: form.email, resend: true }),
      });
      const data = await res.json();
      if (!res.ok || data.status !== 'success') {
        setError(data.message || 'Could not resend the code.');
        return;
      }
      setInfo(data.message || 'A new verification code has been sent to your email.');
    } catch {
      setError('Unable to connect. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  // 3. Lightweight ID Image Attachment (keeps mobile RAM low until both photos are attached)
  async function handleIdUpload(rawFile: File, side: 'front' | 'back') {
    setError('');
    setIdCamError('');
    setIdCamFallbackSide(null);
    setOcrHint(`Preparing the ${side} of your ID…`);

    try {
      delete ocrRawTextRef.current[side];
      updateCachedOcr((prev) => {
        if (!prev) return null;
        const next = { ...prev };
        delete next[side];
        return Object.keys(next).length ? next : null;
      });

      let compressed = await compressImage(rawFile, 1024, 1024, 0.78);
      if (compressed.size > 900 * 1024) {
        compressed = await compressImage(rawFile, 880, 880, 0.7);
      }
      if (compressed.size > 2 * 1024 * 1024) {
        throw new Error('The image is still too large after compression.');
      }
      const dataUrl = await fileToDataUrl(compressed);

      if (side === 'front') {
        setIdFront(compressed);
        setIdFrontPreview(dataUrl);
        if (selfie) {
          void triggerFaceMatch(selfie, compressed);
        }
        setOcrHint(
          idBack
            ? 'Both ID photos are ready! Tap Continue below.'
            : 'Front of ID added. Now add the back of your ID.',
        );
      } else {
        setIdBack(compressed);
        setIdBackPreview(dataUrl);
        setOcrHint(
          idFront
            ? 'Both ID photos are ready! Tap Continue below.'
            : 'Back of ID added. Now add the front of your ID.',
        );
      }
    } catch (error) {
      console.error(`ID ${side} image preparation failed:`, error);
      setError('Could not open this photo. Please try a clearer or smaller picture.');
      setOcrHint('Could not open this photo. Try taking a new picture or choosing another file.');
    }
  }

  // On-device OCR runs only after both photos are captured/selected, saving ~100MB+ WASM RAM during capture
  async function scanSingleIdSide(
    file: File,
    side: 'front' | 'back',
    getWorker: () => Promise<Tesseract.Worker>,
  ): Promise<{ applicantFields: OcrApplicantFields; itemsFound: string[] }> {
    const previousOcr = cachedOcrRef.current?.[side];
    setOcrHint(`Brightening the ${side} of your ID…`);
    let contrastCanvas: HTMLCanvasElement | null = null;
    let binaryCanvas: HTMLCanvasElement | null = null;
    let combinedText = '';
    let fields: ReturnType<typeof extractOcrFields>;

    try {
      const prepared = await prepareOcrCanvases(file);
      contrastCanvas = prepared.contrastCanvas;
      binaryCanvas = prepared.binaryCanvas;

      setOcrHint(`Preparing ID reader…`);
      const worker = await getWorker();

      // Pass 1: Contrast-normalized grayscale at balanced mobile resolution
      const pass1 = await worker.recognize(contrastCanvas);
      combinedText = pass1.data.text || '';
      fields = extractOcrFields(combinedText);

      // Pass 2: Binarized pass if key details or ID type weren't captured cleanly
      if (!fields.detected_id_type || !fields.id_number || !fields.full_name) {
        setOcrHint(`Checking the ${side} of your ID more closely…`);
        const pass2 = await worker.recognize(binaryCanvas);
        if (pass2.data.text) {
          combinedText = `${combinedText}\n${pass2.data.text}`;
          fields = extractOcrFields(combinedText);
        }
      }
      releaseOcrCanvas(binaryCanvas);
      binaryCanvas = null;

      // Pass 3: Orientation recovery if the photo appears sideways or upside down
      const alnumCount = combinedText.replace(/[^A-Z0-9]/gi, '').length;
      if (!fields.detected_id_type && (alnumCount < 45 || (!fields.id_number && !fields.full_name))) {
        for (const angle of [90, 270, 180] as const) {
          setOcrHint(`Checking rotated photo of your ID (${side})…`);
          const rotated = rotateCanvas(contrastCanvas, angle);
          let rotText = '';
          try {
            const rotPass = await worker.recognize(rotated);
            rotText = rotPass.data.text || '';
          } finally {
            releaseOcrCanvas(rotated);
          }
          const rotFields = extractOcrFields(rotText);
          const rotAlnum = rotText.replace(/[^A-Z0-9]/gi, '').length;

          if (
            rotFields.detected_id_type ||
            rotFields.id_number ||
            rotFields.full_name ||
            rotAlnum > alnumCount + 20
          ) {
            combinedText = `${rotText}\n${combinedText}`;
            fields = extractOcrFields(combinedText);
            if (fields.detected_id_type && (fields.id_number || fields.full_name)) {
              break;
            }
          }
        }
      }
    } finally {
      releaseOcrCanvas(contrastCanvas);
      releaseOcrCanvas(binaryCanvas);
    }

    ocrRawTextRef.current[side] = combinedText;
    const bothSidesText = [ocrRawTextRef.current.front, ocrRawTextRef.current.back]
      .filter(Boolean)
      .join('\n');
    const bothSidesFields = extractOcrFields(bothSidesText);

    const applicantFields: OcrApplicantFields = {
      full_name: fields.full_name,
      id_number: fields.id_number,
      dob: fields.dob,
      address: fields.address,
      id_expiry_date: fields.id_expiry_date,
      id_expiry_label_found: fields.id_expiry_label_found,
      ocr_readable: fields.ocr_readable,
      detected_id_type: fields.detected_id_type ?? bothSidesFields.detected_id_type,
    };

    updateCachedOcr((prev) => ({
      ...(prev ?? {}),
      [side]: applicantFields,
    }));

    const resolvedName = applicantFields.full_name ?? bothSidesFields.full_name;
    const resolvedIdNumber = applicantFields.id_number ?? bothSidesFields.id_number;
    const resolvedDob = applicantFields.dob ?? bothSidesFields.dob;
    const resolvedExpiry = applicantFields.id_expiry_date ?? bothSidesFields.id_expiry_date;
    const resolvedAddress = applicantFields.address ?? bothSidesFields.address;

    setForm((prev) => {
      const currentIdNumber = prev.id_number.trim();
      const currentDob = prev.dob.trim();
      const currentIdExpiryDate = prev.id_expiry_date.trim();
      const currentName = prev.name.trim();
      const isPreviousOcrIdNumber =
        Boolean(previousOcr?.id_number?.trim()) &&
        currentIdNumber === previousOcr?.id_number?.trim();
      const isPreviousOcrDob =
        Boolean(previousOcr?.dob?.trim()) && currentDob === previousOcr?.dob?.trim();
      const isPreviousOcrExpiryDate =
        Boolean(previousOcr?.id_expiry_date?.trim()) &&
        currentIdExpiryDate === previousOcr?.id_expiry_date?.trim();
      const isPreviousOcrName =
        Boolean(previousOcr?.full_name?.trim()) &&
        currentName === previousOcr?.full_name?.trim();
      const applicantName = applicant?.name?.trim() ?? '';
      const applicantLocation = applicant?.location?.trim() ?? '';
      const isUneditedAccountName = Boolean(applicantName) && currentName === applicantName;
      const isUneditedAccountAddress =
        Boolean(applicantLocation) && prev.location.trim() === applicantLocation;

      return {
        ...prev,
        name:
          resolvedName && (isPreviousOcrName || isUneditedAccountName || !currentName)
            ? resolvedName
            : prev.name,
        id_number:
          currentIdNumber.toUpperCase() === 'ENTITY' || isPreviousOcrIdNumber
            ? resolvedIdNumber ?? ''
            : resolvedIdNumber && !currentIdNumber
              ? resolvedIdNumber
              : prev.id_number,
        dob: isPreviousOcrDob
          ? resolvedDob ?? ''
          : resolvedDob && !currentDob
            ? resolvedDob
            : prev.dob,
        id_expiry_date:
          isPreviousOcrExpiryDate || !currentIdExpiryDate
            ? resolvedExpiry ?? ''
            : prev.id_expiry_date,
        location:
          resolvedAddress && (!prev.location.trim() || isUneditedAccountAddress)
            ? resolvedAddress
            : prev.location,
      };
    });

    const itemsFound = [
      applicantFields.full_name && 'Name',
      applicantFields.id_number && 'ID number',
      applicantFields.dob && 'Date of birth',
      applicantFields.address && 'Address',
    ].filter((v): v is string => Boolean(v));

    return { applicantFields, itemsFound };
  }

  async function runPendingIdOcr(forceRescan = false): Promise<Partial<Record<'front' | 'back', OcrApplicantFields>> | null> {
    if (forceRescan) {
      ocrRawTextRef.current = {};
      updateCachedOcr(() => null);
    }

    const sidesToScan = (['front', 'back'] as const).filter((side) => {
      const file = side === 'front' ? idFront : idBack;
      return Boolean(file) && (forceRescan || !cachedOcrRef.current?.[side]);
    });

    if (sidesToScan.length === 0) {
      return cachedOcrRef.current;
    }

    setError('');
    setOcrBusy(true);
    let activeSideLabel: 'front' | 'back' = sidesToScan[0];

    const getWorker = async () => {
      let existing = ocrWorkerRef.current;
      if (!existing) {
        existing = import('tesseract.js').then(({ createWorker }) =>
          createWorker('eng', undefined, {
            logger: ({ status, progress }) => {
              if (status === 'recognizing text') {
                setOcrHint(`Reading your ID (${activeSideLabel})… ${Math.round(progress * 100)}%`);
              } else {
                setOcrHint('Preparing ID reader…');
              }
            },
          })
        );
        ocrWorkerRef.current = existing;
      }
      try {
        return await existing;
      } catch (err) {
        if (ocrWorkerRef.current === existing) ocrWorkerRef.current = null;
        throw err;
      }
    };

    try {
      const allFoundItems = new Set<string>();
      for (const side of sidesToScan) {
        activeSideLabel = side;
        const file = side === 'front' ? idFront : idBack;
        if (!file) continue;
        const { itemsFound } = await scanSingleIdSide(file, side, getWorker);
        itemsFound.forEach((item) => allFoundItems.add(item));
      }

      const detectedType = getDetectedIdTypes(cachedOcrRef.current)[0];
      const detectedNote = detectedType ? ` (${detectedType})` : '';
      const foundList = [...allFoundItems];

      setOcrHint(
        foundList.length
          ? `ID checked${detectedNote}. We filled in your ${foundList.join(', ')}.`
          : detectedType
            ? `ID checked${detectedNote}. You can fill in any blank details on the next screen.`
            : 'Could not read all text clearly from your ID — try a clearer photo in bright light and tap Re-check ID.',
      );
    } catch (error) {
      console.error('On-device ID OCR failed:', error);
      setOcrHint('Could not read text automatically from the ID photo. Our staff will check your uploaded ID.');
    } finally {
      const activeWorkerPromise = ocrWorkerRef.current;
      ocrWorkerRef.current = null;
      if (activeWorkerPromise) {
        try {
          const worker = await activeWorkerPromise;
          await worker.terminate();
        } catch (error) {
          console.error('Could not stop the local OCR worker:', error);
        }
      }
      setOcrBusy(false);
    }

    return cachedOcrRef.current;
  }

  async function submitDetails(e: React.FormEvent) {
    e.preventDefault();
    const idTypeError = getIdTypeValidationError(form.id_type, cachedOcr);
    if (idTypeError) {
      setStep('id');
      setError(idTypeError);
      return;
    }
    if (blockForMissingFields('Applicant Information', [
      ...(!form.name.trim() ? ['full name'] : []),
      ...(!form.id_number.trim() ? ['government ID number'] : []),
      ...(!form.dob.trim() ? ['date of birth'] : []),
      ...(!form.email.trim() ? ['email address'] : []),
      ...(!form.phone.trim() ? ['mobile number'] : []),
      ...(!form.location.trim() ? ['address shown on ID'] : []),
    ])) return;

    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/register-artisan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          password: undefined,
          detected_id_type: getDetectedIdTypes(cachedOcr)[0] ?? '',
        }),
      });
      const data = await res.json();
      if (res.ok && data.status === 'success') {
        setToken(data.token);
        setLivenessChallengeOrder(data.liveness_challenge_order);
        setServices(data.services ?? { ocr: true, face: false, storage: false });
        setStep('face');
      } else {
        if (data.code === 'id_type_mismatch' || data.code === 'id_type_unrecognized') setStep('id');
        setError(data.message || 'Registration failed.');
      }
    } catch {
      setError('Could not validate your details. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  // Ensure the live video element receives the MediaStream as soon as it mounts
  useEffect(() => {
    let isCancelled = false;

    if (camOn && videoRef.current && streamRef.current) {
      const video = videoRef.current;
      video.srcObject = streamRef.current;

      const markReady = () => {
        if (!isCancelled) setCamReady(true);
      };

      video.addEventListener('playing', markReady);
      video.addEventListener('canplay', markReady);
      video.addEventListener('loadedmetadata', markReady);

      video.play().then(() => {
        markReady();
      }).catch((err) => {
        console.warn('Video play warning:', err);
      });

      return () => {
        isCancelled = true;
        video.removeEventListener('playing', markReady);
        video.removeEventListener('canplay', markReady);
        video.removeEventListener('loadedmetadata', markReady);
      };
    } else if (!camOn) {
      setCamReady(false);
    }
  }, [camOn]);

  useEffect(() => {
    if (!camOn || !camReady || step !== 'face' || !videoRef.current) return;

    let cancelled = false;
    let animationFrame = 0;
    let lastVideoTime = -1;
    let lastProcessedAt = 0;
    let landmarker: FaceLandmarker | null = null;
    let initializationTimedOut = false;
    let initializationTimer: number | null = null;
    let lastMessage = '';
    const restoreConsoleError = suppressTensorFlowLiteInfo();

    const setPrompt = (message: string) => {
      if (message !== lastMessage) {
        lastMessage = message;
        setLivenessMessage(message);
      }
    };

    async function initialize() {
      setLivenessStatus('loading');
      setPrompt('Loading the on-device liveness check…');
      try {
        const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm',
        );
        const initializedLandmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          },
          runningMode: 'VIDEO',
          numFaces: 2,
          outputFaceBlendshapes: true,
        });
        if (cancelled || initializationTimedOut) {
          initializedLandmarker.close();
          return;
        }
        landmarker = initializedLandmarker;
        if (initializationTimer !== null) {
          window.clearTimeout(initializationTimer);
          initializationTimer = null;
        }
        faceLandmarkerRef.current = landmarker;
        setLivenessStatus('checking');
        setPrompt('Look straight at the camera and hold still.');

        const inspectFrame = () => {
          if (cancelled || !landmarker || !videoRef.current) return;
          const video = videoRef.current;
          const now = performance.now();
          if (video.readyState >= 2 && video.currentTime !== lastVideoTime && now - lastProcessedAt >= 80) {
            lastVideoTime = video.currentTime;
            lastProcessedAt = now;
            try {
              const result = landmarker.detectForVideo(video, now);
              const session = livenessSessionRef.current;
              if (!session) {
                setLivenessStatus('unavailable');
                setPrompt('Restart the camera to begin the liveness check.');
                return;
              }
              if (result.faceLandmarks.length !== 1) {
                setPrompt(result.faceLandmarks.length === 0
                  ? 'Position your face in the oval.'
                  : 'Only one person should be visible in the camera.');
              } else {
                const outcome = processLivenessFrame(
                  session,
                  result.faceLandmarks,
                  result.faceBlendshapes[0]?.categories ?? [],
                );
                setPrompt(currentLivenessPrompt(session));
                if (outcome.completed) setLivenessCompleted([...session.completed]);
                if (outcome.passed) {
                  setLivenessStatus('passed');
                  setPrompt('Liveness challenges passed. Capture your selfie.');
                }
              }
            } catch (cause) {
              restoreConsoleError();
              console.error('MediaPipe liveness check failed:', cause);
              setLivenessStatus('unavailable');
              setPrompt('The liveness check is unavailable. You may capture for manual admin review.');
              return;
            }
          }
          animationFrame = window.requestAnimationFrame(inspectFrame);
        };
        animationFrame = window.requestAnimationFrame(inspectFrame);
      } catch (cause) {
        restoreConsoleError();
        console.error('Could not initialize MediaPipe Face Landmarker:', cause);
        if (initializationTimer !== null) {
          window.clearTimeout(initializationTimer);
          initializationTimer = null;
        }
        if (!cancelled && !initializationTimedOut) {
          setLivenessStatus('unavailable');
          setPrompt('The liveness check is unavailable. You may capture for manual admin review.');
        }
      }
    }

    initializationTimer = window.setTimeout(() => {
      initializationTimedOut = true;
      setLivenessStatus('unavailable');
      setPrompt('The liveness model is taking too long to load. You may capture for manual admin review.');
    }, 30_000);
    void initialize();
    return () => {
      cancelled = true;
      restoreConsoleError();
      if (initializationTimer !== null) window.clearTimeout(initializationTimer);
      window.cancelAnimationFrame(animationFrame);
      landmarker?.close();
      if (faceLandmarkerRef.current === landmarker) faceLandmarkerRef.current = null;
    };
  }, [camOn, camReady, step]);

  // Clean up media tracks on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (idStreamRef.current) {
        idStreamRef.current.getTracks().forEach((t) => t.stop());
        idStreamRef.current = null;
      }
      faceLandmarkerRef.current?.close();
      faceLandmarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (step !== 'id' && (idCamSide !== null || idStreamRef.current)) {
      stopIdCamera();
    }
  }, [step, idCamSide]);

  useEffect(() => {
    if (!idCamSide) return;
    const video = idVideoRef.current;
    const stream = idStreamRef.current;
    if (!video || !stream) return;

    let cancelled = false;
    video.srcObject = stream;

    const markReady = () => {
      if (!cancelled && video.videoWidth > 0 && video.videoHeight > 0) {
        setIdCamReady(true);
      }
    };

    video.addEventListener('loadedmetadata', markReady);
    video.addEventListener('canplay', markReady);
    video.play()
      .then(() => {
        if (!cancelled) setIdCamReady(true);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', markReady);
      video.removeEventListener('canplay', markReady);
    };
  }, [idCamSide]);

  function stopIdCamera() {
    if (idStreamRef.current) {
      idStreamRef.current.getTracks().forEach((t) => t.stop());
      idStreamRef.current = null;
    }
    if (idVideoRef.current) {
      idVideoRef.current.srcObject = null;
    }
    setIdCamOpening(false);
    setIdCamReady(false);
    setIdCamSide(null);
  }

  function triggerFileInput(input: HTMLInputElement | null) {
    if (!input) return;
    input.value = '';
    input.click();
  }

  function openNativeIdCamera(side: 'front' | 'back') {
    stopIdCamera();
    const targetRef = side === 'front' ? frontCameraRef : backCameraRef;
    triggerFileInput(targetRef.current);
  }

  async function startIdCamera(side: 'front' | 'back') {
    stopCamera();
    if (idStreamRef.current) {
      idStreamRef.current.getTracks().forEach((t) => t.stop());
      idStreamRef.current = null;
    }

    setError('');
    setIdCamError('');
    setIdCamFallbackSide(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      openNativeIdCamera(side);
      return;
    }

    setIdCamOpening(true);
    setIdCamReady(false);

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (innerErr) {
        const name = innerErr instanceof DOMException ? innerErr.name : '';
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          throw innerErr;
        }
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
      }

      idStreamRef.current = stream;
      setIdCamOpening(false);
      setIdCamSide(side);
    } catch (err) {
      console.warn('In-page ID camera unavailable:', err);
      stopIdCamera();
      const name = err instanceof DOMException ? err.name : '';
      const message =
        name === 'NotAllowedError' || name === 'PermissionDeniedError'
          ? 'Camera permission was blocked. Allow camera access in your browser settings, or pick a saved photo via Upload File.'
          : 'Live in-page camera could not start on this device. You can pick a saved photo via Upload File or try the Phone Camera App.';
      setIdCamError(message);
      setIdCamFallbackSide(side);
    }
  }

  function captureIdPhoto() {
    const side = idCamSide;
    const video = idVideoRef.current;
    if (!side || !video || !video.videoWidth || !video.videoHeight) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const scale = Math.min(1, 1200 / Math.max(vw, vh));
    const width = Math.max(1, Math.round(vw * scale));
    const height = Math.max(1, Math.round(vh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      canvas.width = 0;
      canvas.height = 0;
      stopIdCamera();
      setError('Could not capture photo on this device. Please try Upload File.');
      return;
    }

    ctx.drawImage(video, 0, 0, width, height);
    stopIdCamera();

    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        if (!blob) {
          setError('Could not capture photo from camera. Please try again or use Upload File.');
          return;
        }
        const capturedFile = new File([blob], `id-${side}.jpg`, {
          type: 'image/jpeg',
          lastModified: Date.now(),
        });
        void handleIdUpload(capturedFile, side);
      },
      'image/jpeg',
      0.85,
    );
  }

  async function startCamera(facing?: 'user' | 'environment') {
    const targetFacing: 'user' | 'environment' =
      facing === 'user' || facing === 'environment' ? facing : camFacing;
    const livenessSession = createLivenessSession(livenessChallengeOrder);
    livenessSessionRef.current = livenessSession;
    setLivenessChallengeOrder(livenessSession.order);
    setLivenessCompleted([]);
    setLivenessStatus('idle');
    setLivenessMessage('Waiting for the camera feed before starting the liveness check…');
    setError('');
    setCameraError('');
    setCamReady(false);

    // Stop any existing stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Live camera is unavailable here. Open this page over HTTPS or use a phone with a camera.');
      }

      let stream: MediaStream;
      try {
        // First try with desired facing mode & ideal resolution
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: targetFacing,
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        // Fallback: generic video constraint for webcams that reject facingMode
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;
      setCamFacing(targetFacing);
      setCamOn(true);

      // If video ref is already mounted in the DOM, attach immediately
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().then(() => {
          setCamReady(true);
        }).catch(() => {});
      }
    } catch (err: unknown) {
      console.error('Camera access error:', err);
      stopCamera();
      setLivenessStatus('idle');
      setLivenessMessage('Allow camera access and try again to complete the live face check.');
      const msg = err instanceof Error ? err.message : '';
      let formatted = 'Unable to open your camera. Please allow camera access and try again.';
      if (msg.includes('Permission') || msg.includes('NotAllowedError') || msg.includes('PermissionDeniedError')) {
        formatted = 'Camera permission was blocked. Allow camera access in your browser settings and try again.';
      } else if (msg.includes('NotFound') || msg.includes('DevicesNotFoundError')) {
        formatted = 'No camera was found on this device. Use a device with a working camera.';
      } else if (msg.includes('HTTPS') || msg.includes('unavailable')) {
        formatted = msg;
      }
      setCameraError(formatted);
      setError(formatted);
    }
  }

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCamOn(false);
    setCamReady(false);
  }

  function flipCamera() {
    const nextFacing = camFacing === 'user' ? 'environment' : 'user';
    void startCamera(nextFacing);
  }

  async function triggerFaceMatch(file: File, idFrontFile: File | null = idFront) {
    if (!idFrontFile) {
      setFaceResult('idle');
      setFaceMessage('✓ Selfie captured. (Attach ID front to compare with face.)');
      return;
    }

    setFaceResult('matching');
    setFaceMessage('🔍 Analyzing face and comparing with ID photo…');

    try {
      const fd = new FormData();
      fd.append('id_image', idFrontFile);
      fd.append('selfie', file);
      const res = await fetch('/api/auth/face-preview', { method: 'POST', body: fd });
      const data = await res.json();

      if (data.status === 'error' || !res.ok) {
        setFaceResult('manual_review');
        setFaceMessage(data.message || 'Automatic face comparison is unavailable. The selfie image is not saved; an admin will review your ID and application documents.');
      } else if (data.status === 'skipped' || data.skipped) {
        setFaceResult('manual_review');
        setFaceMessage(data.message || 'Automated face comparison is unavailable. Your selfie image is not saved; an admin will review your ID and application documents.');
      } else if (data.status === 'no_face' || data.no_face) {
        setFaceResult('no_face');
        setFaceMessage(data.message || '⚠️ No face detected in the photo. Please look directly at the camera with clear lighting.');
      } else if (data.status === 'ok' && data.match) {
        setFaceResult('match');
        setFaceMessage(data.message || '✅ Face matched your ID photo!');
      } else if (data.status === 'ok' && data.match === false) {
        setFaceResult('mismatch');
        setFaceMessage(data.message || '⚠️ Face did not match ID photo. You may retake or proceed with manual admin verification.');
      } else {
        setFaceResult('manual_review');
        setFaceMessage('The face comparison returned an unexpected response. The selfie image is not saved; an admin will review your ID and application documents.');
      }
    } catch {
      setFaceResult('manual_review');
      setFaceMessage('Automatic face comparison could not complete. The selfie image is not saved; an admin will review your ID and application documents.');
    }
  }

  async function captureSelfie(matchAgainstId: boolean) {
    setError('');
    if (livenessStatus !== 'passed' && livenessStatus !== 'unavailable') {
      setError('Complete the live liveness challenges before capturing your selfie.');
      return;
    }
    if (!videoRef.current || !canvasRef.current) {
      setError('Camera is not ready yet. Please wait a moment.');
      return;
    }

    const video = videoRef.current;
    if (video.videoWidth === 0 || video.videoHeight === 0 || video.readyState < 2) {
      setError('Camera feed is still loading. Please wait for the live video to appear.');
      return;
    }

    const canvas = canvasRef.current;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Sanity check: Ensure the captured frame is not pitch black / blank
    const sample = ctx.getImageData(0, 0, Math.min(canvas.width, 100), Math.min(canvas.height, 100));
    let sumBrightness = 0;
    for (let i = 0; i < sample.data.length; i += 4) {
      sumBrightness += sample.data[i] + sample.data[i + 1] + sample.data[i + 2];
    }
    const avgBrightness = sumBrightness / ((sample.data.length / 4) * 3);
    if (avgBrightness < 3) {
      setError('Captured photo appears completely dark or blank. Please check camera lens/lighting and try again.');
      return;
    }

    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.92));
    if (!blob) {
      setError('Failed to capture photo. Please try again.');
      return;
    }

    const file = new File([blob], 'selfie.jpg', { type: 'image/jpeg' });
    setSelfie(file);
    stopCamera();

    if (matchAgainstId && idFront) {
      await triggerFaceMatch(file);
    } else {
      setFaceResult('idle');
      setFaceMessage('✓ Selfie captured.');
    }
  }

  async function finalSubmit(e: React.FormEvent) {
    e.preventDefault();
    const requiredSections: Array<{ step: Step; label: string; missing: string[] }> = [
      {
        step: 'id',
        label: 'Government ID',
        missing: [
          ...(!form.id_type.trim() ? ['valid ID type'] : []),
          ...(!idFront ? ['front of government ID'] : []),
          ...(!idBack ? ['back of government ID'] : []),
        ],
      },
      {
        step: 'details',
        label: 'Applicant Information',
        missing: [
          ...(!form.name.trim() ? ['full name'] : []),
          ...(!form.id_number.trim() ? ['government ID number'] : []),
          ...(!form.dob.trim() ? ['date of birth'] : []),
          ...(!form.email.trim() ? ['email address'] : []),
          ...(!form.phone.trim() ? ['mobile number'] : []),
          ...(!form.location.trim() ? ['address shown on ID'] : []),
        ],
      },
      {
        step: 'face',
        label: 'Liveness & Face Verification',
        missing: [
          ...(!selfie ? ['selfie photo'] : []),
          ...(!['passed', 'unavailable', 'manual_review'].includes(livenessStatus) ? ['liveness result'] : []),
          ...(!['match', 'manual_review'].includes(faceResult) ? ['face comparison result'] : []),
        ],
      },
      {
        step: 'credentials',
        label: 'Affiliation & Craft Credentials',
        missing: [
          ...(!form.indigenous_affiliation.trim() ? ['indigenous community / affiliation'] : []),
          ...(!form.craft_type.trim() ? ['craft specialization'] : []),
          ...(!form.business_name.trim() ? ['shop / workshop name'] : []),
          ...(!affiliationProof ? ['affiliation supporting document'] : []),
          ...(productSamples.length < 2 ? ['at least 2 product sample photos'] : []),
        ],
      },
    ];
    const incompleteSection = requiredSections.find((section) => section.missing.length > 0);
    if (incompleteSection) {
      setStep(incompleteSection.step);
      setError(
        `Please complete the required fields in ${incompleteSection.label}: ${incompleteSection.missing.join(', ')}.`,
      );
      return;
    }

    const idTypeError = getIdTypeValidationError(form.id_type, cachedOcr);
    if (idTypeError) {
      setStep('id');
      setError(idTypeError);
      return;
    }
    if (productSamples.length < 2) {
      setError('Upload at least two product sample photos.');
      return;
    }
    if (productSamples.some((sample) => !sample.type.startsWith('image/'))) {
      setError('All product samples must be photos.');
      return;
    }
    const oversized = productSamples.find((file) => file.size > 8 * 1024 * 1024);
    if (oversized) {
      setError(`${oversized.name} is larger than 8 MB. Please choose a smaller file.`);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('token', token);
      fd.append('applicant_name', form.name);
      fd.append('id_number', form.id_number);
      fd.append('dob', form.dob);
      fd.append('location', form.location);
      fd.append('id_expiry_date', form.id_expiry_date);
      if (idFront) fd.append('id_front', idFront);
      if (idBack) fd.append('id_back', idBack);
      if (selfie) fd.append('selfie', selfie);
      if (affiliationProof) fd.append('affiliation_proof', affiliationProof);
      productSamples.forEach((sample) => fd.append('product_samples', sample));
      fd.append('indigenous_affiliation', form.indigenous_affiliation);
      fd.append('craft_type', form.craft_type);
      fd.append('business_name', form.business_name);
      fd.append('liveness_result', JSON.stringify({
        status: livenessStatus === 'passed' ? 'passed' : 'manual_review',
        challenge_order: livenessChallengeOrder,
        challenges_completed: livenessCompleted,
      }));

      // Pass pre-extracted OCR data to eliminate duplicate remote OCR latency
      if (cachedOcr) {
        fd.append('ocr_data', JSON.stringify(cachedOcr));
      }

      let res = await fetch('/api/auth/register-artisan/captures', { method: 'POST', body: fd });
      let data = await res.json();

      // If token expired (e.g. user was idle or refreshed past 15m), seamlessly re-register details and retry once
      if (res.status === 410 || (data.message && data.message.includes('expired'))) {
        const reReg = await fetch('/api/auth/register-artisan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            detected_id_type: getDetectedIdTypes(cachedOcr)[0] ?? '',
            liveness_challenge_order: livenessChallengeOrder.join(','),
          }),
        });
        const reData = await reReg.json();
        if (reData.status === 'success' && reData.token) {
          setToken(reData.token);
          setLivenessChallengeOrder(reData.liveness_challenge_order);
          fd.set('token', reData.token);
          res = await fetch('/api/auth/register-artisan/captures', { method: 'POST', body: fd });
          data = await res.json();
        }
      }

      if (data.status === 'success') {
        setSubmissionDecision(data.verification_decision === 'auto_approved' ? 'auto_approved' : 'manual_review');
        setDone(true);
        setStep('done');
        setSelfie(null);
        localStorage.removeItem(draftStorageKey);
      } else {
        if (data.code === 'duplicate_id') setStep('details');
        if (data.code === 'id_type_mismatch' || data.code === 'id_type_unrecognized') setStep('id');
        if (data.code === 'face_mismatch' || data.code === 'face_not_detected') setStep('face');
        setError(data.message || 'Registration failed.');
      }
    } catch {
      setError('Connection interrupted. Please press Submit again — your photos and information are preserved.');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    const automaticallyApproved = submissionDecision === 'auto_approved';
    if (applicant) {
      return (
        <main className="min-h-screen bg-white sm:flex sm:items-center sm:justify-center sm:bg-canvas sm:px-3 sm:py-8">
          <div className="mx-auto w-full sm:max-w-[335px]">
            <ArtisanHeader step="done" compact />
            <section className="bg-white px-4 pb-6 pt-4 text-center sm:rounded-b-[18px] sm:border-x sm:border-b sm:border-stone-300 sm:pb-5">
              <CheckCircle2 size={36} className={`mx-auto ${automaticallyApproved ? 'text-green-700' : 'text-ochre-700'}`} aria-hidden="true" />
              <h2 className="mt-2 font-serif text-lg font-bold text-charcoal-900">
                {automaticallyApproved ? 'Your account is verified!' : 'Application sent!'}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-stone-600">
                {automaticallyApproved
                  ? 'All checks passed. You can now open your shop and add your crafts.'
                  : 'We received your ID and craft photos. Our team will check your details soon.'}
              </p>
              <div className="mt-4 rounded-xl border border-ochre-200 bg-ochre-50 p-3 text-xs text-ochre-900">
                <p>Account: <b>Active</b></p>
                <p className="mt-0.5">Verification: <b>{automaticallyApproved ? 'Verified Artisan' : 'Waiting for Staff Review'}</b></p>
              </div>
              <Link
                href="/artisan/dashboard"
                className="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-md bg-crimson-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-crimson-800"
              >
                Go to My Artisan Dashboard
              </Link>
            </section>
          </div>
        </main>
      );
    }

    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
        <div className="card w-full max-w-md p-8 text-center">
          <div className="text-4xl">🧵</div>
          <h1 className="mt-3 font-serif text-2xl font-bold text-brand-900">
            {automaticallyApproved ? 'Account verified' : 'Verification submitted'}
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            {automaticallyApproved
              ? 'All verification criteria passed. Your artisan tools are now available.'
              : 'One or more checks need attention. Your application is waiting for manual admin review.'}
          </p>
          <p className="mt-3 text-xs text-stone-400">
            {automaticallyApproved ? 'All automated identity checks passed.' : 'An admin will review the submitted documents and flagged criteria.'}
          </p>
          <p className="mt-4 rounded-lg border border-ochre-200 bg-ochre-50 p-3 text-sm text-ochre-900">
            Account Status: <b>Registered</b><br />
            Artisan Status: <b>{automaticallyApproved ? 'Verified' : 'Pending Manual Review'}</b>
          </p>
          <Link href="/artisan/dashboard" className="btn-primary mt-6 inline-block">Go to my artisan account</Link>
        </div>
      </main>
    );
  }

  const compactVerification = Boolean(applicant) && ['id', 'details', 'face', 'credentials'].includes(step);
  const compactIdVerification = compactVerification && step === 'id';
  const inputClass = compactVerification
    ? 'h-10 w-full rounded-md border border-stone-300 bg-white px-3 text-base text-charcoal-900 placeholder:text-stone-400 focus:border-crimson-600 focus:outline-none focus:ring-2 focus:ring-crimson-600/20 sm:text-sm'
    : 'input w-full';
  const labelClass = compactVerification
    ? 'mt-3 block text-xs font-semibold text-charcoal-900'
    : 'mt-4 block text-sm font-medium text-stone-700';
  const compactPrimaryButton = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md bg-crimson-700 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-crimson-800 disabled:cursor-not-allowed disabled:opacity-50';
  const compactOutlineButton = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-md border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 transition hover:border-ochre-500 hover:bg-ochre-50 disabled:cursor-not-allowed disabled:opacity-50';
  const compactWidePrimaryButton = `${compactPrimaryButton} w-full`;
  const compactWideOutlineButton = `${compactOutlineButton} w-full`;
  const loadingMessage = step === 'face'
    ? ''
    : busy
    ? step === 'credentials'
      ? 'Sending your application…'
      : step === 'details'
        ? 'Checking your information…'
        : 'Checking your account…'
    : ocrBusy
      ? 'Checking your ID photos…'
      : '';

      return (
    <ArtisanLanguageProvider language={form.preferred_language} messages={messages}>
    <main className={compactVerification
      ? 'min-h-screen bg-white sm:flex sm:items-center sm:justify-center sm:bg-canvas sm:px-3 sm:py-8'
      : step === 'account' || step === 'otp'
        ? 'flex min-h-screen items-center justify-center bg-canvas px-3 py-8'
        : 'min-h-screen bg-canvas px-4 py-10'}>
  <div className={`mx-auto w-full ${
    step === 'account'
      ? 'max-w-[450px]'
      : step === 'otp'
        ? 'max-w-[450px]'
        : compactVerification
          ? 'sm:max-w-[335px]'
          : 'max-w-xl'
  }`}>
    {step !== 'account' && step !== 'otp' && (
      <ArtisanHeader step={step} compact={compactVerification} />
    )}

      

      {/* Accidental Refresh Recovery Banner */}
      {draftRestored && step !== 'account' && step !== 'otp' && !compactVerification && (
        <div className="mt-4 flex items-center justify-between rounded-2xl border border-ochre-200 bg-ochre-50 p-3.5 text-xs text-charcoal-900">
          <div className="flex items-center gap-2">
            <span></span>
            <span><b>Draft restored:</b> Form progress and document uploads were recovered. Face selfies are not saved in browser drafts; please recapture yours.</span>
          </div>
          <button
            type="button"
            onClick={clearDraft}
            className="text-ochre-800 underline font-semibold hover:text-crimson-700 ml-2 whitespace-nowrap"
          >
            Start fresh
          </button>
        </div>
      )}

      {step === 'account' && (
        <section className="registration-route-enter overflow-hidden rounded-[18px] border border-stone-300 bg-white">
          <Link
            href="/"
            aria-label="Cultural Marketplace — home"
            className="flex items-center justify-center gap-2 px-4 py-2.5"
          >
            <img
              src="/images/cultural-marketplace-logo.png"
              alt="Cultural Marketplace Logo"
              className="h-7 w-auto max-w-[74px] object-contain"
            />
            <div className="flex min-w-0 flex-col leading-tight">
              <p className="text-[15px] font-extrabold tracking-tight">
                <span className="text-[#8B0000]">Cultural</span>{' '}
                <span className="text-[#FFA500]">Marketplace</span>
              </p>
              <p className="mt-0.5 text-[6px] font-bold text-[#B00000]">
                Agusan del Sur Indigenous Crafts and Experiences
              </p>
            </div>
          </Link>
          <WeaveDivider pattern="kalinga" className="!h-2" />

          <div className="px-5 pb-5 pt-4">
            <div className="text-center">
              <h1 className="font-serif text-[18px] font-bold leading-tight text-charcoal-900">
                {t('Join the Community')}
              </h1>
              <p className="mx-auto mt-2 max-w-md text-[12px] leading-[1.4] text-stone-500">
                {t('Create an artisan account to share your crafts and cultural experiences. Complete artisan verification after logging in to access artisan tools.')}
              </p>
            </div>

            <RegistrationRoleTabs activeRole="artisan" />

            <form onSubmit={createAccount} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600" htmlFor="account-language">
                  {t('Language preference')}
                </label>
                <div className="group relative">
                  <Languages size={14} className={ACCOUNT_FIELD_ICON_CLASS} aria-hidden="true" />
                  <select
                    id="account-language"
                    className="input !h-8 !min-h-0 w-full !rounded-md !py-0 !pl-8 !pr-3 !text-base"
                    value={form.preferred_language}
                    onChange={(e) => set('preferred_language', e.target.value as 'en' | 'ceb')}
                  >
                    <option value="en">English — Default</option>
                    <option value="ceb">Bisaya (Cebuano)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600" htmlFor="account-first-name">{t('First name')}</label>
                  <div className="group relative">
                    <UserRound size={14} className={ACCOUNT_FIELD_ICON_CLASS} aria-hidden="true" />
                    <input
                      id="account-first-name"
                      required
                      maxLength={100}
                      autoComplete="given-name"
                      className="input !h-8 !min-h-0 w-full !rounded-md !py-0 !pl-8 !pr-2 !text-base"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600" htmlFor="account-middle-name">{t('Middle name')}</label>
                  <div className="group relative">
                    <UserRound size={14} className={ACCOUNT_FIELD_ICON_CLASS} aria-hidden="true" />
                    <input
                      id="account-middle-name"
                      maxLength={100}
                      autoComplete="additional-name"
                      disabled={noMiddleName}
                      className="input !h-8 !min-h-0 w-full !rounded-md !py-0 !pl-8 !pr-2 !text-base disabled:bg-stone-100"
                      value={middleName}
                      onChange={(e) => setMiddleName(e.target.value)}
                    />
                  </div>
                  <label className="mt-1 flex items-center gap-2 text-[10px] leading-snug text-stone-600">
                    <input
                      type="checkbox"
                      checked={noMiddleName}
                      onChange={(e) => {
                        setNoMiddleName(e.target.checked);
                        if (e.target.checked) setMiddleName('');
                      }}
                      className="h-4 w-4 shrink-0 accent-crimson-600 transition-transform duration-150 checked:scale-105 motion-reduce:transition-none"
                    />
                    {t("I don't have a middle name")}
                  </label>
                </div>
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-medium text-stone-600" htmlFor="account-last-name">{t('Last name')}</label>
                  <div className="group relative">
                    <UserRound size={14} className={ACCOUNT_FIELD_ICON_CLASS} aria-hidden="true" />
                    <input
                      id="account-last-name"
                      required
                      maxLength={100}
                      autoComplete="family-name"
                      className="input !h-8 !min-h-0 w-full !rounded-md !py-0 !pl-8 !pr-2 !text-base"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600" htmlFor="account-email">{t('Email')}</label>
                <div className="group relative">
                  <Mail size={14} className={ACCOUNT_FIELD_ICON_CLASS} aria-hidden="true" />
                  <input
                    id="account-email"
                    type="email"
                    required
                    autoComplete="email"
                    className="input !h-8 !min-h-0 w-full !rounded-md !py-0 !pl-8 !pr-3 !text-base"
                    value={form.email}
                    onChange={(e) => set('email', e.target.value)}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-stone-600" htmlFor="account-phone">{t('Mobile number')}</label>
                <div className="group relative">
                  <Phone size={14} className={ACCOUNT_FIELD_ICON_CLASS} aria-hidden="true" />
                  <input
                    id="account-phone"
                    type="tel"
                    required
                    pattern="09[0-9]{9}"
                    maxLength={11}
                    autoComplete="tel"
                    className="input !h-8 !min-h-0 w-full !rounded-md !py-0 !pl-8 !pr-3 !text-base"
                    value={form.phone}
                    onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 11))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600" htmlFor="account-password">{t('Password')}</label>
                  <div className="group relative">
                    <KeyRound size={14} className={ACCOUNT_FIELD_ICON_CLASS} aria-hidden="true" />
                    <input
                      id="account-password"
                      type={passwordVisible ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      aria-describedby="account-password-hint"
                      className="input !h-8 !min-h-0 w-full !rounded-md !py-0 !pl-8 !pr-9 !text-base"
                      value={form.password}
                      onChange={(e) => set('password', e.target.value)}
                    />
                    <button
                      type="button"
                      aria-label={passwordVisible ? t('Hide password') : t('Show password')}
                      aria-pressed={passwordVisible}
                      className="absolute inset-y-0 right-1 flex items-center rounded-md px-1 text-stone-500 transition-transform duration-150 hover:scale-110 hover:text-crimson-700 active:scale-95 motion-reduce:transition-none"
                      onClick={() => setPasswordVisible((visible) => !visible)}
                    >
                      {passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  <p
                    id="account-password-hint"
                    className={`mt-1 text-[10px] leading-snug transition-colors duration-200 motion-reduce:transition-none ${form.password.length >= 8 ? 'text-emerald-700' : 'text-stone-500'}`}
                    aria-live="polite"
                  >
                    {form.password.length >= 8 ? t('Password meets the minimum length') : t('Minimum 8 characters')}
                  </p>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600" htmlFor="account-password-confirmation">{t('Confirm password')}</label>
                  <div className="group relative">
                    <KeyRound size={14} className={ACCOUNT_FIELD_ICON_CLASS} aria-hidden="true" />
                    <input
                      id="account-password-confirmation"
                      type={passwordConfirmationVisible ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      aria-describedby="account-password-confirmation-hint"
                      aria-invalid={Boolean(passwordConfirmation) && passwordConfirmation !== form.password}
                      className={`!h-8 !min-h-0 w-full rounded-md border pl-8 pr-9 text-base focus:outline-none focus:ring-1 ${
                        passwordConfirmation && passwordConfirmation !== form.password
                          ? 'border-red-400 focus:border-red-500 focus:ring-red-500'
                          : 'border-stone-300 focus:border-crimson-600 focus:ring-crimson-600'
                      }`}
                      value={passwordConfirmation}
                      onChange={(e) => setPasswordConfirmation(e.target.value)}
                    />
                    <button
                      type="button"
                      aria-label={passwordConfirmationVisible ? t('Hide confirmation password') : t('Show confirmation password')}
                      aria-pressed={passwordConfirmationVisible}
                      className="absolute inset-y-0 right-1 flex items-center rounded-md px-1 text-stone-500 transition-transform duration-150 hover:scale-110 hover:text-crimson-700 active:scale-95 motion-reduce:transition-none"
                      onClick={() => setPasswordConfirmationVisible((visible) => !visible)}
                    >
                      {passwordConfirmationVisible ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  <p
                    id="account-password-confirmation-hint"
                    className={`mt-1 flex min-h-[14px] items-center gap-1 text-[10px] leading-snug transition-colors duration-200 motion-reduce:transition-none ${
                      !passwordConfirmation
                        ? 'text-stone-400'
                        : passwordConfirmation === form.password
                          ? 'text-emerald-700'
                          : 'text-red-600'
                    }`}
                    aria-live="polite"
                  >
                    {passwordConfirmation
                      ? passwordConfirmation === form.password
                        ? <><CheckCircle2 size={13} aria-hidden="true" /> {t('Passwords match')}</>
                        : <><X size={13} aria-hidden="true" /> {t('Passwords do not match')}</>
                      : t('Re-enter your password')}
                  </p>
                </div>
              </div>

              <RegistrationLegalConsent
                checked={termsAccepted}
                onChange={setTermsAccepted}
                termsAndConditions={termsAndConditions}
                privacyPolicy={privacyPolicy}
              />

              {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
              <button
                type="submit"
                className="btn-primary group !h-11 !min-h-0 w-full !rounded-md !px-3 !py-0 text-sm font-bold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] motion-reduce:transition-none"
                disabled={busy}
              >
                <span className="inline-flex items-center justify-center gap-2">
                  {busy ? t('Creating account…') : t('Continue')}
                  <ArrowRight
                    size={16}
                    className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </span>
              </button>
            </form>

            <div className="mt-2 text-center text-[12px] leading-snug text-stone-500">
              <p>
                {t('Already have an account?')}{' '}
                <Link
                  href="/auth/login"
                  className="inline-flex items-center gap-1 font-medium text-crimson-700 no-underline transition hover:text-crimson-800"
                >
                  <LogIn size={13} aria-hidden="true" />
                  {t('Log In')}
                </Link>
              </p>
              <Link
                href="/"
                className="mt-0.5 inline-flex items-center gap-1 text-stone-600 no-underline transition-colors hover:text-charcoal-900"
              >
                <ShoppingBag size={13} aria-hidden="true" />
                {t('Marketplace')}
              </Link>
            </div>
          </div>
        </section>
      )}

      {step === 'otp' && (
        <section className="overflow-hidden rounded-[18px] border border-stone-300 bg-white">
          <Link
            href="/"
            aria-label="Cultural Marketplace — home"
            className="flex items-center justify-center gap-2 px-4 py-2.5"
          >
            <img
              src="/images/cultural-marketplace-logo.png"
              alt="Cultural Marketplace Logo"
              className="h-7 w-auto max-w-[74px] object-contain"
            />
            <div className="flex min-w-0 flex-col leading-tight">
              <p className="text-[15px] font-extrabold tracking-tight">
                <span className="text-[#8B0000]">Cultural</span>{' '}
                <span className="text-[#FFA500]">Marketplace</span>
              </p>
              <p className="mt-0.5 text-[6px] font-bold text-[#B00000]">
                Agusan del Sur Indigenous Crafts and Experiences
              </p>
            </div>
          </Link>
          <WeaveDivider pattern="kalinga" className="!h-2" />

          <div className="px-5 pb-5 pt-4 text-center">
            <h1 className="font-serif text-[18px] font-bold leading-tight text-charcoal-900">
              Join the Community
            </h1>
            <p className="mx-auto mt-2 max-w-md text-[12px] leading-[1.4] text-stone-500">
              Create an artisan account to share your crafts and cultural experiences. Complete artisan verification after logging in to access artisan tools.
            </p>

            <div className="mt-4 border-t border-stone-200 pt-2">
            <h2 className="flex items-center justify-center gap-2 font-serif text-[18px] font-bold leading-tight text-stone-500">
              <ShieldCheck size={17} className="text-ochre-700" aria-hidden="true" />
                Verify your email
              </h2>
              <p className="mx-auto mt-2 max-w-[285px] text-xs leading-[1.4] text-stone-600">
                We sent a 6-digit code to <b className="text-stone-700">{form.email}</b>. Your artisan account will be created after you verify this email.
              </p>
              <p id="account-otp-instructions" className="mt-3 text-[10px] text-stone-500">
                Enter the 6-digit code below to create your Artisan Account
              </p>

              <form onSubmit={verifyAccountOtp}>
                <div className="mt-3 flex justify-center gap-2">
                  {otpDigits.map((digit, index) => (
                    <input
                      key={index}
                      ref={(element) => { otpInputRefs.current[index] = element; }}
                      aria-label={`Verification code digit ${index + 1}`}
                      aria-describedby="account-otp-instructions"
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      pattern="[0-9]"
                      maxLength={1}
                      required
                      className="h-11 w-[42px] rounded-md border border-stone-300 bg-white text-center text-base font-semibold text-charcoal-900 transition focus:border-crimson-600 focus:outline-none focus:ring-2 focus:ring-crimson-600/30"
                      value={digit}
                      onChange={(event) => updateOtpDigit(index, event.target.value)}
                      onPaste={handleOtpPaste}
                      onKeyDown={(event) => {
                        if (event.key === 'ArrowLeft' && index > 0) {
                          event.preventDefault();
                          otpInputRefs.current[index - 1]?.focus();
                        } else if (event.key === 'ArrowRight' && index < 5) {
                          event.preventDefault();
                          otpInputRefs.current[index + 1]?.focus();
                        } else if (event.key === 'Backspace' && !digit && index > 0) {
                          event.preventDefault();
                          setOtpDigits((current) => current.map((value, valueIndex) => (
                            valueIndex === index - 1 ? '' : value
                          )));
                          otpInputRefs.current[index - 1]?.focus();
                        }
                      }}
                    />
                  ))}
                </div>

                {error && <p className="registration-feedback-enter mt-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700" role="alert">{error}</p>}
                {info && <p className="registration-feedback-enter mt-2 rounded-lg border border-ochre-200 bg-ochre-50 p-3 text-xs text-ochre-900" role="status">{info}</p>}

                <button
                  type="submit"
                  className="btn-primary group mt-4 !h-11 !min-h-0 w-full !rounded-md !px-3 !py-0 text-sm font-bold transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:scale-[0.98] disabled:opacity-60 motion-reduce:transition-none"
                  disabled={busy}
                >
                  <span className="inline-flex items-center justify-center gap-2">
                    <ShieldCheck
                      size={16}
                      className="transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                    {busy ? 'Verifying…' : 'Continue'}
                  </span>
                </button>
              </form>

              <div className="mt-2 flex flex-wrap items-center justify-center gap-x-1 text-[10px] leading-snug text-stone-500">
                <span>Didn&apos;t receive a code?</span>
                <button type="button" className="group inline-flex items-center gap-1 font-semibold text-crimson-700 underline transition-colors hover:text-crimson-800 disabled:opacity-50" disabled={busy} onClick={resendAccountOtp}>
                  <RefreshCw size={11} className="transition-transform duration-300 group-hover:rotate-[-45deg] motion-reduce:transition-none" aria-hidden="true" />
                  Resend code
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className="underline hover:text-crimson-700 disabled:opacity-50"
                  disabled={busy}
                  onClick={() => {
                    setOtpDigits(Array(6).fill(''));
                    setStep('account');
                    setError('');
                    setInfo('');
                  }}
                >
                  Edit account
                </button>
              </div>
            </div>

            <div className="mt-3 text-center text-[12px] leading-snug text-stone-500">
              <p>
                Already have an account?{' '}
                <Link
                  href="/auth/login"
                  className="inline-flex items-center gap-1 font-semibold text-crimson-700 no-underline transition hover:text-crimson-800"
                >
                  <LogIn size={13} aria-hidden="true" />
                  Log In
                </Link>
              </p>
              <Link
                href="/"
                className="mt-0.5 inline-flex items-center gap-1 text-stone-600 no-underline transition-colors hover:text-charcoal-900"
              >
                <ShoppingBag size={13} aria-hidden="true" />
                Marketplace
              </Link>
            </div>
          </div>
        </section>
      )}

      {(step === 'id' || step === 'details') && (
        <div className={compactVerification
          ? 'mt-0 space-y-4 bg-white px-4 pb-6 pt-4 sm:rounded-b-[18px] sm:border-x sm:border-b sm:border-t-0 sm:border-stone-300 sm:pb-5'
          : 'card mt-6 space-y-6 p-6'}>
          {!compactVerification && (
            <div className="rounded-lg border border-ochre-200 bg-ochre-50 p-3 text-xs text-ochre-900">
              Account Status: <b>Registered</b> · Artisan Status: <b>Not Verified</b>
            </div>
          )}
          {draftRestored && compactVerification && (
            <div className="flex items-start gap-2 rounded-lg border border-ochre-200 bg-ochre-50 px-3 py-2.5 text-[11px] leading-snug text-ochre-900">
              <Info size={16} className="mt-0.5 shrink-0 text-ochre-700" aria-hidden="true" />
              <p className="min-w-0 flex-1">
                <b>Saved progress restored.</b> Your details and ID photos are ready. You will take your selfie again on Step 4.
              </p>
              <button
                type="button"
                onClick={clearDraft}
                className="shrink-0 font-semibold underline hover:text-crimson-700"
              >
                Start fresh
              </button>
            </div>
          )}
          {step === 'id' && (
          <div className={compactIdVerification ? 'space-y-3' : 'rounded-xl border-2 border-brand-200 bg-brand-50/40 p-4 space-y-3'}>
            <div className={compactIdVerification ? 'rounded-lg border border-stone-200 bg-stone-50/80 p-3' : ''}>
              <label className="mb-1.5 block text-xs font-bold text-charcoal-900" htmlFor="id_type">
                {compactIdVerification ? '1. Choose Your Valid ID' : 'Valid ID type'}
              </label>
              <select
                id="id_type"
                className={compactIdVerification
                  ? 'h-10 w-full rounded-md border border-crimson-600 bg-white px-3 text-xs font-medium text-charcoal-900 focus:outline-none focus:ring-2 focus:ring-crimson-600/20'
                  : inputClass}
                value={form.id_type}
                onChange={(e) => set('id_type', e.target.value)}
              >
                <option value="">Tap to pick your ID…</option>
                {VALID_ARTISAN_ID_TYPES.map((idType) => <option key={idType} value={idType}>{idType}</option>)}
              </select>
              <p className="mt-1.5 text-[11px] leading-snug text-stone-600">
                Use a government ID that shows your name, photo, and address.
              </p>
            </div>

            <div className={compactIdVerification
              ? 'space-y-3 rounded-lg border border-stone-300 bg-white p-3'
              : 'space-y-3 pt-1'}>
              {compactIdVerification && (
                <div>
                  <h2 className="text-xs font-bold text-charcoal-900">2. Add Photos of Front &amp; Back</h2>
                  <p className="mt-1 text-[11px] leading-snug text-stone-600">
                    Place your ID flat in bright light so all words and your photo are clear.
                  </p>
                </div>
              )}
              {!liveCamSupported && !idCamSide && (
                <div className={`rounded-lg border border-ochre-200 bg-ochre-50 text-ochre-900 ${compactIdVerification ? 'px-3 py-2 text-[11px] leading-snug' : 'px-3 py-2 text-xs leading-relaxed'}`}>
                  <span className="font-semibold">Tip for phones:</span> You can take photos using your phone&apos;s Camera app first, then tap <b>Upload File</b> below.
                </div>
              )}
              {idCamError && !idCamSide && (
                <div className={`space-y-2 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 ${compactIdVerification ? 'p-2.5 text-[11px]' : 'p-2.5 text-xs'}`}>
                  <p>{idCamError}</p>
                  {idCamFallbackSide && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openNativeIdCamera(idCamFallbackSide)}
                        className="min-h-8 rounded border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        Phone Camera App
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerFileInput(idCamFallbackSide === 'front' ? frontRef.current : backRef.current)}
                        className="min-h-8 rounded border border-ochre-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-800 hover:bg-ochre-50"
                      >
                        Upload File
                      </button>
                    </div>
                  )}
                </div>
              )}
              {idCamSide ? (
                <div className="space-y-2.5 rounded-lg border border-stone-300 bg-stone-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-charcoal-900">
                      Capture {idCamSide === 'front' ? 'Front of ID' : 'Back of ID'}
                    </p>
                    <button
                      type="button"
                      onClick={stopIdCamera}
                      className="inline-flex min-h-8 items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-stone-700 hover:bg-stone-200 hover:text-stone-900"
                    >
                      <X size={13} aria-hidden="true" />
                      <span>Cancel</span>
                    </button>
                  </div>
                  <div className="relative aspect-[16/10] w-full overflow-hidden rounded-md bg-stone-900">
                    <video
                      ref={idVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="h-full w-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-3 rounded border-2 border-dashed border-white/75" />
                    {!idCamReady && (
                      <div className="absolute inset-0 flex items-center justify-center bg-stone-900/70 text-xs font-medium text-white">
                        Starting camera…
                      </div>
                    )}
                  </div>
                  <p className="text-center text-[11px] text-stone-600">
                    Fit the {idCamSide} of your ID inside the box in bright light.
                  </p>
                  <div className="flex flex-col gap-2 min-[320px]:flex-row">
                    <button
                      type="button"
                      disabled={!idCamReady || ocrBusy}
                      onClick={captureIdPhoto}
                      className={compactIdVerification
                        ? 'inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-md bg-crimson-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-crimson-800 disabled:opacity-50'
                        : 'btn-primary flex-1 gap-1.5 py-2 text-xs'}
                    >
                      <Camera size={14} aria-hidden="true" />
                      <span>Capture Photo</span>
                    </button>
                    <button
                      type="button"
                      disabled={ocrBusy}
                      onClick={() => openNativeIdCamera(idCamSide)}
                      className={compactIdVerification
                        ? 'inline-flex min-h-10 items-center justify-center gap-1 rounded-md border border-ochre-500 bg-white px-3 py-2 text-xs font-semibold text-stone-700 transition hover:bg-ochre-50 disabled:opacity-50'
                        : 'btn-outline gap-1.5 py-2 text-xs'}
                    >
                      <span>Camera App</span>
                    </button>
                  </div>
                </div>
              ) : (
              <div className="grid grid-cols-1 gap-2.5 min-[300px]:grid-cols-2">
              {/* Front ID */}
              <div className={compactIdVerification
                ? `rounded-lg border ${idFrontPreview ? 'border-solid border-ochre-400 bg-ochre-50/40' : 'border-dashed border-stone-300 bg-white'} p-2.5 text-center transition hover:border-ochre-500`
                : 'rounded-lg border-2 border-dashed border-brand-300 bg-white p-3 text-center transition hover:border-brand-500'}>
                {idFrontPreview ? (
                  <div>
                    <img src={idFrontPreview} alt="ID Front" className={`mx-auto w-full rounded border border-stone-200 bg-white object-contain ${compactIdVerification ? 'h-16' : 'h-20'}`} />
                    <p className="mt-1.5 text-xs font-bold text-ochre-800">✓ Front Ready</p>
                    <button
                      type="button"
                      className="mt-1.5 inline-flex min-h-8 w-full items-center justify-center rounded border border-stone-300 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 transition hover:border-crimson-600 hover:text-crimson-700"
                      disabled={ocrBusy}
                      onClick={() => {
                        setIdFront(null);
                        setIdFrontPreview('');
                        delete ocrRawTextRef.current.front;
                        updateCachedOcr((prev) => {
                          if (!prev) return null;
                          const next = { ...prev };
                          delete next.front;
                          return Object.keys(next).length ? next : null;
                        });
                        if (frontRef.current) frontRef.current.value = '';
                        if (frontCameraRef.current) frontCameraRef.current.value = '';
                      }}
                    >
                      Change Photo
                    </button>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs font-bold text-charcoal-900">Front of ID</p>
                    <div className="flex justify-center py-2">
  <svg
    viewBox="0 0 52 40"
    className={compactIdVerification ? 'h-8 w-[42px]' : 'h-10 w-[52px]'}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <rect width="52" height="38" rx="6" fill="#B0B0B0" />
    <circle cx="16" cy="13" r="5" fill="white" />
    <path
      d="M7 29C7 23.5 10.5 20 16 20C21.5 20 25 23.5 25 29V31H7V29Z"
      fill="white"
    />
    <path
      d="M30 17H44M30 25H44"
      stroke="white"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
  </svg>
</div>
                    <div className="mt-1 flex flex-col gap-1.5">
                      <button
                        type="button"
                        className={compactIdVerification
                          ? 'inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-md bg-crimson-700 px-2 py-1.5 text-[11px] font-bold text-white transition hover:bg-crimson-800 disabled:opacity-50'
                          : 'btn-primary w-full gap-1.5 py-1.5 text-xs'}
                        disabled={ocrBusy || idCamOpening}
                        onClick={() => void startIdCamera('front')}
                      >
                        <Camera size={13} aria-hidden="true" />
                        Take Photo
                      </button>
                      <button
                        type="button"
                        className={compactIdVerification
                          ? 'inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-md border border-ochre-500 bg-white px-2 py-1.5 text-[11px] font-semibold text-charcoal-900 transition hover:bg-ochre-50 disabled:opacity-50'
                          : 'btn-outline w-full gap-1.5 py-1.5 text-xs'}
                        disabled={ocrBusy || idCamOpening}
                        onClick={() => triggerFileInput(frontRef.current)}
                      >
                        <ImagePlus size={13} aria-hidden="true" />
                        Upload File
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Back ID */}
              <div className={compactIdVerification
                ? `rounded-lg border ${idBackPreview ? 'border-solid border-ochre-400 bg-ochre-50/40' : 'border-dashed border-stone-300 bg-white'} p-2.5 text-center transition hover:border-ochre-500`
                : 'rounded-lg border-2 border-dashed border-stone-200 bg-white p-3 text-center transition hover:border-stone-400'}>
                {idBackPreview ? (
                  <div>
                    <img src={idBackPreview} alt="ID Back" className={`mx-auto w-full rounded border border-stone-200 bg-white object-contain ${compactIdVerification ? 'h-16' : 'h-20'}`} />
                    <p className="mt-1.5 text-xs font-bold text-ochre-800">✓ Back Ready</p>
                    <button
                      type="button"
                      className="mt-1.5 inline-flex min-h-8 w-full items-center justify-center rounded border border-stone-300 bg-white px-2 py-1 text-[11px] font-semibold text-stone-700 transition hover:border-crimson-600 hover:text-crimson-700"
                      disabled={ocrBusy}
                      onClick={() => {
                        setIdBack(null);
                        setIdBackPreview('');
                        delete ocrRawTextRef.current.back;
                        updateCachedOcr((prev) => {
                          if (!prev) return null;
                          const next = { ...prev };
                          delete next.back;
                          return Object.keys(next).length ? next : null;
                        });
                        if (backRef.current) backRef.current.value = '';
                        if (backCameraRef.current) backCameraRef.current.value = '';
                      }}
                    >
                      Change Photo
                    </button>
                  </div>
                ) : (
                  <div>
                    <p className="text-xs font-bold text-charcoal-900">Back of ID</p>
                    <div className="flex justify-center py-2">
                      <svg
    viewBox="0 0 52 40"
    className={compactIdVerification ? 'h-8 w-[42px]' : 'h-10 w-[52px]'}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <rect width="52" height="38" rx="6" fill="#B0B0B0" />
    <circle cx="16" cy="13" r="5" fill="white" />
    <path
      d="M7 29C7 23.5 10.5 20 16 20C21.5 20 25 23.5 25 29V31H7V29Z"
      fill="white"
    />
    <path
      d="M30 17H44M30 25H44"
      stroke="white"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
  </svg></div>
                    <div className="mt-1 flex flex-col gap-1.5">
                      <button
                        type="button"
                        className={compactIdVerification
                          ? 'inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-md bg-crimson-700 px-2 py-1.5 text-[11px] font-bold text-white transition hover:bg-crimson-800 disabled:opacity-50'
                          : 'btn-primary w-full gap-1.5 py-1.5 text-xs'}
                        disabled={ocrBusy || idCamOpening}
                        onClick={() => void startIdCamera('back')}
                      >
                        <Camera size={13} aria-hidden="true" />
                        Take Photo
                      </button>
                      <button
                        type="button"
                        className={compactIdVerification
                          ? 'inline-flex min-h-9 w-full items-center justify-center gap-1 rounded-md border border-ochre-500 bg-white px-2 py-1.5 text-[11px] font-semibold text-charcoal-900 transition hover:bg-ochre-50 disabled:opacity-50'
                          : 'btn-outline w-full gap-1.5 py-1.5 text-xs'}
                        disabled={ocrBusy || idCamOpening}
                        onClick={() => triggerFileInput(backRef.current)}
                      >
                        <ImagePlus size={13} aria-hidden="true" />
                        Upload File
                      </button>
                    </div>
                  </div>
                )}
              </div>
              </div>
              )}
              <input
                ref={frontCameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleIdUpload(f, 'front');
                }}
              />
              <input
                ref={frontRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleIdUpload(f, 'front');
                }}
              />
              <input
                ref={backCameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleIdUpload(f, 'back');
                }}
              />
              <input
                ref={backRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleIdUpload(f, 'back');
                }}
              />
            </div>

            {/* ID Check Status */}
            {ocrBusy && (
              <div className={`flex items-center gap-2 rounded-lg border border-ochre-300 bg-white text-charcoal-900 ${compactIdVerification ? 'p-2.5 text-[11px]' : 'p-2.5 text-xs'}`}>
                <LogoLoading compact />
                <span>{ocrHint || 'Checking your ID details…'}</span>
              </div>
            )}
            {!ocrBusy && ocrHint && (
              <div className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ochre-200 bg-ochre-50 font-medium text-ochre-900 ${compactIdVerification ? 'p-2.5 text-[11px]' : 'p-2.5 text-xs'}`}>
                <p className="min-w-0 flex-1 leading-snug">{ocrHint}</p>
                {(idFront || idBack) && (
                  <button
                    type="button"
                    onClick={() => void runPendingIdOcr(true)}
                    className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded border border-ochre-400 bg-white px-2.5 py-1 text-[11px] font-bold text-ochre-900 hover:bg-ochre-100"
                  >
                    <RefreshCw size={11} aria-hidden="true" />
                    <span>Re-check ID</span>
                  </button>
                )}
              </div>
            )}
          </div>
          )}

          {/* Editable Details Form */}
          {step === 'id' && (
            <div className="space-y-2">
              {!compactIdVerification && <p className="text-xs text-stone-500">
                We read the ID photo right on your phone without sending it to outside services. Next, check the details we found.
              </p>}
              {error && <p className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700" role="alert">{error}</p>}
              <button
                type="button"
                className={compactIdVerification ? compactWidePrimaryButton : 'btn-primary w-full py-3 font-bold'}
                disabled={ocrBusy}
                onClick={async () => {
                  if (blockForMissingFields('Your ID', [
                    ...(!form.id_type.trim() ? ['valid ID type'] : []),
                    ...(!idFront ? ['front of your ID'] : []),
                    ...(!idBack ? ['back of your ID'] : []),
                  ])) return;
                  const latestOcr = await runPendingIdOcr();
                  const idTypeError = getIdTypeValidationError(form.id_type, latestOcr);
                  if (idTypeError) {
                    setError(idTypeError);
                    return;
                  }
                  setError('');
                  setStep('details');
                }}
              >
                {ocrBusy ? 'Checking Your ID…' : compactIdVerification ? 'Continue →' : 'Continue to Applicant Details →'}
              </button>
              {compactIdVerification && (
                <Link href="/artisan/dashboard" className={compactWideOutlineButton}>
                  Back to Dashboard
                </Link>
              )}
            </div>
          )}

          {step === 'details' && <form noValidate onSubmit={submitDetails}>
            <div className="border-b border-stone-200 pb-2.5">
              <h2 className="text-sm font-bold text-charcoal-900">
                Check Your Information
              </h2>
              <p className="mt-1 text-xs leading-snug text-stone-600">
                Look at each box below and make sure it matches what is printed on your ID. Fix anything that looks wrong.
              </p>
            </div>

            <div>
              <label className={labelClass} htmlFor="name">Full Name (as written on your ID)</label>
              <input
                id="name"
                type="text"
                required
                className={inputClass}
                placeholder="e.g. Juan Dela Cruz"
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
              />
            </div>

            <div className={compactVerification ? 'grid grid-cols-1 gap-1' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
              <div>
                <label className={labelClass} htmlFor="id_number">ID Number</label>
                <input
                  id="id_number"
                  type="text"
                  className={inputClass}
                  placeholder="e.g. 1234-5678-9012"
                  value={form.id_number}
                  onChange={(e) => set('id_number', e.target.value)}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="dob">Date of Birth</label>
                <input
                  id="dob"
                  type="date"
                  autoComplete="bday"
                  min="1900-01-01"
                  max={new Intl.DateTimeFormat('en-CA', {
                    timeZone: 'Asia/Manila',
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                  }).format(new Date())}
                  className={inputClass}
                  value={form.dob}
                  onChange={(e) => set('dob', e.target.value)}
                />
                <p className="mt-1 text-[11px] text-stone-500">Pick your birth month, day, and year.</p>
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="id_expiry_date">ID Expiry Date (optional)</label>
              <input
                id="id_expiry_date"
                type="date"
                className={inputClass}
                value={form.id_expiry_date}
                onChange={(e) => set('id_expiry_date', e.target.value)}
              />
              <p className="mt-1 text-[11px] text-stone-500">Leave blank if your ID does not expire.</p>
            </div>

            <div className={compactVerification ? 'grid grid-cols-1 gap-1' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
              <div>
                <label className={labelClass} htmlFor="email">Email Address (from account)</label>
                <input
                  id="email"
                  type="email"
                  required
                  readOnly
                  className={`${inputClass} bg-stone-50 text-stone-600`}
                  placeholder="artisan@example.com"
                  value={form.email}
                />
              </div>

              <div>
                <label className={labelClass} htmlFor="phone">Mobile Number (from account)</label>
                <input
                  id="phone"
                  type="tel"
                  readOnly
                  className={`${inputClass} bg-stone-50 text-stone-600`}
                  placeholder="09171234567"
                  value={form.phone}
                />
              </div>
            </div>

            <div>
              <label className={labelClass} htmlFor="location">Home Address (as shown on your ID)</label>
              <input
                id="location"
                type="text"
                className={inputClass}
                placeholder="Barangay, Town/Municipality, Province"
                value={form.location}
                onChange={(e) => set('location', e.target.value)}
              />
            </div>

            {error && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700" role="alert">{error}</p>}

            <div className="mt-4 grid grid-cols-1 gap-2">
              <button className={compactVerification ? compactWidePrimaryButton : 'btn-primary py-3 font-bold'} disabled={busy} type="submit">
                {busy ? 'Checking information…' : 'Continue to Face Check →'}
              </button>
              <button type="button" className={compactVerification ? compactWideOutlineButton : 'btn-outline py-3 font-bold'} disabled={busy} onClick={() => setStep('id')}>
                ← Back to Your ID
              </button>
            </div>
          </form>}
        </div>
      )}

      {(step === 'face' || step === 'credentials') && (
        <form
          onSubmit={finalSubmit}
          className={compactVerification
            ? 'mt-0 space-y-4 bg-white px-4 pb-6 pt-4 sm:rounded-b-[18px] sm:border-x sm:border-b sm:border-t-0 sm:border-stone-300 sm:pb-5'
            : 'card mt-6 space-y-6 p-6'}
        >
          {draftRestored && compactVerification && (
            <div className="flex items-start gap-2 rounded-lg border border-ochre-200 bg-ochre-50 px-3 py-2.5 text-[11px] leading-snug text-ochre-900">
              <Info size={16} className="mt-0.5 shrink-0 text-ochre-700" aria-hidden="true" />
              <p className="min-w-0 flex-1">
                <b>Saved progress restored.</b> Your details and ID photos are ready. Please take your selfie here.
              </p>
              <button
                type="button"
                onClick={clearDraft}
                className="shrink-0 font-semibold underline hover:text-crimson-700"
              >
                Start fresh
              </button>
            </div>
          )}
          {error && <p className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700" role="alert">{error}</p>}

          {step === 'face' && (
            <>
          {/* ID Summary Check */}
          <div>
            <h2 className="text-xs font-bold text-charcoal-900">Your ID Photos</h2>
            <div className="mt-2 grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-stone-200 bg-stone-50/60 p-2 text-center">
                {idFrontPreview ? (
                  <div>
                    <img src={idFrontPreview} alt="ID Front" className="mx-auto h-14 w-full rounded bg-white object-contain" />
                    <p className="mt-1 text-[11px] font-semibold text-ochre-800">✓ Front ready</p>
                  </div>
                ) : (
                  <button type="button" className={`${compactVerification ? compactWideOutlineButton : 'btn-outline w-full py-2 text-xs'}`} onClick={() => setStep('id')}>
                    Add Front ID
                  </button>
                )}
              </div>

              <div className="rounded-lg border border-stone-200 bg-stone-50/60 p-2 text-center">
                {idBackPreview ? (
                  <div>
                    <img src={idBackPreview} alt="ID Back" className="mx-auto h-14 w-full rounded bg-white object-contain" />
                    <p className="mt-1 text-[11px] font-semibold text-ochre-800">✓ Back ready</p>
                  </div>
                ) : (
                  <button type="button" className={`${compactVerification ? compactWideOutlineButton : 'btn-outline w-full py-2 text-xs'}`} onClick={() => setStep('id')}>
                    Add Back ID
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Live Selfie */}
          <div className="border-t border-stone-200 pt-4">
            <h2 className="text-sm font-bold text-charcoal-900">Quick Face Photo Check</h2>
            <p className="mt-1 text-xs leading-snug text-stone-600">
              Look at the camera and follow the two simple steps shown (blink twice and turn your head slowly). Your selfie is only used to match your ID and is <b>not saved</b>.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-ochre-900">
              <span className="rounded-full bg-ochre-50 px-2.5 py-0.5 font-medium">Find a bright spot</span>
              <span className="rounded-full bg-ochre-50 px-2.5 py-0.5 font-medium">Remove hat or sunglasses</span>
            </div>

            <div className="mt-3 rounded-xl border-2 border-dashed border-stone-200 p-3 text-center">
              {selfie ? (
                <div className="space-y-2.5">
                  <div className="mx-auto flex items-center gap-2.5 rounded-xl border border-ochre-200 bg-ochre-50 px-3 py-2.5 text-left">
                    <Fingerprint size={24} className="shrink-0 text-ochre-700" aria-hidden="true" />
                    <div>
                      <p className="text-xs font-bold text-charcoal-900">Selfie taken</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-stone-600">Your selfie photo will not be kept after checking.</p>
                    </div>
                  </div>

                  <div className={`mx-auto rounded-xl border p-2.5 text-xs text-left ${livenessStatus === 'passed' ? 'border-ochre-300 bg-ochre-50 text-ochre-900' : 'border-stone-200 bg-stone-50 text-stone-700'}`}>
                    <p className="font-bold">{livenessStatus === 'passed' ? '✓ Face movement check passed' : 'Staff will review this check'}</p>
                    <p className="mt-0.5 text-[11px]">{livenessMessage || (livenessStatus === 'passed' ? 'You completed the camera steps.' : 'No live camera steps were completed.')}</p>
                  </div>

{/* Status Badge */}
<div className="mx-auto rounded-xl text-xs text-left">

  {faceResult === 'matching' && (
    <div className="flex items-center gap-2.5 rounded-xl border border-ochre-200 bg-ochre-50 p-3 text-charcoal-900">
      <span>Comparing your selfie with your ID photo…</span>
    </div>
  )}

  {faceResult === 'match' && (
    <div className="flex items-start gap-2.5 rounded-xl border border-ochre-300 bg-ochre-50 p-3 text-charcoal-900">
      <CheckCircle2 size={18} className="shrink-0 text-ochre-700" />
      <div>
        <p className="font-bold">Face matches your ID!</p>
        <p className="mt-0.5 text-[11px] text-ochre-800">
          You may continue to the last step.
        </p>
      </div>
    </div>
  )}

  {faceResult === 'mismatch' && (
    <div className="flex items-start gap-2.5 rounded-xl border border-ochre-300 bg-ochre-50 p-3 text-charcoal-900">
      <AlertTriangle size={18} className="shrink-0 text-ochre-700" />
      <div>
        <p className="font-bold">Photo did not closely match your ID</p>
        <p className="mt-0.5 text-[11px] text-ochre-800">
          Tap Retake selfie in brighter light, or make sure the right ID photo is attached.
        </p>
      </div>
    </div>
  )}

  {faceResult === 'no_face' && (
    <div className="flex items-start gap-2.5 rounded-xl border border-ochre-300 bg-ochre-50 p-3 text-charcoal-900">
      <UserRound size={18} className="shrink-0 text-ochre-700" />
      <div>
        <p className="font-bold">Face not clear</p>
        <p className="mt-0.5 text-[11px] text-ochre-800">
          Please tap Retake selfie and look straight at the camera in bright light.
        </p>
      </div>
    </div>
  )}

  {faceResult === 'manual_review' && (
    <div className="flex items-start gap-2.5 rounded-xl border border-stone-200 bg-stone-100 p-3 text-stone-700">
      <Info size={18} className="shrink-0 text-stone-500" />
      <div>
        <p className="font-bold">Ready for Staff Check</p>
        <p className="mt-0.5 text-[11px] text-stone-600">
          Our team will check your ID and details manually.
        </p>
      </div>
    </div>
  )}

  {faceResult === 'idle' && (
    <div className="flex items-center justify-center gap-1.5 py-1 font-semibold text-ochre-800">
      <CheckCircle2 size={15} />
      <span>{faceMessage || 'Selfie ready'}</span>
    </div>
  )}

</div>


                  <button
                    type="button"
                    className="inline-flex min-h-8 items-center gap-1.5 text-xs font-semibold text-crimson-700 underline hover:text-crimson-800"
                    onClick={() => {
                      setSelfie(null);
                      setFaceResult('idle');
                      setFaceMessage('');
                      setLivenessStatus('idle');
                      setLivenessMessage('');
                      setLivenessChallengeOrder([]);
                      setLivenessCompleted([]);
                    }}
                  >
                    Retake selfie
                  </button>
                </div>
              ) : camOn ? (
                <div className="flex flex-col items-center">
                  <div className={`relative w-full aspect-[3/4] overflow-hidden rounded-2xl border border-stone-700 bg-stone-900 shadow-lg ${compactVerification ? '' : 'max-w-sm'}`}>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      onLoadedMetadata={() => setCamReady(true)}
                      onCanPlay={() => setCamReady(true)}
                      onPlaying={() => setCamReady(true)}
                      className="w-full h-full object-cover"
                    />
                    <canvas ref={canvasRef} className="hidden" />

                    {/* Face oval alignment guide */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-12 pt-2">
                      <div className="aspect-[3/4] w-[72%] shrink-0 rounded-[50%] border-2 border-dashed border-white/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                    </div>
                    <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
                      <span className="rounded-full bg-black/75 px-3 py-1 text-center text-xs font-semibold text-white backdrop-blur-sm">
                        {livenessMessage || 'Keep your face inside the oval.'}
                      </span>
                    </div>

                    {/* Camera starting / loading indicator */}
                    {!camReady && (
                      <div className="absolute inset-0 bg-stone-900/90 flex flex-col items-center justify-center gap-2 text-white">
                        <p className="text-xs font-medium">Opening camera…</p>
                      </div>
                    )}
                  </div>

                  <div aria-live="polite" className="mt-3 w-full rounded-xl border border-stone-200 bg-white p-3 text-left text-xs text-stone-700">
                    <p className="font-bold text-charcoal-900">
                      {livenessStatus === 'loading' ? 'Preparing face check…'
                        : livenessStatus === 'passed' ? '✓ Face steps finished! Tap Take Selfie Now'
                          : livenessStatus === 'unavailable' ? 'Take a selfie for staff review'
                            : livenessStatus === 'idle' ? 'Waiting for camera…'
                              : `Step ${livenessCompleted.length} of ${livenessChallengeOrder.length || 2} completed`}
                    </p>
                    <p className="mt-1 text-[11px] text-stone-600">{livenessMessage || 'Keep your face centered inside the oval.'}</p>
                  </div>

                  <div className="mt-3 flex w-full flex-col gap-2">
  <button
    type="button"
    disabled={!camReady || (livenessStatus !== 'passed' && livenessStatus !== 'unavailable')}
    className={compactVerification
      ? `${compactWidePrimaryButton} shadow-sm`
      : 'btn-primary flex items-center gap-2 px-4 py-2 text-xs shadow-sm disabled:cursor-not-allowed disabled:opacity-50'}
    onClick={() => captureSelfie(Boolean(idFront))}
  >
    <Camera size={15} />
    {livenessStatus === 'unavailable' ? 'Take Selfie for Staff Review' : 'Take Selfie Now'}
  </button>

  <div className="grid grid-cols-2 gap-2">
  <button
    type="button"
    className={compactVerification
      ? compactWideOutlineButton
      : 'btn-outline flex items-center gap-2 px-3 py-2 text-xs'}
    onClick={flipCamera}
    title="Switch camera"
  >
    <RefreshCw size={14} />
    Switch Camera
  </button>

  <button
    type="button"
    className={compactVerification
      ? compactWideOutlineButton
      : 'btn-outline flex items-center gap-2 px-3 py-2 text-xs text-stone-500 hover:text-stone-800'}
    onClick={stopCamera}
  >
    <X size={14} />
    Cancel
  </button>
  </div>
</div>
                </div>
              ) : (
                <div className="py-3">
                  <div className="mx-auto mb-2.5 flex h-14 w-14 items-center justify-center rounded-full bg-ochre-50">
  <UserRound
    size={28}
    strokeWidth={1.6}
    className="text-crimson-700"
  />
</div>
                  <p className="mb-3 text-xs leading-snug text-stone-600">
                    Tap <b>Open Front Camera</b> below to take a live selfie.
                  </p>

                  {cameraError && (
                    <div className="mx-auto mb-3 flex items-start gap-2 rounded-xl border border-ochre-300 bg-ochre-50 p-2.5 text-left text-xs text-charcoal-900">
                      <span className="shrink-0 text-sm">⚠️</span>
                      <p className="leading-snug text-ochre-900">{cameraError}</p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2">
  <button
    type="button"
    className={compactVerification
      ? `${compactWidePrimaryButton} shadow-sm`
      : 'btn-primary flex items-center gap-2 px-4 py-2 text-xs shadow-sm'}
    onClick={() => void startCamera()}
  >
    <Camera size={15} />
    Open Front Camera
  </button>
</div>
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 border-t border-stone-200 pt-4">
            <button
              type="button"
              className={compactVerification ? compactWidePrimaryButton : 'btn-primary py-3 font-bold'}
              disabled={faceResult === 'matching'}
              onClick={() => {
                if (blockForMissingFields('Face Photo Check', [
                  ...(!selfie ? ['selfie photo'] : []),
                ])) return;
                if (faceResult === 'mismatch') {
                  setError('Your selfie did not closely match your ID photo. Please retake your selfie in bright light, or go back and upload a clearer ID photo.');
                  return;
                }
                if (faceResult === 'no_face') {
                  setError('No face could be seen clearly. Please look straight at the camera in bright light and retake your selfie.');
                  return;
                }
                if (faceResult !== 'match' && faceResult !== 'manual_review') {
                  setError('Please wait for the face check to finish before continuing.');
                  return;
                }
                stopCamera();
                setError('');
                setStep('credentials');
              }}
            >
              Continue to Community &amp; Crafts →
            </button>
            <button type="button" className={compactVerification ? compactWideOutlineButton : 'btn-outline py-3 font-bold'} onClick={() => { stopCamera(); setStep('details'); }}>
              ← Back to Your Information
            </button>
          </div>
            </>
          )}

          {step === 'credentials' && (
            <>
          <section className="space-y-3">
            <div className="border-b border-stone-200 pb-2.5">
              <h2 className="text-sm font-bold text-charcoal-900">Your Community &amp; Craft Work</h2>
              <p className="mt-1 text-xs leading-snug text-stone-600">
                Tell buyers about your Indigenous community and the handmade crafts you create.
              </p>
            </div>
            <div>
              <label className={labelClass} htmlFor="indigenous_affiliation">Indigenous Community / Tribe *</label>
              <input
                id="indigenous_affiliation"
                type="text"
                maxLength={200}
                className={inputClass}
                placeholder="e.g. Manobo, Higaonon, Banwaon"
                value={form.indigenous_affiliation}
                onChange={(e) => set('indigenous_affiliation', e.target.value)}
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {['Manobo', 'Higaonon', 'Banwaon', 'Talaandig', 'Mamanwa'].map((group) => (
                  <button
                    key={group}
                    type="button"
                    onClick={() => set('indigenous_affiliation', group)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                      form.indigenous_affiliation.trim().toLowerCase() === group.toLowerCase()
                        ? 'border-crimson-700 bg-crimson-700 text-white'
                        : 'border-stone-300 bg-stone-50 text-stone-700 hover:border-ochre-500 hover:bg-ochre-50'
                    }`}
                  >
                    {group}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="craft_type">Craft You Make *</label>
              <input
                id="craft_type"
                type="text"
                maxLength={100}
                className={inputClass}
                placeholder="e.g. Traditional Uway Basket Weaving"
                value={form.craft_type}
                onChange={(e) => set('craft_type', e.target.value)}
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {['Basket Weaving', 'Beadwork & Jewelry', 'Handloom Weaving', 'Bamboo & Rattan', 'Wood Carving'].map((craft) => (
                  <button
                    key={craft}
                    type="button"
                    onClick={() => set('craft_type', craft)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                      form.craft_type.trim().toLowerCase() === craft.toLowerCase()
                        ? 'border-crimson-700 bg-crimson-700 text-white'
                        : 'border-stone-300 bg-stone-50 text-stone-700 hover:border-ochre-500 hover:bg-ochre-50'
                    }`}
                  >
                    {craft}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className={labelClass} htmlFor="business_name">Shop or Group Name *</label>
              <input
                id="business_name"
                type="text"
                maxLength={100}
                className={inputClass}
                placeholder="e.g. Simulao Indigenous Crafts"
                value={form.business_name}
                onChange={(e) => set('business_name', e.target.value)}
              />
              <p className="mt-1 text-[11px] text-stone-500">This name appears on your Cultural Marketplace shop.</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50/60 p-3">
              <p className="text-xs font-bold text-charcoal-900">Community Proof Document *</p>
              <p className="mt-1 mb-2.5 text-[11px] leading-snug text-stone-600">
                Add a photo of your Tribal Endorsement, Barangay Certificate, or NCIP Certificate.
              </p>
              {affiliationProofPreview ? (
                <div className="flex items-center gap-3">
                  <img src={affiliationProofPreview} alt="Affiliation evidence preview" className="h-20 rounded border border-stone-200 bg-white object-cover" />
                  <button
                    type="button"
                    className="min-h-8 rounded border border-stone-300 bg-white px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                    onClick={() => {
                      setAffiliationProof(null);
                      setAffiliationProofPreview('');
                      if (affiliationProofRef.current) affiliationProofRef.current.value = '';
                    }}
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className={compactVerification ? compactWideOutlineButton : 'btn-outline w-full py-2 text-xs'}
                  onClick={() => triggerFileInput(affiliationProofRef.current)}
                >
                  <ImagePlus size={14} aria-hidden="true" />
                  Choose Proof Photo
                </button>
              )}
              <input
                ref={affiliationProofRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const compressed = await compressImage(file, 1024, 1024, 0.78);
                    setAffiliationProof(compressed);
                    setAffiliationProofPreview(await fileToDataUrl(compressed));
                  }
                }}
              />
            </div>
          </section>
            </>
          )}

          {step === 'credentials' && (
            <>
          <div className="border-t border-stone-200 pt-4">
            <h3 className="text-xs font-bold text-charcoal-900">Photos of Your Finished Crafts *</h3>
            <p className="mt-1 text-[11px] leading-snug text-stone-600">
              Add at least <b>2 photos</b> of handmade items you created yourself.
            </p>

            <div className="mt-2.5">
              <div className="rounded-xl border-2 border-dashed border-stone-300 bg-white p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ImagePlus size={18} className="text-ochre-700" aria-hidden="true" />
                    <p className="text-xs font-bold text-charcoal-900">Craft Sample Photos</p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    productSamples.length >= 2
                      ? 'bg-ochre-100 text-ochre-900'
                      : 'bg-stone-100 text-stone-600'
                  }`}>
                    {productSamples.length} / 2 added
                  </span>
                </div>
                <button
                  type="button"
                  className={compactVerification
                    ? `${compactWideOutlineButton} mt-2.5`
                    : 'btn-outline mt-3 w-full'}
                  onClick={() => triggerFileInput(productSamplesRef.current)}
                >
                  <ImagePlus size={14} aria-hidden="true" />
                  Add Craft Photos
                </button>
                <input
                  ref={productSamplesRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={async (event) => {
                    const selected = Array.from(event.currentTarget.files ?? []);
                    event.currentTarget.value = '';
                    const photos = selected.filter((file) => file.type.startsWith('image/'));
                    if (photos.length !== selected.length) setError('All product samples must be photos.');
                    if (photos.length === 0) return;
                    const additions = await Promise.all(photos.map(async (file) => {
                      const compressed = await compressImage(file, 1024, 1024, 0.78);
                      return { file: compressed, preview: await fileToDataUrl(compressed) };
                    }));
                    setProductSamples((current) => [...current, ...additions.map(({ file }) => file)]);
                    setProductSamplePreviews((current) => [...current, ...additions.map(({ preview }) => preview)]);
                  }}
                />
                {productSamplePreviews.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {productSamplePreviews.map((preview, index) => (
                      <div key={`${productSamples[index]?.name ?? 'sample'}-${index}`} className="rounded-lg border border-stone-200 p-2 text-center">
                        <img src={preview} alt={`Product sample ${index + 1}`} className="mx-auto h-20 w-full rounded object-cover" />
                        <p className="mt-1 truncate text-[10px] text-stone-500">{productSamples[index]?.name}</p>
                        <button
                          type="button"
                          className="mt-1 text-[11px] font-semibold text-red-700 underline"
                          onClick={() => {
                            setProductSamples((current) => current.filter((_, sampleIndex) => sampleIndex !== index));
                            setProductSamplePreviews((current) => current.filter((_, sampleIndex) => sampleIndex !== index));
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <p className="mt-2 text-[11px] text-stone-600" aria-live="polite">
                  {productSamples.length >= 2
                    ? '✓ Enough craft photos added. You can add more or send your application below.'
                    : `Please add ${2 - productSamples.length} more craft photo${2 - productSamples.length === 1 ? '' : 's'}.`}
                </p>
              </div>

            </div>
          </div>

          <div className="border-t border-stone-200 pt-4">
            <div className="grid grid-cols-1 gap-2">
              <button
                className={compactVerification
                  ? `${compactWidePrimaryButton} shadow-sm`
                  : 'btn-primary py-3 font-bold shadow-md'}
                disabled={busy}
                type="submit"
              >
                {busy ? 'Sending application…' : 'Send My Application →'}
              </button>
              <button type="button" className={compactVerification ? compactWideOutlineButton : 'btn-outline py-3 font-bold'} disabled={busy} onClick={() => setStep('face')}>
                ← Back to Face Check
              </button>
            </div>
            <p className="mt-2.5 text-center text-[11px] leading-snug text-stone-500">
              Our team will review your application so you can start selling your crafts.
            </p>
          </div>
            </>
          )}
        </form>
      )}
          </div>
      {accountNoticeOpen && step === 'account' && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-charcoal-950/60 p-4 backdrop-blur-sm"
          onClick={() => setAccountNoticeOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="artisan-account-notice-title"
            aria-describedby="artisan-account-notice-description"
            className="w-full max-w-sm overflow-hidden rounded-2xl border border-ochre-300 bg-canvas shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center gap-3 bg-white px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ochre-50 text-crimson-700">
                <Info size={20} aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-ochre-800">
                  Artisan registration
                </p>
                <h2 id="artisan-account-notice-title" className="mt-0.5 font-serif text-lg font-bold text-charcoal-900">
                  Before you begin
                </h2>
              </div>
            </div>
            <WeaveDivider pattern="kalinga" className="!h-2" />
            <div className="px-5 py-5">
              <p id="artisan-account-notice-description" className="text-sm leading-relaxed text-stone-700">
                Create your account first. You can complete artisan verification after logging in; artisan tools stay unavailable until your application is approved.
              </p>
              <button
                type="button"
                autoFocus
                className="btn-primary mt-5 w-full rounded-lg"
                onClick={() => setAccountNoticeOpen(false)}
              >
                Continue to account creation
              </button>
            </div>
          </section>
        </div>
      )}
      {loadingMessage && <LogoLoadingOverlay message={loadingMessage} />}
</main>
    </ArtisanLanguageProvider>
  );
}
