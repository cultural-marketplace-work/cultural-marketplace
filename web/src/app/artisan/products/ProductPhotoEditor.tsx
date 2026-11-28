'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Camera, Crop, LoaderCircle } from 'lucide-react';

const PREVIEW_WIDTH = 1200;
const PREVIEW_HEIGHT = 675;
const CROP_RATIO = PREVIEW_WIDTH / PREVIEW_HEIGHT;

export default function ProductPhotoEditor({
  inputId,
  label,
  file,
  imageUrl,
  fit,
  fullPhotoMode = 'contain',
  disabled,
  onCropped,
}: {
  inputId: string;
  label: string;
  file: File | null;
  imageUrl?: string | null;
  fit: 'cover' | 'contain';
  fullPhotoMode?: 'contain' | 'canvas';
  disabled: boolean;
  onCropped: (file: File | null, fit: 'cover' | 'contain') => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceImage, setSourceImage] = useState<HTMLImageElement | null>(null);
  const [horizontal, setHorizontal] = useState(50);
  const [vertical, setVertical] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [photoMode, setPhotoMode] = useState<'crop' | 'original'>('crop');
  const [error, setError] = useState('');
  const [cropping, setCropping] = useState(false);
  const dialogTitleId = `${inputId}-editor-title`;

  useEffect(() => {
    if (!file) {
      setFilePreviewUrl(null);
      return;
    }

    const url = URL.createObjectURL(file);
    setFilePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!sourceUrl) {
      setSourceImage(null);
      return;
    }

    const image = new window.Image();
    image.onload = () => {
      setSourceImage(image);
      setError('');
    };
    image.onerror = () => setError('This image could not be opened. Please choose another photo.');
    image.src = sourceUrl;

    return () => {
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    if (!sourceUrl) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !cropping) setSourceUrl(null);
    }

    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [cropping, sourceUrl]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !sourceImage) return;

    canvas.width = PREVIEW_WIDTH;
    canvas.height = PREVIEW_HEIGHT;
    context.fillStyle = '#FBF9F4';
    context.fillRect(0, 0, canvas.width, canvas.height);

    if (photoMode === 'original') {
      const scale = Math.min(
        canvas.width / sourceImage.naturalWidth,
        canvas.height / sourceImage.naturalHeight,
      );
      const drawWidth = sourceImage.naturalWidth * scale;
      const drawHeight = sourceImage.naturalHeight * scale;
      context.drawImage(
        sourceImage,
        0,
        0,
        sourceImage.naturalWidth,
        sourceImage.naturalHeight,
        (canvas.width - drawWidth) / 2,
        (canvas.height - drawHeight) / 2,
        drawWidth,
        drawHeight,
      );
      return;
    }

    const maximumCropWidth = Math.min(sourceImage.naturalWidth, sourceImage.naturalHeight * CROP_RATIO);
    const cropWidth = maximumCropWidth / zoom;
    const cropHeight = cropWidth / CROP_RATIO;
    const sourceX = (sourceImage.naturalWidth - cropWidth) * horizontal / 100;
    const sourceY = (sourceImage.naturalHeight - cropHeight) * vertical / 100;

    context.drawImage(
      sourceImage,
      sourceX,
      sourceY,
      cropWidth,
      cropHeight,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  }, [horizontal, photoMode, sourceImage, vertical, zoom]);

  function chooseFile(event: React.ChangeEvent<HTMLInputElement>) {
    const selectedFile = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!selectedFile) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selectedFile.type)) {
      setError('Choose a JPEG, PNG, or WebP photo.');
      return;
    }

    setError('');
    setHorizontal(50);
    setVertical(50);
    setZoom(1);
    setPhotoMode('crop');
    setSourceFile(selectedFile);
    setSourceUrl(URL.createObjectURL(selectedFile));
  }

  async function savePhoto() {
    const canvas = previewCanvasRef.current;
    if (!canvas || !sourceFile) return;

    setCropping(true);
    setError('');
    try {
      if (photoMode === 'original') {
        if (fullPhotoMode === 'contain') {
          onCropped(sourceFile, 'contain');
        } else {
          const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
              (result) => result ? resolve(result) : reject(new Error('Could not prepare the full photo. Please try again.')),
              'image/jpeg',
              0.9,
            );
          });
          const name = sourceFile.name || 'product-photo.jpg';
          onCropped(new File([blob], name.replace(/\.[^.]+$/, '') + '-full.jpg', {
            type: 'image/jpeg',
            lastModified: Date.now(),
          }), 'cover');
        }
        setSourceUrl(null);
        return;
      }

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => result ? resolve(result) : reject(new Error('Could not create the cropped photo. Please try again.')),
          'image/jpeg',
          0.9,
        );
      });
      const name = sourceFile.name || 'product-photo.jpg';
      onCropped(new File([blob], name.replace(/\.[^.]+$/, '') + '-crop.jpg', {
        type: 'image/jpeg',
        lastModified: Date.now(),
      }), 'cover');
      setSourceUrl(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the cropped photo. Please try again.');
    } finally {
      setCropping(false);
    }
  }

  const previewUrl = filePreviewUrl ?? imageUrl ?? null;

  return (
    <>
      <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)]">
        <div className="relative aspect-video overflow-hidden rounded-lg border border-abaca-200 bg-canvas">
          {previewUrl ? (
            <Image
              src={previewUrl}
              alt={`${label} photo preview`}
              fill
              sizes="200px"
              unoptimized
              className={fit === 'contain' ? 'object-contain' : 'object-cover'}
            />
          ) : (
            <div className="flex h-full items-center justify-center gap-2 text-xs text-stone-500">
              <Camera size={16} aria-hidden="true" />
              Customer photo preview
            </div>
          )}
          <span className="absolute bottom-1.5 left-1.5 rounded bg-charcoal-950/75 px-1.5 py-1 text-[9px] font-semibold text-white">
            Customer preview
          </span>
        </div>

        <div>
          <input
            ref={fileInputRef}
            id={inputId}
            className="sr-only"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={disabled}
            onChange={chooseFile}
          />
          <button
            type="button"
            className="btn-outline min-h-10 text-xs"
            disabled={disabled}
            onClick={() => fileInputRef.current?.click()}
          >
            <Crop size={15} aria-hidden="true" />
            {previewUrl ? 'Choose or adjust photo' : 'Choose photo'}
          </button>
          <p className="mt-1.5 text-[11px] leading-5 text-stone-500">
            Preview uses the same wide frame as the customer product gallery. Adjust the crop before saving.
          </p>
        </div>
      </div>

      {error && <p role="alert" className="mt-2 text-xs font-medium text-crimson-700">{error}</p>}

      {sourceUrl && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center overflow-y-auto bg-charcoal-950/70 p-4 backdrop-blur-sm">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={dialogTitleId}
            className="my-auto w-full max-w-xl rounded-2xl border border-abaca-200 bg-white p-4 shadow-2xl sm:p-6"
          >
            <h2 id={dialogTitleId} className="font-serif text-xl font-bold text-brand-900">
              Adjust {label} photo
            </h2>
            <p className="mt-1 text-sm leading-5 text-stone-600">
              Choose a crop for the gallery frame or keep the entire photo visible.
            </p>

            <div className="mt-4 flex aspect-video items-center justify-center overflow-hidden rounded-xl border border-abaca-200 bg-canvas">
              <canvas
                ref={previewCanvasRef}
                className="block aspect-video w-full"
                aria-label={`Photo preview for ${label}`}
              />
              {!sourceImage && (
                <div className="flex aspect-video items-center justify-center gap-2 text-sm text-white">
                  <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />
                  Loading photo…
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={photoMode === 'crop'}
                className={`min-h-10 rounded-xl border px-3 text-xs font-semibold transition ${
                  photoMode === 'crop'
                    ? 'border-crimson-700 bg-crimson-50 text-crimson-800'
                    : 'border-abaca-200 bg-white text-stone-700 hover:bg-canvas'
                }`}
                disabled={!sourceImage || cropping}
                onClick={() => setPhotoMode('crop')}
              >
                Crop to gallery frame
              </button>
              <button
                type="button"
                aria-pressed={photoMode === 'original'}
                className={`min-h-10 rounded-xl border px-3 text-xs font-semibold transition ${
                  photoMode === 'original'
                    ? 'border-crimson-700 bg-crimson-50 text-crimson-800'
                    : 'border-abaca-200 bg-white text-stone-700 hover:bg-canvas'
                }`}
                disabled={!sourceImage || cropping}
                onClick={() => setPhotoMode('original')}
              >
                Use full photo (no crop)
              </button>
            </div>

            {photoMode === 'crop' && (
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold text-stone-700">
                Zoom
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="0.05"
                  value={zoom}
                  onChange={(event) => setZoom(Number(event.target.value))}
                  className="mt-2 block w-full accent-crimson-700"
                  disabled={!sourceImage || cropping}
                />
              </label>
              <label className="text-xs font-semibold text-stone-700">
                Horizontal position
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={horizontal}
                  onChange={(event) => setHorizontal(Number(event.target.value))}
                  className="mt-2 block w-full accent-crimson-700"
                  disabled={!sourceImage || cropping || (sourceImage != null && sourceImage.naturalWidth <= sourceImage.naturalHeight * CROP_RATIO)}
                />
              </label>
              <label className="text-xs font-semibold text-stone-700">
                Vertical position
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={vertical}
                  onChange={(event) => setVertical(Number(event.target.value))}
                  className="mt-2 block w-full accent-crimson-700"
                  disabled={!sourceImage || cropping || (sourceImage != null && sourceImage.naturalHeight <= sourceImage.naturalWidth / CROP_RATIO)}
                />
              </label>
            </div>
            )}

            {photoMode === 'original' && (
              <p className="mt-3 text-xs leading-5 text-stone-600">
                The complete photo will be shown inside the customer gallery without cropping. Empty space may appear around it to keep its original proportions visible.
              </p>
            )}

            {error && <p role="alert" className="mt-3 text-sm font-medium text-crimson-700">{error}</p>}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn-outline min-h-10 justify-center"
                disabled={cropping}
                onClick={() => setSourceUrl(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary min-h-10 justify-center"
                disabled={!sourceImage || cropping}
                onClick={() => void savePhoto()}
              >
                {cropping && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
                {photoMode === 'original' ? 'Use full photo' : 'Use this crop'}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
