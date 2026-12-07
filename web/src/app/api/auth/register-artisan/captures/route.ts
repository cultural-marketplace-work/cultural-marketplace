import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import sharp from 'sharp';
import {
  appendArtisanRegistrationNote,
  createArtisan,
  getArtisanByEmail,
  hasDuplicateArtisanIdNumber,
  logActivity,
  pushNotification,
} from '@/lib/db';

import { getSession } from '@/lib/auth';
import { openPending } from '@/lib/pendingToken';
import type { OcrApplicantFields } from '@/lib/ocrFields';
import { faceEmbeddingEncryptionConfigured, listFaceEmbeddings, saveFaceEmbedding } from '@/lib/faceEmbeddings';
import { logFaceAttempt } from '@/lib/faceLogs';
import { uploadFile } from '@/lib/storage';
import { compareHumanFaces, findDuplicateHumanEmbedding } from '@/lib/humanFaceVerification';
import { evaluateVerificationRules, verificationDecision } from '@/lib/verificationRules';

// In-memory pending-artisan handoff shared with ../route.ts.s
declare global {
  // eslint-disable-next-line no-var
  var __pendingArtisans: Map<string, { data: Record<string, string>; expires: number }> | undefined;
}

export const maxDuration = 60;

function readOcrFields(value: unknown): OcrApplicantFields | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const fields = value as Record<string, unknown>;
  const read = (key: 'full_name' | 'id_number' | 'dob' | 'address' | 'id_expiry_date' | 'detected_id_type', maxLength: number) => {
    const field = fields[key];
    return typeof field === 'string' && field.trim() ? field.trim().slice(0, maxLength) : null;
  };
  const result = {
    full_name: read('full_name', 100),
    id_number: read('id_number', 40),
    dob: read('dob', 10),
    address: read('address', 200),
    id_expiry_date: read('id_expiry_date', 10),
    id_expiry_label_found: fields.id_expiry_label_found === true,
    ocr_readable: fields.ocr_readable === true,
    detected_id_type: read('detected_id_type', 80),
  };
  return Object.values(result).some(Boolean) ? result : undefined;
}

function parseOcrData(value: FormDataEntryValue | null): { front?: OcrApplicantFields; back?: OcrApplicantFields } {
  if (typeof value !== 'string' || value.length > 20000) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch (error) {
    if (error instanceof SyntaxError) return {};
    throw error;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const data = parsed as Record<string, unknown>;
  const front = readOcrFields(data.front);
  const back = readOcrFields(data.back);
  return { ...(front ? { front } : {}), ...(back ? { back } : {}) };
}

const REQUIRED_LIVENESS_CHALLENGES = ['blink_twice', 'turn_both_sides'] as const;

function readFile(value: FormDataEntryValue | null): File | null {
  return value instanceof File && value.size > 0 ? value : null;
}

async function isReadableImage(file: File | null, buffer: ArrayBuffer | null): Promise<boolean> {
  if (!file || !file.type.startsWith('image/') || !buffer) return false;
  try {
    const metadata = await sharp(Buffer.from(buffer), { limitInputPixels: 20_000_000 }).metadata();
    return Boolean(metadata.width && metadata.height);
  } catch {
    return false;
  }
}

function contentHash(buffer: ArrayBuffer | null): string | null {
  return buffer ? createHash('sha256').update(Buffer.from(buffer)).digest('hex') : null;
}

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function storageErrorDetails(error: unknown): { message: string; cause?: string; code?: string } {
  const rootMessage = error instanceof Error ? error.message : 'Unknown storage error';
  let current: unknown = error;
  let deepestMessage: string | undefined;
  let deepestCode: string | undefined;
  for (let depth = 0; depth < 4 && current && typeof current === 'object'; depth++) {
    const item = current as Record<string, unknown>;
    if (typeof item.message === 'string') deepestMessage = item.message;
    if (typeof item.code === 'string') deepestCode = item.code;
    current = item.originalError ?? item.cause;
  }
  return {
    message: rootMessage,
    ...(deepestMessage && deepestMessage !== rootMessage ? { cause: deepestMessage } : {}),
    ...(deepestCode ? { code: deepestCode } : {}),
  };
}

function isDuplicateIdConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null &&
    'code' in error && error.code === '23505' &&
    'constraint' in error && error.constraint === 'artisans_id_number_key';
}

async function safeLogFaceAttempt(entry: Parameters<typeof logFaceAttempt>[0]): Promise<void> {
  try {
    await logFaceAttempt(entry);
  } catch (error) {
    console.error('[artisan-verification] face audit log failed:', error instanceof Error ? error.message : error);
  }
}

function parseLivenessResult(value: FormDataEntryValue | null, expectedOrder: string[]): {
  status: 'passed' | 'manual_review';
  challengeOrder: string[];
  completed: string[];
} {
  if (typeof value !== 'string' || value.length > 2000) {
    return { status: 'manual_review', challengeOrder: [], completed: [] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch (error) {
    if (error instanceof SyntaxError) return { status: 'manual_review', challengeOrder: [], completed: [] };
    throw error;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { status: 'manual_review', challengeOrder: [], completed: [] };
  }
  const data = parsed as Record<string, unknown>;
  const readChallenges = (item: unknown) =>
    Array.isArray(item) &&
    item.every((challenge) =>
      typeof challenge === 'string' &&
      REQUIRED_LIVENESS_CHALLENGES.includes(challenge as typeof REQUIRED_LIVENESS_CHALLENGES[number]))
      ? item as string[]
      : [];
  const challengeOrder = readChallenges(data.challenge_order);
  const completed = readChallenges(data.challenges_completed);
  const completeSet = challengeOrder.length === REQUIRED_LIVENESS_CHALLENGES.length &&
    REQUIRED_LIVENESS_CHALLENGES.every((challenge) => challengeOrder.includes(challenge)) &&
    expectedOrder.length === REQUIRED_LIVENESS_CHALLENGES.length &&
    challengeOrder.every((challenge, index) => challenge === expectedOrder[index]) &&
    completed.length === challengeOrder.length &&
    challengeOrder.every((challenge, index) => completed[index] === challenge);
  return {
    status: data.status === 'passed' && completeSet ? 'passed' : 'manual_review',
    challengeOrder,
    completed,
  };
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const token = String(form.get('token') ?? '');
    const d = openPending(token);
    if (!d) {
      return NextResponse.json({ status: 'error', message: 'Verification session expired. Please continue again from your artisan account.' }, { status: 410 });
    }
    const readApplicantField = (key: string, fallback: string | undefined) => {
      const value = form.get(key);
      return typeof value === 'string' ? value.trim() : fallback?.trim() ?? '';
    };
    const applicantName = readApplicantField('applicant_name', d.name);
    const applicantIdNumber = readApplicantField('id_number', d.id_number);
    const applicantDob = readApplicantField('dob', d.dob);
    const applicantAddress = readApplicantField('location', d.location);
    const hasExpiryOverride = form.has('id_expiry_date') || Object.prototype.hasOwnProperty.call(d, 'id_expiry_date');
    const applicantIdExpiryDate = readApplicantField('id_expiry_date', d.id_expiry_date);
    if (
      !applicantName || applicantName.length > 100 ||
      !applicantIdNumber || applicantIdNumber.length > 40 ||
      !isValidDateOnly(applicantDob) ||
      !applicantAddress || applicantAddress.length > 200 ||
      (applicantIdExpiryDate && !isValidDateOnly(applicantIdExpiryDate))
    ) {
      return NextResponse.json({
        status: 'error',
        message: 'Review your name, ID number, birth date, address, and ID expiration date before submitting.',
      }, { status: 400 });
    }
    const session = await getSession();
    if (!session || session.role !== 'artisan' || session.email.toLowerCase() !== (d.email ?? '').toLowerCase()) {
      return NextResponse.json({ status: 'error', message: 'Log in to the artisan account that started this verification.' }, { status: 401 });
    }
    const existingArtisan = await getArtisanByEmail(session.email);
    if (!existingArtisan || existingArtisan.id !== session.id) {
      return NextResponse.json({ status: 'error', message: 'Your artisan profile could not be found.' }, { status: 404 });
    }
    if (existingArtisan.application_submitted === true) {
      return NextResponse.json({
        status: 'error',
        code: 'application_already_submitted',
        message: 'Your verification application has already been submitted. Please wait for an administrator to reset it before submitting again.',
      }, { status: 409 });
    }

    const idType = (d.id_type ?? '').trim();
    const idFront = readFile(form.get('id_front'));
    const idBack = readFile(form.get('id_back'));
    const selfie = readFile(form.get('selfie'));
    const submittedProductSamples = form.getAll('product_samples')
      .filter((value): value is File => value instanceof File && value.size > 0);
    const legacyProductSamples = [
      readFile(form.get('product_sample_1')),
      readFile(form.get('product_sample_2')),
    ].filter((file): file is File => Boolean(file));
    const productSamples = submittedProductSamples.length > 0 ? submittedProductSamples : legacyProductSamples;
    const affiliationProof = readFile(form.get('affiliation_proof'));
    const indigenousAffiliation = String(form.get('indigenous_affiliation') ?? d.indigenous_affiliation ?? '').trim();
    const craftType = String(form.get('craft_type') ?? d.craft_type ?? '').trim();
    const businessName = String(form.get('business_name') ?? d.business_name ?? '').trim();
    if (!idFront || !idBack) {
      return NextResponse.json({ status: 'error', code: 'id_documents_required', message: 'Upload both sides of your government ID before continuing.' }, { status: 400 });
    }
    if (!selfie) {
      return NextResponse.json({ status: 'error', code: 'selfie_required', message: 'Capture or upload a selfie before submitting your verification.' }, { status: 400 });
    }
    if (!affiliationProof || !affiliationProof.type.startsWith('image/')) {
      return NextResponse.json({ status: 'error', code: 'affiliation_document_required', message: 'Upload an image of your affiliation supporting document before submitting.' }, { status: 400 });
    }
    if (!indigenousAffiliation || !craftType || !businessName) {
      return NextResponse.json({ status: 'error', message: 'Complete your affiliation, craft specialization, and shop or workshop name before submitting.' }, { status: 400 });
    }
    if (productSamples.length < 2) {
      return NextResponse.json({ status: 'error', message: 'Upload at least two product sample photos.' }, { status: 400 });
    }
    if (productSamples.some((sample) => !sample.type.startsWith('image/'))) {
      return NextResponse.json({ status: 'error', message: 'All product samples must be photos.' }, { status: 400 });
    }
    if (indigenousAffiliation.length > 200 || craftType.length > 100 || businessName.length > 100) {
      return NextResponse.json({ status: 'error', message: 'Affiliation or craft details exceed the allowed length.' }, { status: 400 });
    }
    const uploadedFiles = [idFront, idBack, selfie, affiliationProof, ...productSamples]
      .filter((file): file is File => Boolean(file));
    if (uploadedFiles.some((file) => file.size > 8 * 1024 * 1024)) {
      return NextResponse.json({ status: 'error', message: 'Each uploaded file must be under 8 MB.' }, { status: 413 });
    }

    const notes: string[] = [];
    const expectedChallengeOrder = (d.liveness_challenge_order ?? '').split(',');
    const liveness = parseLivenessResult(form.get('liveness_result'), expectedChallengeOrder);
    await safeLogFaceAttempt({
      email: d.email,
      result: liveness.status === 'passed' ? 'liveness_passed' : 'liveness_failed',
      detail: {
        step: 'liveness',
        status: liveness.status,
        source: 'browser_face_landmarker',
        challenge_order: liveness.challengeOrder,
        completed: liveness.completed,
      },
    });
    if (liveness.status !== 'passed') {
      notes.push('Active liveness challenges were not completed; admin must review the application evidence.');
    }

    const [idFrontBuf, idBackBuf, selfieBuf, affiliationBuf] = await Promise.all([
      idFront?.arrayBuffer() ?? null,
      idBack?.arrayBuffer() ?? null,
      selfie?.arrayBuffer() ?? null,
      affiliationProof?.arrayBuffer() ?? null,
    ]);
    const productSampleBuffers = await Promise.all(productSamples.map((sample) => sample.arrayBuffer()));

    const preOcr = parseOcrData(form.get('ocr_data'));
    const detectedTypes = [...new Set(
      [preOcr.front?.detected_id_type, preOcr.back?.detected_id_type].filter((value): value is string => Boolean(value)),
    )];
    if (detectedTypes.length === 0) {
      return NextResponse.json({
        status: 'error',
        code: 'id_type_unrecognized',
        message: 'We could not identify the ID type from your uploaded photos. Upload clearer photos before continuing.',
      }, { status: 409 });
    }
    if (detectedTypes.some((detectedType) => detectedType !== idType)) {
      return NextResponse.json({
        status: 'error',
        code: 'id_type_mismatch',
        message: `The uploaded ID document does not match the selected type (${idType}). Select the correct type or upload the matching document.`,
      }, { status: 409 });
    }
    const ocrSides = [preOcr.front, preOcr.back].filter(
      (side): side is OcrApplicantFields => Boolean(side),
    );
    const expiryDates = [...new Set(ocrSides.map((side) => side.id_expiry_date).filter((date): date is string => Boolean(date)))];
    const expiryLabelFound = ocrSides.some((side) => side.id_expiry_label_found);
    const noExpiryDisplayed = ocrSides.length === 2 &&
      ocrSides.every((side) => side.ocr_readable) &&
      !expiryLabelFound;
    const idExpiryDate = hasExpiryOverride
      ? applicantIdExpiryDate || null
      : expiryDates.length === 1 ? expiryDates[0] : null;
    const idExpiryChecked = hasExpiryOverride
      ? Boolean(applicantIdExpiryDate) || (expiryDates.length === 0 && noExpiryDisplayed)
      : expiryDates.length === 1 || (expiryDates.length === 0 && noExpiryDisplayed);
    if (expiryDates.length > 1) {
      notes.push('OCR found conflicting ID expiration dates; an admin must review the document.');
    }

    let verify: Awaited<ReturnType<typeof compareHumanFaces>> | { status: 'error'; message: string };
    if (idFrontBuf && selfieBuf) {
      try {
        verify = await compareHumanFaces(idFrontBuf, selfieBuf);
      } catch (cause) {
        verify = { status: 'error', message: cause instanceof Error ? cause.message : 'Unknown Human.js error.' };
      }
    } else {
      verify = { status: 'error', message: 'ID front or selfie was not submitted.' };
    }

    let faceMatch: boolean | null = null;
    let selfieEmbedding: number[] | null = null;
    let faceConfidence: number | null = null;
    if (verify.status === 'ok') {
      faceMatch = verify.match;
      faceConfidence = verify.similarity;
      if (verify.match) selfieEmbedding = verify.selfie_embedding;
      if (!verify.match) {
        await safeLogFaceAttempt({ email: d.email, result: 'no_match', distance: verify.distance, confidence: verify.similarity, detail: { step: 'verify', model: 'human.js' } });
        return NextResponse.json({
          status: 'error',
          code: 'face_mismatch',
          message: `The selfie does not match the face on your ID (${Math.round(verify.similarity * 100)}% match score). Retake the selfie or upload the correct ID before continuing.`,
        }, { status: 409 });
      } else {
        await safeLogFaceAttempt({ email: d.email, result: 'match', distance: verify.distance, confidence: verify.similarity, detail: { step: 'verify', model: 'human.js' } });
      }
    } else if (verify.status === 'error') {
      await safeLogFaceAttempt({ email: d.email, result: 'error', detail: { step: 'verify', message: verify.message } });
      notes.push('Human.js face check could not complete; admin review is required.');
    } else if (verify.status === 'no_face') {
      await safeLogFaceAttempt({ email: d.email, result: 'error', detail: { step: 'verify', message: verify.message } });
      return NextResponse.json({
        status: 'error',
        code: 'face_not_detected',
        message: `A face could not be detected clearly in the selfie or ID photo. Retake the selfie or upload a clearer ID photo before continuing. ${verify.message}`,
      }, { status: 409 });
    }

    let duplicateOf: number | null = null;
    let duplicateFaceMatch: boolean | null = null;
    if (selfieEmbedding) {
      if (!faceEmbeddingEncryptionConfigured()) {
        await safeLogFaceAttempt({
          email: d.email,
          result: 'error',
          detail: { step: 'duplicate', message: 'No biometric-template encryption secret is configured.' },
        });
        notes.push('Secure duplicate-face check was unavailable; admin must review the application evidence.');
        selfieEmbedding = null;
      } else try {
        const stored = await listFaceEmbeddings();
        const duplicate = await findDuplicateHumanEmbedding(
          selfieEmbedding,
          stored,
          existingArtisan.id,
        );
        duplicateFaceMatch = Boolean(duplicate);
        if (duplicate) {
          duplicateOf = duplicate.artisanId;
          await safeLogFaceAttempt({ email: d.email, artisanId: duplicateOf, result: 'duplicate', confidence: duplicate.similarity, detail: { step: 'duplicate', model: 'human.js' } });
          notes.push('A possible duplicate face was found; admin review is required.');
        } else {
          await safeLogFaceAttempt({
            email: d.email,
            result: 'not_duplicate',
            detail: { step: 'duplicate', model: 'human.js' },
          });
        }
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : 'Unknown biometric template error.';
        await safeLogFaceAttempt({ email: d.email, result: 'error', detail: { step: 'duplicate', message } });
        notes.push('Secure duplicate-face check was unavailable; admin must review the application evidence.');
      }
    } else {
      await safeLogFaceAttempt({
        email: d.email,
        result: verify.status === 'error' ? 'error' : 'skipped',
        detail: { step: 'duplicate', reason: 'human_face_embedding_unavailable' },
      });
    }

    const normalizedIdNumber = applicantIdNumber
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    let duplicateId: boolean | null = null;
    if (normalizedIdNumber) {
      try {
        duplicateId = await hasDuplicateArtisanIdNumber(normalizedIdNumber, existingArtisan.id);
      } catch (error) {
        console.error('[artisan-verification] duplicate ID check failed:', error instanceof Error ? error.message : error);
        notes.push('Duplicate ID check could not be completed; admin review is required.');
      }
    }
    if (duplicateId) {
      return NextResponse.json({
        status: 'error',
        code: 'duplicate_id',
        message: 'This government ID number is already associated with another artisan account. Use your own ID to continue.',
      }, { status: 409 });
    }

    const [idFrontReadable, idBackReadable, affiliationReadable] = await Promise.all([
      isReadableImage(idFront, idFrontBuf),
      isReadableImage(idBack, idBackBuf),
      isReadableImage(affiliationProof, affiliationBuf),
    ]);
    const productSamplesReadable = await Promise.all(
      productSamples.map((sample, index) => isReadableImage(sample, productSampleBuffers[index])),
    );
    if (!affiliationReadable) {
      return NextResponse.json({
        status: 'error',
        code: 'affiliation_document_required',
        message: 'The affiliation supporting document could not be read as an image. Upload a clear image and try again.',
      }, { status: 400 });
    }

    let idFrontPath: string | null = null;
    let idBackPath: string | null = null;
    let affiliationPath: string | null = null;
    let productSamplePaths: (string | null)[] = [];
    const safeEmail = (d.email ?? 'applicant').replace(/[^a-z0-9]/gi, '_');
    const uploadOne = async (file: File | null, buffer: ArrayBuffer | null, name: string): Promise<string | null> => {
      if (!file || !buffer) return null;
      try {
        const result = await uploadFile(
          'verification-docs',
          `${safeEmail}/${Date.now()}-${name}`,
          buffer,
          file.type || 'application/octet-stream',
        );
        return result.path;
      } catch (error) {
        console.error(`[artisan-verification] ${name} upload failed:`, storageErrorDetails(error));
        notes.push(`${name} could not be stored; admin review is required.`);
        return null;
      }
    };
    [idFrontPath, idBackPath, affiliationPath] = await Promise.all([
      uploadOne(idFront, idFrontBuf, 'id-front'),
      uploadOne(idBack, idBackBuf, 'id-back'),
      uploadOne(affiliationProof, affiliationBuf, 'affiliation-proof'),
    ]);
    productSamplePaths = await Promise.all(productSamples.map((sample, index) =>
      uploadOne(sample, productSampleBuffers[index], `product-sample-${index + 1}`),
    ));
    if (!affiliationPath) {
      return NextResponse.json({
        status: 'error',
        message: 'The affiliation supporting document could not be uploaded to Supabase Storage. Please submit again.',
      }, { status: 500 });
    }
    if (productSamplePaths.some((samplePath) => !samplePath)) {
      return NextResponse.json({
        status: 'error',
        message: 'The product sample photos could not be uploaded to Supabase Storage. Please submit again.',
      }, { status: 500 });
    }
    const storedProductSamplePaths = productSamplePaths.filter((samplePath): samplePath is string => Boolean(samplePath));

    const detectedIdType = detectedTypes.length === 1 ? detectedTypes[0] : null;
    const idDocumentsReadable = Boolean(
      idFrontPath && idBackPath &&
      idFrontReadable && idBackReadable &&
      preOcr.front?.ocr_readable && preOcr.back?.ocr_readable,
    );
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
    const idExpiryStatus = idExpiryDate
      ? idExpiryDate < today ? 'expired' as const : 'valid' as const
      : idExpiryChecked ? 'valid' as const : 'unknown' as const;
    const distinctSampleHashes = new Set(
      productSampleBuffers.map(contentHash).filter((hash): hash is string => Boolean(hash)),
    );
    const productSamplesStatus = productSamplesReadable.every(Boolean) && distinctSampleHashes.size >= 2
      ? 'pass' as const
      : 'fail' as const;
    let verificationCriteria = evaluateVerificationRules({
      idType,
      detectedIdType,
      idDocumentsReadable,
      idExpiryStatus,
      ocrFront: preOcr.front,
      ocrBack: preOcr.back,
      accountName: applicantName,
      enteredIdNumber: applicantIdNumber,
      duplicateId,
      livenessPassed: liveness.status === 'passed',
      faceMatched: faceMatch,
      duplicateFaceMatch,
      dob: applicantDob,
      dobFromOcr: false,
      idAddress: applicantAddress,
      productSamplesStatus,
      craftType,
      businessName,
      indigenousAffiliation,
    });
    let decision = verificationDecision(verificationCriteria);
    let verificationStatus: 'approved' | 'pending' = decision === 'auto_approved' ? 'approved' : 'pending';
    const makeRegistrationNotes = () => {
      const reviewReasons = verificationCriteria
        .filter((criterion) => criterion.status !== 'pass')
        .map((criterion) => `${criterion.id}: ${criterion.detail}`);
      return [...notes, ...reviewReasons].join(' ') || null;
    };
    let registrationNotes = makeRegistrationNotes();
    const createApplication = (idNumber: string) => createArtisan({
      name: applicantName,
      email: d.email ?? '',
      password: '',
      phone: d.phone ?? '',
      location: applicantAddress,
      craft_type: craftType,
      business_name: businessName,
      id_number: idNumber,
      dob: applicantDob,
      id_expiry_date: idExpiryDate,
      id_expiry_checked: idExpiryChecked,
      id_type: idType,
      indigenous_affiliation: indigenousAffiliation,
      affiliation_document_path: affiliationPath,
      id_document_path: idFrontPath,
      id_document_back_path: idBackPath,
      product_sample_1_path: storedProductSamplePaths[0],
      product_sample_2_path: storedProductSamplePaths[1],
      product_sample_paths: storedProductSamplePaths,
      selfie_path: null,
      face_matched: faceMatch,
      face_confidence: faceConfidence,
      duplicate_face_match: duplicateFaceMatch,
      liveness_status: liveness.status,
      liveness_challenges: liveness.completed,
      liveness_verified_at: liveness.status === 'passed' ? new Date().toISOString() : null,
      registration_notes: registrationNotes,
      verification_criteria: verificationCriteria,
      verification_decision: decision,
      verification_status: verificationStatus,
    });

    let artisanId: number;
    try {
      artisanId = await createApplication(duplicateId === false ? applicantIdNumber : '');
    } catch (error) {
      if (!isDuplicateIdConflict(error) || duplicateId !== false) throw error;
      duplicateId = true;
      verificationCriteria = verificationCriteria.map((criterion) => criterion.id === '5'
        ? {
          ...criterion,
          status: 'fail',
          detail: 'ID number was registered concurrently by another artisan account',
        }
        : criterion);
      decision = 'manual_review';
      verificationStatus = 'pending';
      registrationNotes = makeRegistrationNotes();
      artisanId = await createApplication('');
    }

    if (selfieEmbedding && duplicateFaceMatch === false) {
      try {
        await saveFaceEmbedding(artisanId, selfieEmbedding);
      } catch (cause) {
        await safeLogFaceAttempt({ email: d.email, artisanId, result: 'error', detail: { step: 'store_embedding' } });
        try {
          await appendArtisanRegistrationNote(artisanId, 'Encrypted face template could not be stored; duplicate checks require manual review.');
        } catch (error) {
          console.error('[artisan-verification] failed to record embedding storage warning:', error instanceof Error ? error.message : error);
        }
      }
    }

    try {
      await logActivity({
        userId: artisanId,
        role: 'artisan',
        userName: applicantName,
        action: 'registration',
        description: `New artisan submitted verification: ${applicantName} (${d.email}) - Decision: ${decision}${faceMatch ? ' - face verified' : ''}`,
      });
    } catch (error) {
      console.error('[artisan-verification] activity log failed:', error instanceof Error ? error.message : error);
    }
    if (decision === 'auto_approved') {
      try {
        await pushNotification({
          userId: artisanId,
          role: 'artisan',
          type: 'verification_update',
          message: 'Your artisan account passed all verification criteria and is now approved.',
        });
      } catch (error) {
        console.error('[artisan-verification] approval notification failed:', error instanceof Error ? error.message : error);
      }
    }

    return NextResponse.json({
      status: 'success',
      message: decision === 'auto_approved'
        ? 'All verification criteria passed. Your artisan account is now verified.'
        : 'Your application was submitted for manual admin review.',
      requires_approval: decision !== 'auto_approved',
      verification_decision: decision,
      verification_status: verificationStatus,
      face_verified: faceMatch === true,
      duplicate_of: duplicateOf,
      criteria: verificationCriteria,
    });
  } catch (e) {
    const code = typeof e === 'object' && e !== null && 'code' in e ? e.code : undefined;
    const constraint = typeof e === 'object' && e !== null && 'constraint' in e ? e.constraint : undefined;
    if (code === '23505' && constraint === 'artisans_id_number_key') {
      return NextResponse.json(
        { status: 'error', message: 'The ID number is already in use. Your application could not be saved; contact support for manual review.' },
        { status: 500 }
      );
    }
    console.error('Artisan registration failed:', e);
    return NextResponse.json({ status: 'error', message: 'Registration failed. Please try again.' }, { status: 500 });
  }
}
