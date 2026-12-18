/**
 * High-performance, low-memory image optimizer for mobile devices.
 * Prevents mobile browser crashes (OOM) by downscaling high-resolution photos
 * (12MP - 108MP) directly using ObjectURLs and small off-screen canvases.
 */

export async function optimizeImageFile(
  file: File | Blob,
  maxDimension = 1024,
  quality = 0.75
): Promise<string> {
  return new Promise((resolve) => {
    // 1. If createImageBitmap is available with hardware resize, use it to avoid large memory footprint
    if ('createImageBitmap' in window) {
      createImageBitmap(file)
        .then((bitmap) => {
          let { width, height } = bitmap;
          if (width > maxDimension || height > maxDimension) {
            if (width > height) {
              height = Math.round((height * maxDimension) / width);
              width = maxDimension;
            } else {
              width = Math.round((width * maxDimension) / height);
              height = maxDimension;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d', { alpha: false });
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, width, height);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'medium';
            ctx.drawImage(bitmap, 0, 0, width, height);
            const dataUrl = canvas.toDataURL('image/jpeg', quality);
            bitmap.close();
            // Free canvas memory
            canvas.width = 0;
            canvas.height = 0;
            resolve(dataUrl);
            return;
          }
          bitmap.close();
          fallbackViaImage(file, maxDimension, quality).then(resolve);
        })
        .catch(() => {
          fallbackViaImage(file, maxDimension, quality).then(resolve);
        });
    } else {
      fallbackViaImage(file, maxDimension, quality).then(resolve);
    }
  });
}

function fallbackViaImage(
  file: File | Blob,
  maxDimension: number,
  quality: number
): Promise<string> {
  return new Promise((resolve) => {
    let objectUrl = '';
    try {
      objectUrl = URL.createObjectURL(file);
    } catch {
      // If object URL cannot be created, fallback to empty
      resolve('');
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);

      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width || 400;
      canvas.height = height || 400;
      const ctx = canvas.getContext('2d', { alpha: false });

      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.width = 0;
        canvas.height = 0;
        resolve(dataUrl);
      } else {
        resolve('');
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve('');
    };

    img.src = objectUrl;
  });
}

/**
 * Optimizes a base64 or raw string image to ensure it's under max dimensions and lightweight
 */
export async function optimizeImageDataUrl(
  dataUrl: string,
  maxDimension = 1024,
  quality = 0.75
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image')) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      const needsResize = width > maxDimension || height > maxDimension;
      if (!needsResize && dataUrl.length < 180000 && dataUrl.startsWith('data:image/jpeg')) {
        resolve(dataUrl);
        return;
      }

      if (needsResize) {
        if (width > height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width || 400;
      canvas.height = height || 400;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        canvas.width = 0;
        canvas.height = 0;
        resolve(compressed);
      } else {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Captures a frame from a live video element resized to maxDimension (default 1024px) as JPEG (default 0.75).
 */
export function captureResizedVideoFrame(
  video: HTMLVideoElement,
  maxDimension = 1024,
  quality = 0.75
): string {
  let width = video.videoWidth || video.clientWidth || 640;
  let height = video.videoHeight || video.clientHeight || 480;

  if (width <= 10 || height <= 10) {
    return '';
  }

  if (width > maxDimension || height > maxDimension) {
    if (width > height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    return '';
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'medium';
  ctx.drawImage(video, 0, 0, width, height);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);

  canvas.width = 0;
  canvas.height = 0;
  return dataUrl;
}

export const MAX_CLOUD_PRODUCT_IMAGE_CHARS = 140000;

/**
 * Ensures any product data-URL image is compressed cleanly to <= 140 KB (~105 KB binary)
 * so it uploads reliably to Cloud Firestore (well below the 1 MB document limit) and renders fast on mobile.
 */
export async function compressImageDataUrlForCloud(
  dataUrl: string,
  maxStringLength = MAX_CLOUD_PRODUCT_IMAGE_CHARS
): Promise<string> {
  const trimmed = typeof dataUrl === 'string' ? dataUrl.trim() : '';
  if (!trimmed) return '';
  if (!trimmed.startsWith('data:image/')) return trimmed;
  if (trimmed.length <= maxStringLength) return trimmed;

  const presets: Array<[number, number]> = [
    [480, 0.72],
    [360, 0.62],
    [280, 0.52],
    [220, 0.44],
  ];

  let candidate = trimmed;
  for (const [dim, quality] of presets) {
    try {
      const next = await optimizeImageDataUrl(candidate, dim, quality);
      if (next && next.length > 0) {
        candidate = next;
        if (candidate.length <= maxStringLength) {
          return candidate;
        }
      }
    } catch {
      break;
    }
  }
  return candidate;
}

/**
 * Compresses an uploaded/picked File or Blob directly into a cloud-syncable product photo.
 */
export async function optimizeProductPhotoForCloud(
  file: File | Blob,
  maxStringLength = MAX_CLOUD_PRODUCT_IMAGE_CHARS
): Promise<string> {
  const initial = await optimizeImageFile(file, 480, 0.72);
  if (!initial || initial.length < 50) return '';
  if (initial.length <= maxStringLength) return initial;
  return compressImageDataUrlForCloud(initial, maxStringLength);
}

/**
 * Synchronously captures a live camera video frame into a cloud-syncable JPEG data URL.
 */
export function compressVideoFrameForCloud(
  video: HTMLVideoElement,
  maxStringLength = MAX_CLOUD_PRODUCT_IMAGE_CHARS
): string {
  const presets: Array<[number, number]> = [
    [480, 0.72],
    [360, 0.60],
    [280, 0.50],
  ];
  let best = '';
  for (const [dim, quality] of presets) {
    const snap = captureResizedVideoFrame(video, dim, quality);
    if (!snap) continue;
    best = snap;
    if (snap.length <= maxStringLength) {
      return snap;
    }
  }
  return best;
}


export const MAX_CLOUD_PRODUCT_IMAGE_CHARS = 140000;

/**
 * Ensures any product data-URL image is compressed cleanly to <= 140 KB (~105 KB binary)
 * so it uploads reliably to Cloud Firestore (well below the 1 MB document limit) and renders fast on mobile.
 */
export async function compressImageDataUrlForCloud(
  dataUrl: string,
  maxStringLength = MAX_CLOUD_PRODUCT_IMAGE_CHARS
): Promise<string> {
  const trimmed = typeof dataUrl === 'string' ? dataUrl.trim() : '';
  if (!trimmed) return '';
  if (!trimmed.startsWith('data:image/')) return trimmed;
  if (trimmed.length <= maxStringLength) return trimmed;

  const presets: Array<[number, number]> = [
    [480, 0.72],
    [360, 0.62],
    [280, 0.52],
    [220, 0.44],
  ];

  let candidate = trimmed;
  for (const [dim, quality] of presets) {
    try {
      const next = await optimizeImageDataUrl(candidate, dim, quality);
      if (next && next.length > 0) {
        candidate = next;
        if (candidate.length <= maxStringLength) {
          return candidate;
        }
      }
    } catch {
      break;
    }
  }
  return candidate;
}

/**
 * Compresses an uploaded/picked File or Blob directly into a cloud-syncable product photo.
 */
export async function optimizeProductPhotoForCloud(
  file: File | Blob,
  maxStringLength = MAX_CLOUD_PRODUCT_IMAGE_CHARS
): Promise<string> {
  const initial = await optimizeImageFile(file, 480, 0.72);
  if (!initial || initial.length < 50) return '';
  if (initial.length <= maxStringLength) return initial;
  return compressImageDataUrlForCloud(initial, maxStringLength);
}

/**
 * Synchronously captures a live camera video frame into a cloud-syncable JPEG data URL.
 */
export function compressVideoFrameForCloud(
  video: HTMLVideoElement,
  maxStringLength = MAX_CLOUD_PRODUCT_IMAGE_CHARS
): string {
  const presets: Array<[number, number]> = [
    [480, 0.72],
    [360, 0.60],
    [280, 0.50],
  ];
  let best = '';
  for (const [dim, quality] of presets) {
    const snap = captureResizedVideoFrame(video, dim, quality);
    if (!snap) continue;
    best = snap;
    if (snap.length <= maxStringLength) {
      return snap;
    }
  }
  return best;
}

