import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLayout } from '@/components/layout/useLayout';
import { Button, IconButton } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/Feedback';
import { ConfirmDialog } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { TransactionFormFields } from '@/features/transactions/TransactionFormFields';
import { useTransactionForm } from '@/features/transactions/useTransactionForm';
import { useAppStore } from '@/store/AppStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { Transaction } from '@/models/types';

export function TransactionFormScreen({ id }: { id?: string }) {
  const { transactions, status } = useAppStore();
  const { colors } = useTheme();
  const router = useRouter();
  const existing = id ? transactions.find((t) => t.id === id) : undefined;

  if (id && !existing) {
    return (
      <View style={[styles.flex, { backgroundColor: colors.background, justifyContent: 'center' }]}>
        {status === 'ready' ? <EmptyState icon="alert-circle" title="Transaction not found" message="It may have been deleted." actionLabel="Back to transactions" onAction={() => router.replace('/transactions')} /> : null}
      </View>
    );
  }
  // Keyed so the form starts fresh for each transaction being edited.
  return <TransactionFormView key={existing?.id ?? 'new'} existing={existing} />;
}

function TransactionFormView({ existing }: { existing?: Transaction }) {
  const router = useRouter();
  const params = useLocalSearchParams<{ type?: string }>();
  const { colors } = useTheme();
  const { isMobile } = useLayout();
  const insets = useSafeAreaInsets();
  const { profile, addTransaction, updateTransaction, deleteTransaction } = useAppStore();
  const currency = profile?.currency ?? 'INR';
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const { form, submit, saving } = useTransactionForm({
    existing,
    currency,
    defaultType: params.type === 'income' ? 'income' : 'expense',
    save: existing ? updateTransaction : addTransaction,
  });
  const type = form.watch('type');

  const close = () => (router.canGoBack() ? router.back() : router.replace('/transactions'));
  const cancel = () => (form.formState.isDirty ? setConfirmDiscard(true) : close());
  const save = async (addAnother = false) => {
    const saved = await submit({ addAnother });
    if (saved && !addAnother) close();
  };

  const title = existing ? 'Edit transaction' : type === 'income' ? 'Add income' : 'Add expense';

  const dialogs = (
    <>
      <ConfirmDialog
        visible={confirmDelete}
        title="Delete this transaction?"
        message="It will be removed and your balance, budgets and reports recalculated. You can undo right after."
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          if (!existing || deleting) return;
          setDeleting(true);
          const ok = await deleteTransaction(existing.id);
          setDeleting(false);
          setConfirmDelete(false);
          if (ok) close();
        }}
      />
      <ConfirmDialog
        visible={confirmDiscard}
        title="Discard changes?"
        message="You have unsaved changes to this transaction."
        confirmLabel="Discard"
        destructive
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          close();
        }}
      />
    </>
  );

  if (isMobile) {
    return (
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.flex, { backgroundColor: colors.background }]}>
        <View style={[styles.mobileHeader, { paddingTop: insets.top + 6, borderBottomColor: colors.border, backgroundColor: colors.background }]}>
          <IconButton icon="x" label="Cancel" onPress={cancel} />
          <Text variant="heading" accessibilityRole="header" style={{ flex: 1, textAlign: 'center' }}>
            {title}
          </Text>
          {existing ? <IconButton icon="trash-2" label="Delete transaction" color={colors.expense} onPress={() => setConfirmDelete(true)} /> : <View style={{ width: 44 }} />}
        </View>
        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
          <TransactionFormFields form={form} currency={currency} autoFocusAmount={!existing} />
        </ScrollView>
        <View style={[styles.mobileFooter, { paddingBottom: Math.max(insets.bottom, 12), borderTopColor: colors.border, backgroundColor: colors.surface }]}>
          {!existing && <Button label="Save & add another" variant="secondary" onPress={() => save(true)} disabled={saving} style={{ flex: 1 }} size="lg" />}
          <Button label={existing ? 'Save changes' : 'Save'} onPress={() => save(false)} loading={saving} style={{ flex: 1 }} size="lg" />
        </View>
        {dialogs}
      </KeyboardAvoidingView>
    );
  }

  return (
    <ScrollView style={[styles.flex, { backgroundColor: colors.background }]} contentContainerStyle={{ padding: 32, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
      <Card style={{ width: '100%', maxWidth: 640 }} title={title} subtitle="Amounts are stored exactly, to the paisa/cent." action={existing ? <Button label="Delete" icon="trash-2" variant="dangerGhost" size="sm" onPress={() => setConfirmDelete(true)} /> : undefined}>
        <TransactionFormFields form={form} currency={currency} autoFocusAmount={!existing} />
        <View style={[styles.desktopActions, { borderTopColor: colors.border }]}>
          <Button label="Cancel" variant="secondary" onPress={cancel} />
          <View style={{ flex: 1 }} />
          {!existing && <Button label="Save & add another" variant="ghost" onPress={() => save(true)} disabled={saving} />}
          <Button label={existing ? 'Save changes' : 'Save transaction'} icon="check" onPress={() => save(false)} loading={saving} />
        </View>
      </Card>
      {dialogs}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  mobileHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  mobileFooter: { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  desktopActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 24, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth },
});
