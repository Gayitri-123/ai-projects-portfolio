/**
 * Receipt text recognition — native (iOS / Android) build.
 *
 * Tesseract.js needs WebAssembly + Web Workers, which the React Native
 * runtime (Hermes) doesn't provide, so OCR isn't available in the native app
 * today. The scan screen still lets users take or pick a photo and enter the
 * details while looking at it. On-device options for a future native build
 * (both free, both need a development build rather than Expo Go) are
 * described in the README.
 *
 * The web build uses `ocr.web.ts` instead (Metro picks it automatically).
 */

export interface OcrResult {
  text: string;
  /** Tesseract's mean word confidence, 0–100. */
  confidence: number;
}

export type OcrProgress = (status: string, progress: number) => void;

export const OCR_AVAILABLE = false;
export const OCR_UNAVAILABLE_REASON = 'Automatic text reading currently works in the web app only. On mobile you can view your photo and enter the details.';

export async function recognizeReceipt(_uri: string, _onProgress?: OcrProgress): Promise<OcrResult> {
  throw new Error(OCR_UNAVAILABLE_REASON);
}

export async function disposeOcr(): Promise<void> {}
