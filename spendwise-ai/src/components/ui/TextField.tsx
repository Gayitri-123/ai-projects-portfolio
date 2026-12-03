import { Feather } from '@expo/vector-icons';
import { forwardRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View, type StyleProp, type TextInputInstance, type TextInputProps, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { CURRENCIES } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';
import { HIT_TARGET } from '@/theme/tokens';
import type { CurrencyCode } from '@/models/types';

interface FieldProps extends Omit<TextInputProps, 'style'> {
  label: string;
  error?: string;
  helper?: string;
  left?: ReactNode;
  right?: ReactNode;
  optional?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  /** Shows a show/hide toggle for passwords. */
  secureToggle?: boolean;
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

export const TextField = forwardRef<TextInputInstance, FieldProps>(function TextField(
  { label, error, helper, left, right, optional, containerStyle, secureToggle, secureTextEntry, editable = true, ...input },
  ref,
) {
  const { colors, radius } = useTheme();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  const borderColor = error ? colors.expense : focused ? colors.primary : colors.borderStrong;
  const id = input.nativeID ?? `field-${label.replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <View style={[styles.wrap, containerStyle]}>
      <View style={styles.labelRow}>
        <Text variant="label" tone="muted" nativeID={`${id}-label`}>
          {label}
        </Text>
        {optional && (
          <Text variant="caption" tone="subtle">
            Optional
          </Text>
        )}
      </View>
      <View
        style={[
          styles.box,
          { borderColor, borderRadius: radius.md, backgroundColor: editable ? colors.surface : colors.surfaceMuted },
          focused && { borderWidth: 2, paddingHorizontal: 11 },
        ]}
      >
        {left}
        <TextInput
          ref={ref}
          {...input}
          editable={editable}
          nativeID={id}
          accessibilityLabel={label}
          aria-invalid={!!error}
          aria-describedby={error || helper ? `${id}-msg` : undefined}
          secureTextEntry={secureToggle ? hidden : secureTextEntry}
          placeholderTextColor={colors.textSubtle}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={[styles.input, { color: colors.text }, webNoOutline, input.multiline && { minHeight: 80, paddingTop: 12, textAlignVertical: 'top' }]}
        />
        {secureToggle && (
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? 'Show password' : 'Hide password'} onPress={() => setHidden((h) => !h)} hitSlop={8}>
            <Feather name={hidden ? 'eye' : 'eye-off'} size={18} color={colors.textSubtle} />
          </Pressable>
        )}
        {right}
      </View>
      {(error || helper) && (
        <View style={styles.msgRow} nativeID={`${id}-msg`}>
          {error && <Feather name="alert-circle" size={13} color={colors.expense} />}
          <Text variant="caption" tone={error ? 'expense' : 'subtle'} accessibilityLiveRegion={error ? 'polite' : 'none'} style={{ flex: 1 }}>
            {error ?? helper}
          </Text>
        </View>
      )}
    </View>
  );
});

interface AmountInputProps {
  value: string;
  onChangeText: (v: string) => void;
  currency: CurrencyCode;
  tone?: 'income' | 'expense' | 'default';
  error?: string;
  label?: string;
  autoFocus?: boolean;
  size?: 'lg' | 'md';
}

/** Large amount entry with currency symbol, decimal keypad and live grouping-free input. */
export function AmountInput({ value, onChangeText, currency, tone = 'default', error, label = 'Amount', autoFocus, size = 'lg' }: AmountInputProps) {
  const { colors, radius } = useTheme();
  const [focused, setFocused] = useState(false);
  const color = tone === 'income' ? colors.income : tone === 'expense' ? colors.expense : colors.text;
  const symbol = CURRENCIES[currency].symbol.trim();
  const big = size === 'lg';
  return (
    <View style={styles.wrap}>
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <View
        style={[
          styles.amountBox,
          {
            borderRadius: radius.lg,
            borderColor: error ? colors.expense : focused ? colors.primary : colors.borderStrong,
            borderWidth: focused || error ? 2 : 1,
            backgroundColor: colors.surface,
            paddingVertical: big ? 14 : 6,
          },
        ]}
      >
        <Text style={{ fontSize: big ? 30 : 20, fontWeight: '600', color: colors.textSubtle }}>{symbol}</Text>
        <TextInput
          value={value}
          onChangeText={(t) => onChangeText(t.replace(/[^\d.,]/g, ''))}
          keyboardType="decimal-pad"
          inputMode="decimal"
          placeholder="0"
          placeholderTextColor={colors.textSubtle}
          autoFocus={autoFocus}
          accessibilityLabel={`${label} in ${CURRENCIES[currency].name}`}
          aria-invalid={!!error}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[{ flex: 1, minWidth: 0, fontSize: big ? 34 : 20, fontWeight: '700', color, fontVariant: ['tabular-nums'], minHeight: HIT_TARGET }, webNoOutline]}
        />
      </View>
      {error && (
        <View style={styles.msgRow}>
          <Feather name="alert-circle" size={13} color={colors.expense} />
          <Text variant="caption" tone="expense" accessibilityLiveRegion="polite">
            {error}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between' },
  box: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, paddingHorizontal: 12, gap: 8, minHeight: HIT_TARGET + 2 },
  input: { flex: 1, minWidth: 0, fontSize: 15, minHeight: HIT_TARGET, paddingVertical: 10 },
  msgRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  amountBox: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16 },
});
