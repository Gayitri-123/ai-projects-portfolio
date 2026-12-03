import * as ImagePicker from 'expo-image-picker';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { useLayout } from '@/components/layout/useLayout';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Controls';
import { EmptyState, InlineNotice, Pill, ProgressBar } from '@/components/ui/Feedback';
import { AmountInput } from '@/components/ui/TextField';
import { Text } from '@/components/ui/Text';
import { disposeOcr, OCR_AVAILABLE, OCR_UNAVAILABLE_REASON, recognizeReceipt } from '@/features/receipts/ocr';
import { TransactionFormFields } from '@/features/transactions/TransactionFormFields';
import { useTransactionForm } from '@/features/transactions/useTransactionForm';
import { getCategory } from '@/data/categories';
import { formatDate, today } from '@/lib/dates';
import { findPossibleDuplicates } from '@/lib/duplicates';
import { newId } from '@/lib/ids';
import { formatMoney, parseAmount, toInputString } from '@/lib/money';
import { suggestCategory } from '@/lib/receipts/categorize';
import { parseReceiptText, type FieldConfidence, type ParsedReceipt } from '@/lib/receipts/parser';
import { assessOcr, checkImage } from '@/lib/receipts/validation';
import { useAppStore } from '@/store/AppStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { TransactionFormValues } from '@/lib/validation';
import type { CurrencyCode } from '@/models/types';

type Stage =
  | { kind: 'pick'; error?: string }
  | { kind: 'reading'; uri: string; status: string; progress: number }
  | { kind: 'review'; uri: string | null; parsed: ParsedReceipt | null; ocrWarning?: string; scanId: string; categoryHint: string | null; initial: Partial<TransactionFormValues> }
  | { kind: 'failed'; uri: string; message: string };

const STATUS_TEXT: Record<string, string> = {
  'loading tesseract core': 'Loading text recognition…',
  'initializing tesseract': 'Starting text recognition…',
  'loading language traineddata': 'Loading English language data…',
  'initializing api': 'Preparing…',
  'recognizing text': 'Reading your receipt…',
};

/**
 * Receipt scanning: pick or capture a photo → read it on-device → review and
 * correct every field → confirm → save. OCR output is only ever a suggestion.
 */
export function ReceiptScanScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const { gutter } = useLayout();
  const { profile } = useAppStore();
  const currency = profile?.currency ?? 'INR';
  const [stage, setStage] = useState<Stage>({ kind: 'pick' });
  const runId = useRef(0);

  useEffect(() => () => void disposeOcr(), []);

  const manual = (uri: string | null) => setStage({ kind: 'review', uri, parsed: null, scanId: newId(), categoryHint: null, initial: { type: 'expense', date: today() } });

  const choose = async (source: 'camera' | 'library') => {
    try {
      if (Platform.OS !== 'web') {
        const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          return setStage({ kind: 'pick', error: source === 'camera' ? 'Camera access is off for SpendWise AI. You can turn it on in Settings, choose a photo instead, or enter the receipt manually.' : 'Photo access is off for SpendWise AI. You can turn it on in Settings, or enter the receipt manually.' });
        }
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9, allowsEditing: false, exif: false, base64: false };
      const result = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const check = checkImage({ mimeType: asset.mimeType, fileName: asset.fileName, fileSize: asset.fileSize, width: asset.width, height: asset.height });
      if (!check.ok) return setStage({ kind: 'pick', error: check.message });
      if (!OCR_AVAILABLE) return manual(asset.uri);
      await read(asset.uri);
    } catch {
      setStage({ kind: 'pick', error: 'That image couldn’t be opened. Please try a different photo.' });
    }
  };

  const read = async (uri: string) => {
    const run = ++runId.current;
    setStage({ kind: 'reading', uri, status: 'Starting…', progress: 0 });
    try {
      const { text, confidence } = await recognizeReceipt(uri, (status, progress) => {
        if (run === runId.current) setStage({ kind: 'reading', uri, status: STATUS_TEXT[status] ?? 'Working…', progress });
      });
      if (run !== runId.current) return;
      const quality = assessOcr(text, confidence);
      if (!quality.ok) return setStage({ kind: 'failed', uri, message: quality.message });
      const parsed = parseReceiptText(text, { currency, today: today() });
      const cat = suggestCategory(parsed.merchant?.value ?? null, text);
      setStage({
        kind: 'review',
        uri,
        parsed,
        ocrWarning: quality.warning,
        scanId: newId(),
        categoryHint: cat.matched ? `Suggested from “${cat.matched}”` : null,
        initial: {
          type: 'expense',
          amount: parsed.total ? toInputString(parsed.total.value, currency) : '',
          description: parsed.merchant?.value ?? '',
          date: parsed.date?.value ?? today(),
          categoryId: cat.categoryId,
          paymentMethod: 'card',
          notes: '',
        },
      });
    } catch {
      if (run === runId.current) setStage({ kind: 'failed', uri, message: 'Text recognition couldn’t run in this browser. Check your connection (the OCR files load from this site the first time) and try again, or enter the details manually.' });
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: gutter, paddingBottom: 48, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
      <View style={{ width: '100%', maxWidth: 720, gap: 16 }}>
        {stage.kind === 'pick' && (
          <Card title="Scan a receipt" subtitle="The photo is read on your device and never uploaded.">
            {stage.error && (
              <InlineNotice tone="error" style={{ marginBottom: 12 }}>
                {stage.error}
              </InlineNotice>
            )}
            {!OCR_AVAILABLE && (
              <InlineNotice tone="info" style={{ marginBottom: 12 }}>
                {OCR_UNAVAILABLE_REASON}
              </InlineNotice>
            )}
            <EmptyState compact icon="camera" title="Take or choose a photo" message="Lay the receipt flat in good light with the total and date visible. JPEG, PNG or WebP, up to 10 MB." />
            <View style={styles.actions}>
              <Button label="Take photo" icon="camera" onPress={() => choose('camera')} style={{ flex: 1 }} />
              <Button label="Choose image" icon="image" variant="secondary" onPress={() => choose('library')} style={{ flex: 1 }} />
            </View>
            <Button label="Enter details manually instead" variant="ghost" onPress={() => manual(null)} style={{ marginTop: 8 }} />
            {stage.error && Platform.OS !== 'web' && <Button label="Open app settings" variant="ghost" icon="settings" onPress={() => Linking.openSettings()} />}
          </Card>
        )}

        {stage.kind === 'reading' && (
          <Card title="Reading receipt…">
            <Image source={{ uri: stage.uri }} style={styles.preview} resizeMode="contain" accessibilityLabel="Selected receipt photo" />
            <View style={{ gap: 8, marginTop: 12 }} accessibilityLiveRegion="polite">
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                <ActivityIndicator color={colors.primary} />
                <Text tone="muted">{stage.status}</Text>
              </View>
              <ProgressBar value={stage.progress * 100} accessibilityLabel="Text recognition progress" />
              <Text variant="caption" tone="subtle">
                The first scan loads about 7 MB of OCR data from this site; later scans are faster.
              </Text>
            </View>
            <Button
              label="Cancel"
              variant="secondary"
              onPress={() => {
                runId.current++;
                setStage({ kind: 'pick' });
              }}
              style={{ marginTop: 12 }}
            />
          </Card>
        )}

        {stage.kind === 'failed' && (
          <Card title="Couldn’t read this receipt">
            <Image source={{ uri: stage.uri }} style={styles.preview} resizeMode="contain" accessibilityLabel="Selected receipt photo" />
            <InlineNotice tone="error" style={{ marginTop: 12 }}>
              {stage.message}
            </InlineNotice>
            <View style={styles.actions}>
              <Button label="Try another photo" icon="refresh-cw" onPress={() => setStage({ kind: 'pick' })} style={{ flex: 1 }} />
              <Button label="Retry this photo" variant="secondary" onPress={() => read(stage.uri)} style={{ flex: 1 }} />
            </View>
            <Button label="Enter details manually" variant="ghost" onPress={() => manual(stage.uri)} style={{ marginTop: 8 }} />
          </Card>
        )}

        {stage.kind === 'review' && <ReceiptReview key={stage.scanId} stage={stage} currency={currency} onRescan={() => setStage({ kind: 'pick' })} onDone={() => router.replace('/transactions')} />}
      </View>
    </ScrollView>
  );
}

const CONF: Record<FieldConfidence, { label: string; tone: 'primary' | 'warning' | 'expense' }> = {
  high: { label: 'Detected — please check', tone: 'primary' },
  medium: { label: 'Best guess — please check', tone: 'warning' },
  low: { label: 'Uncertain — please check', tone: 'expense' },
};

function ReceiptReview({ stage, currency, onRescan, onDone }: { stage: Extract<Stage, { kind: 'review' }>; currency: CurrencyCode; onRescan: () => void; onDone: () => void }) {
  const { transactions, addReceiptTransaction } = useAppStore();
  const [receiptId] = useState(newId);
  const [confirmed, setConfirmed] = useState(false);
  const [dupAccepted, setDupAccepted] = useState(false);
  const [tax, setTax] = useState(stage.parsed?.tax ? toInputString(stage.parsed.tax.value, currency) : '');
  const [taxError, setTaxError] = useState<string>();
  const p = stage.parsed;

  const { form, submit, saving } = useTransactionForm({
    currency,
    defaultType: 'expense',
    initial: stage.initial,
    save: (id, input) => {
      const taxParsed = tax.trim() ? parseAmount(tax, currency) : null;
      return addReceiptTransaction({ transactionId: id, receiptId }, input, {
        merchant: input.description,
        date: input.date,
        total: input.amount,
        tax: taxParsed && taxParsed.ok ? taxParsed.value : null,
      });
    },
  });

  const values = form.watch();
  const amount = parseAmount(values.amount, currency);
  const dups = amount.ok ? findPossibleDuplicates(transactions, { type: values.type, amount: amount.value, date: values.date, description: values.description }) : [];

  const save = async () => {
    if (tax.trim()) {
      const t = parseAmount(tax, currency);
      if (!t.ok) return setTaxError(t.error);
      if (amount.ok && t.value >= amount.value) return setTaxError('Tax should be less than the total.');
    }
    setTaxError(undefined);
    const saved = await submit();
    if (saved) onDone();
  };

  const tag = (c: FieldConfidence | undefined, source?: string) =>
    c ? (
      <View style={{ gap: 2 }}>
        <Pill label={CONF[c].label} icon="eye" tone={CONF[c].tone} />
        {source && (
          <Text variant="caption" tone="subtle" numberOfLines={1}>{`From: “${source}”`}</Text>
        )}
      </View>
    ) : null;

  return (
    <>
      <Card title={p ? 'Check the details' : 'Enter receipt details'} subtitle={p ? 'Text recognition makes mistakes — correct anything that’s wrong.' : 'Type the details from your receipt.'}>
        {stage.uri && <Image source={{ uri: stage.uri }} style={styles.preview} resizeMode="contain" accessibilityLabel="Receipt photo for reference" />}
        {p && (
          <View style={{ gap: 8, marginTop: 12 }}>
            {stage.ocrWarning && <InlineNotice tone="warning">{stage.ocrWarning}</InlineNotice>}
            {p.warnings.map((w) => (
              <InlineNotice key={w} tone="warning">
                {w}
              </InlineNotice>
            ))}
            <View style={styles.detected}>
              <Detected label="Merchant" value={p.merchant?.value ?? 'Not found'} tag={tag(p.merchant?.confidence, p.merchant?.source)} />
              <Detected label="Total" value={p.total ? formatMoney(p.total.value, currency) : 'Not found'} tag={tag(p.total?.confidence, p.total?.source)} />
              <Detected label="Date" value={p.date ? formatDate(p.date.value) : 'Not found'} tag={tag(p.date?.confidence, p.date?.source)} />
              <Detected label="Tax" value={p.tax ? formatMoney(p.tax.value, currency) : 'Not found'} tag={tag(p.tax?.confidence, p.tax?.source)} />
            </View>
            {stage.categoryHint && <Text variant="caption" tone="muted">{`Category: ${getCategory(stage.initial.categoryId as never).label} (${stage.categoryHint.toLowerCase()}) — change it if needed.`}</Text>}
          </View>
        )}
      </Card>

      <Card>
        <TransactionFormFields form={form} currency={currency} />
        <View style={{ marginTop: 16, gap: 6 }}>
          <AmountInput label="Tax on receipt (optional)" value={tax} onChangeText={(t) => { setTax(t); setTaxError(undefined); }} currency={currency} error={taxError} size="md" />
          <Text variant="caption" tone="subtle">
            Stored with the receipt summary for your records. It doesn’t change the transaction amount.
          </Text>
        </View>
        {dups.length > 0 && (
          <InlineNotice tone="warning" title="This may already be recorded" style={{ marginTop: 16 }}>
            <View style={{ gap: 6 }}>
              {dups.slice(0, 3).map((d) => (
                <Text key={d.id} variant="caption" tone="muted">{`• ${d.description} — ${formatMoney(d.amount, currency)} on ${formatDate(d.date)}`}</Text>
              ))}
              <Checkbox label="It’s a different purchase — save anyway" checked={dupAccepted} onChange={setDupAccepted} />
            </View>
          </InlineNotice>
        )}
        <View style={{ marginTop: 12 }}>
          <Checkbox label="I’ve checked every field against the receipt" description="Required — scanned values are only suggestions." checked={confirmed} onChange={setConfirmed} />
        </View>
        <View style={styles.actions}>
          <Button label="Scan again" variant="secondary" icon="camera" onPress={onRescan} style={{ flex: 1 }} />
          <Button label="Save expense" icon="check" onPress={save} loading={saving} disabled={!confirmed || (dups.length > 0 && !dupAccepted)} style={{ flex: 1 }} accessibilityHint="Saves the reviewed transaction" />
        </View>
      </Card>
    </>
  );
}

function Detected({ label, value, tag }: { label: string; value: string; tag: React.ReactNode }) {
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, gap: 4 }}>
      <Text variant="caption" tone="subtle">
        {label}
      </Text>
      <Text variant="bodyStrong" numeric>
        {value}
      </Text>
      {tag}
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { width: '100%', height: 260, borderRadius: 12, backgroundColor: 'rgba(127,127,127,0.08)' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16, flexWrap: 'wrap' },
  detected: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 4 },
});
