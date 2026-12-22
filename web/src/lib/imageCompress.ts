/**
 * Fast client-side image compression & format helpers.
 * Reduces 5MB-12MB phone camera photos down to ~150KB while minimizing mobile RAM usage.
 */

function releaseCanvas(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

function isImageUploadFile(file: File): boolean {
  return file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.name);
}

export async function compressImage(
  file: File,
  maxWidth = 1024,
  maxHeight = 1024,
  quality = 0.78
): Promise<File> {
  if (typeof window === 'undefined' || !isImageUploadFile(file)) {
    return file;
  }

  // If already under 150 KB, no heavy resizing needed
  if (file.size <= 150 * 1024) {
    return file;
  }

  // Prefer createImageBitmap with resizeWidth for large camera photos so Chrome does not decode 48MP bitmaps into RAM
  if (typeof createImageBitmap === 'function') {
    let bitmap: ImageBitmap | null = null;
    let canvas: HTMLCanvasElement | null = null;
    try {
      const targetResize = Math.max(maxWidth, maxHeight);
      if (file.size > 400 * 1024) {
        try {
          bitmap = await createImageBitmap(file, {
            resizeWidth: targetResize,
            resizeQuality: 'high',
          });
        } catch {
          bitmap = await createImageBitmap(file);
        }
      } else {
        bitmap = await createImageBitmap(file);
      }
      let { width, height } = bitmap;

      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }

      canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) return file;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bitmap, 0, 0, width, height);
      bitmap.close();
      bitmap = null;

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas!.toBlob(resolve, 'image/jpeg', quality)
      );
      if (!blob || blob.size >= file.size) return file;

      return new File([blob], (file.name || 'photo.jpg').replace(/\.[^.]+$/, '.jpg'), {
        type: 'image/jpeg',
        lastModified: Date.now(),
      });
    } catch {
      // Fall back to HTMLImageElement below
    } finally {
      bitmap?.close();
      releaseCanvas(canvas);
    }
  }

  return new Promise<File>((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;

      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        releaseCanvas(canvas);
        resolve(file);
        return;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          releaseCanvas(canvas);
          img.src = '';
          if (!blob || blob.size >= file.size) {
            resolve(file);
          } else {
            const compressed = new File([blob], (file.name || 'photo.jpg').replace(/\.[^.]+$/, '.jpg'), {
              type: 'image/jpeg',
              lastModified: Date.now(),
            });
            resolve(compressed);
          }
        },
        'image/jpeg',
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };

    img.src = url;
  });
}

/**
 * Converts a File to a Base64 data URL for local storage caching.
 */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Reconstitutes a File object from a Base64 data URL upon restoring a draft.
 * Safe against corrupted or malformed data strings.
 */
export function dataUrlToFile(dataUrl: string, filename: string): File | null {
  try {
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.includes(',')) return null;
    const arr = dataUrl.split(',');
    const mime = arr[0].match(/:(.*?);/)?.[1] || 'image/jpeg';
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
      u8arr[n] = bstr.charCodeAt(n);
    }
    return new File([u8arr], filename, { type: mime });
  } catch {
    return null;
  }
}
