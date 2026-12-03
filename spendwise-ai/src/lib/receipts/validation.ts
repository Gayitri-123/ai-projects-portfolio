/**
 * Checks on a selected receipt image before OCR, and on the OCR result after.
 * Errors are worded so the user knows what to do next.
 */

export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/bmp'] as const;
export const MAX_BYTES = 10 * 1024 * 1024;
export const MIN_SIDE = 400;
export const MAX_SIDE = 10000;

export interface ImageInfo {
  mimeType?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  width: number;
  height: number;
}

export type ImageCheck = { ok: true } | { ok: false; code: 'unsupported' | 'too_large' | 'too_small' | 'empty'; message: string };

function typeOf(info: ImageInfo): string | null {
  if (info.mimeType) return info.mimeType.toLowerCase();
  const ext = info.fileName?.split('.').pop()?.toLowerCase();
  if (!ext) return null;
  return { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', bmp: 'image/bmp', heic: 'image/heic', heif: 'image/heif', pdf: 'application/pdf', gif: 'image/gif' }[ext] ?? `unknown/${ext}`;
}

export function checkImage(info: ImageInfo): ImageCheck {
  const type = typeOf(info);
  if (info.fileSize === 0) return { ok: false, code: 'empty', message: 'That file is empty. Please choose another photo.' };
  if (type && !(ACCEPTED_TYPES as readonly string[]).includes(type)) {
    const hint = type.includes('heic') || type.includes('heif') ? ' HEIC photos aren’t supported in the browser — export as JPEG first.' : type === 'application/pdf' ? ' PDFs aren’t supported — take a screenshot or photo instead.' : '';
    return { ok: false, code: 'unsupported', message: `Unsupported file type. Please use a JPEG, PNG or WebP image.${hint}` };
  }
  if (info.fileSize != null && info.fileSize > MAX_BYTES) return { ok: false, code: 'too_large', message: 'That image is larger than 10 MB. Please choose a smaller photo.' };
  if (info.width > 0 && info.height > 0) {
    if (Math.min(info.width, info.height) < MIN_SIDE) return { ok: false, code: 'too_small', message: `The image is too small to read (${info.width}×${info.height}px). Use a photo at least ${MIN_SIDE}px on its shortest side.` };
    if (Math.max(info.width, info.height) > MAX_SIDE) return { ok: false, code: 'too_large', message: 'The image dimensions are too large. Please use a smaller photo.' };
  }
  return { ok: true };
}

export const MIN_CONFIDENCE = 45;
export const MIN_CHARS = 20;

export type OcrQuality = { ok: true; warning?: string } | { ok: false; message: string };

/** Judges whether OCR output is usable. Low confidence or almost no text usually means blur, glare or a non-receipt image. */
export function assessOcr(text: string, confidence: number): OcrQuality {
  const chars = (text.match(/[A-Za-z0-9]/g) ?? []).length;
  if (chars < MIN_CHARS) return { ok: false, message: 'No readable text was found. The photo may be blurry, too dark, or not a receipt. Try again with the whole receipt in focus and good lighting — or enter the details manually.' };
  if (confidence < MIN_CONFIDENCE) return { ok: false, message: `The text was too unclear to read reliably (confidence ${Math.round(confidence)}%). Try a sharper, flatter photo — or enter the details manually.` };
  if (confidence < 70) return { ok: true, warning: `Text recognition confidence was only ${Math.round(confidence)}%, so check every field carefully.` };
  return { ok: true };
}
