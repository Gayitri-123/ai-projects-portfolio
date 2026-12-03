/**
 * Receipt text recognition — web build, using Tesseract.js (Apache-2.0).
 *
 * Everything runs in the user's browser: the worker script, OCR engine
 * (WebAssembly) and English language data are served by this app from
 * /ocr (copied by scripts/copy-ocr-assets.mjs), and the image never leaves
 * the device. Nothing is uploaded and no third-party CDN is contacted.
 */
import type { OcrProgress, OcrResult } from './ocr';

export type { OcrProgress, OcrResult } from './ocr';

export const OCR_AVAILABLE = true;
export const OCR_UNAVAILABLE_REASON = '';

type Worker = Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>>;

let workerPromise: Promise<Worker> | null = null;
let progressListener: OcrProgress | undefined;

function assetBase(): string {
  return `${window.location.origin}/ocr`;
}

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker, OEM } = await import('tesseract.js');
      const base = assetBase();
      return createWorker('eng', OEM.LSTM_ONLY, {
        workerPath: `${base}/worker.min.js`,
        corePath: base,
        langPath: base,
        gzip: true,
        workerBlobURL: false,
        logger: (m: { status: string; progress: number }) => progressListener?.(m.status, m.progress),
      });
    })().catch((e) => {
      workerPromise = null; // allow a retry after a failed load
      throw e;
    });
  }
  return workerPromise;
}

export async function recognizeReceipt(uri: string, onProgress?: OcrProgress): Promise<OcrResult> {
  progressListener = onProgress;
  try {
    const worker = await getWorker();
    const { data } = await worker.recognize(uri);
    return { text: data.text ?? '', confidence: data.confidence ?? 0 };
  } finally {
    progressListener = undefined;
  }
}

/** Frees the OCR worker (~30 MB) when leaving the scan screen. */
export async function disposeOcr(): Promise<void> {
  const p = workerPromise;
  workerPromise = null;
  if (p) await (await p).terminate().catch(() => {});
}
