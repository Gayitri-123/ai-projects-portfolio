import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

/** Saves text as a file: browser download on web, share sheet on iOS/Android. */
export async function exportTextFile(filename: string, contents: string, mimeType = 'text/csv'): Promise<void> {
  if (Platform.OS === 'web') {
    // BOM so Excel opens UTF-8 (₹) correctly.
    const blob = new Blob(['\uFEFF', contents], { type: `${mimeType};charset=utf-8` });
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    return;
  }
  const file = new File(Paths.cache, filename);
  file.create({ overwrite: true });
  await file.write('\uFEFF' + contents);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: 'Export transactions', UTI: 'public.comma-separated-values-text' });
}
