import { Platform, StyleSheet, View } from 'react-native';
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form';

import { Chip, Segmented } from '@/components/ui/Controls';
import { InlineNotice } from '@/components/ui/Feedback';
import { CategoryField, DateField } from '@/components/ui/Pickers';
import { AmountInput, TextField } from '@/components/ui/TextField';
import { Text } from '@/components/ui/Text';
import { getCategory, PAYMENT_METHODS } from '@/data/categories';
import { addDays, today } from '@/lib/dates';
import type { TransactionFormValues } from '@/lib/validation';
import { useTheme } from '@/theme/ThemeProvider';
import type { CurrencyCode, TransactionInput, TransactionType } from '@/models/types';

type Form = UseFormReturn<TransactionFormValues, unknown, TransactionInput>;

/** The add/edit transaction fields, bound to a form from `useTransactionForm`. */
export function TransactionFormFields({ form, currency, autoFocusAmount }: { form: Form; currency: CurrencyCode; autoFocusAmount?: boolean }) {
  const { colors } = useTheme();
  const { control, setValue, getValues, formState } = form;
  const type = useWatch({ control, name: 'type' });
  const notes = useWatch({ control, name: 'notes' });
  const errorCount = Object.keys(formState.errors).length;

  const switchType = (next: TransactionType) => {
    setValue('type', next);
    // Keep the category only if it belongs to the new type.
    const cat = getValues('categoryId');
    if (cat && getCategory(cat).type !== next) setValue('categoryId', '');
  };

  return (
    <View style={{ gap: 20 }}>
      <Segmented
        accessibilityLabel="Transaction type"
        value={type}
        onChange={switchType}
        options={[
          { value: 'expense', label: 'Expense', icon: 'arrow-up-right', tint: colors.expense },
          { value: 'income', label: 'Income', icon: 'arrow-down-left', tint: colors.income },
        ]}
      />
      <Controller
        control={control}
        name="amount"
        render={({ field, fieldState }) => (
          <AmountInput value={field.value} onChangeText={field.onChange} currency={currency} tone={type === 'income' ? 'income' : 'expense'} error={fieldState.error?.message} autoFocus={autoFocusAmount && Platform.OS === 'web'} />
        )}
      />
      <Controller
        control={control}
        name="description"
        render={({ field, fieldState }) => (
          <TextField
            label="Merchant or description"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            placeholder={type === 'income' ? 'e.g. Salary — Acme Technologies' : 'e.g. DMart, Uber, Netflix'}
            maxLength={80}
            returnKeyType="next"
          />
        )}
      />
      <Controller control={control} name="categoryId" render={({ field, fieldState }) => <CategoryField type={type} value={field.value} onChange={field.onChange} error={fieldState.error?.message} />} />
      <Controller
        control={control}
        name="date"
        render={({ field, fieldState }) => (
          <View style={{ gap: 8 }}>
            <DateField value={field.value} onChange={field.onChange} error={fieldState.error?.message} max={addDays(today(), 365)} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label="Today" selected={field.value === today()} onPress={() => field.onChange(today())} />
              <Chip label="Yesterday" selected={field.value === addDays(today(), -1)} onPress={() => field.onChange(addDays(today(), -1))} />
            </View>
          </View>
        )}
      />
      <Controller
        control={control}
        name="paymentMethod"
        render={({ field }) => (
          <View style={{ gap: 8 }}>
            <Text variant="label" tone="muted">
              Payment method
            </Text>
            <View accessibilityRole="radiogroup" style={styles.chips}>
              {PAYMENT_METHODS.map((m) => (
                <Chip key={m.id} label={m.label} icon={m.icon as never} selected={field.value === m.id} onPress={() => field.onChange(m.id)} />
              ))}
            </View>
          </View>
        )}
      />
      <Controller
        control={control}
        name="notes"
        render={({ field, fieldState }) => (
          <TextField label="Notes" optional value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} placeholder="Anything to remember about this?" multiline maxLength={280} helper={`${notes.length}/280`} />
        )}
      />
      {errorCount > 0 && <InlineNotice tone="error">{`Please fix ${errorCount} field${errorCount === 1 ? '' : 's'} above before saving.`}</InlineNotice>}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
