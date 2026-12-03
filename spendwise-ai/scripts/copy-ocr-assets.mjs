// Copies the open-source Tesseract OCR engine and English language data into
// public/ocr so the web app serves them itself — receipt images are read in
// the browser and no file is fetched from (or sent to) a third-party CDN.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const pkgDir = (name) => dirname(require.resolve(`${name}/package.json`));
const out = join(process.cwd(), 'public', 'ocr');
mkdirSync(out, { recursive: true });

const files = [
  [join(pkgDir('tesseract.js'), 'dist', 'worker.min.js'), 'worker.min.js'],
  [join(pkgDir('tesseract.js-core'), 'tesseract-core-lstm.wasm.js'), 'tesseract-core-lstm.wasm.js'],
  [join(pkgDir('tesseract.js-core'), 'tesseract-core-simd-lstm.wasm.js'), 'tesseract-core-simd-lstm.wasm.js'],
  [join(pkgDir('@tesseract.js-data/eng'), '4.0.0_best_int', 'eng.traineddata.gz'), 'eng.traineddata.gz'],
];

for (const [from, name] of files) {
  if (!existsSync(from)) {
    console.error(`[ocr] missing ${from} — run npm install`);
    process.exit(1);
  }
  copyFileSync(from, join(out, name));
}
console.log(`[ocr] copied ${files.length} files to public/ocr`);
