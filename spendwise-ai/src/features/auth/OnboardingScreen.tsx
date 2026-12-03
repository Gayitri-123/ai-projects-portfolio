import { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { focusRing, type InteractionState, Button } from '@/components/ui/Button';
import { AmountInput } from '@/components/ui/TextField';
import { Text } from '@/components/ui/Text';
import { AuthFrame } from '@/features/auth/AuthFrame';
import { currentMonth } from '@/lib/dates';
import { CURRENCIES, parseAmount } from '@/lib/money';
import { useAppStore } from '@/store/AppStore';
import { useTheme } from '@/theme/ThemeProvider';
import type { CurrencyCode } from '@/models/types';

export function OnboardingScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { profile, updateProfile, upsertBudget } = useAppStore();
  const [step, setStep] = useState<0 | 1>(0);
  const [currency, setCurrency] = useState<CurrencyCode>(profile?.currency ?? 'INR');
  const [budget, setBudget] = useState('');
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  const finish = async (skipBudget: boolean) => {
    let limit: number | null = null;
    if (!skipBudget && budget.trim()) {
      const r = parseAmount(budget, currency);
      if (!r.ok) return setError(r.error);
      limit = r.value;
    }
    setSaving(true);
    const ok = await updateProfile({ currency, defaultMonthlyBudget: limit, onboarded: true });
    if (ok && limit != null) await upsertBudget({ month: currentMonth(), categoryId: null, limit });
    setSaving(false);
    if (ok) router.replace('/dashboard');
  };

  return (
    <AuthFrame title={step === 0 ? 'Choose your currency' : 'Set a monthly budget'} subtitle={step === 0 ? 'Amounts across the app will use this currency. You can change it later in Settings.' : 'Optional — a single overall limit for each month. You can add category limits later.'} showBackendNotice={false}>
      <Text variant="overline" tone="subtle">{`Step ${step + 1} of 2`}</Text>
      {step === 0 ? (
        <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
          {Object.values(CURRENCIES).map((c) => {
            const selected = c.code === currency;
            return (
              <Pressable
                key={c.code}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`${c.name}, ${c.code}`}
                onPress={() => setCurrency(c.code)}
                style={(s) => {
                  const st = s as InteractionState;
                  return [styles.option, { borderRadius: radius.md, borderColor: selected ? colors.primary : colors.border, backgroundColor: selected ? colors.primarySoft : st.hovered ? colors.surfaceMuted : colors.surface }, focusRing(st.focused, colors.focus)];
                }}
              >
                <View style={[styles.symbol, { backgroundColor: colors.surfaceMuted, borderRadius: radius.sm }]}>
                  <Text variant="bodyStrong">{c.symbol.trim()}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{c.name}</Text>
                  <Text variant="caption" tone="muted">
                    {c.code}
                  </Text>
                </View>
                {selected && <Feather name="check-circle" size={20} color={colors.primary} />}
              </Pressable>
            );
          })}
          <Button label="Continue" size="lg" iconRight="arrow-right" onPress={() => setStep(1)} style={{ marginTop: 8 }} />
        </View>
      ) : (
        <View style={{ gap: 16 }}>
          <AmountInput label="Monthly budget" value={budget} onChangeText={(t) => { setBudget(t); setError(undefined); }} currency={currency} error={error} autoFocus />
          <Button label="Finish setup" size="lg" loading={saving} onPress={() => finish(false)} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Back" variant="secondary" icon="arrow-left" onPress={() => setStep(0)} style={{ flex: 1 }} />
            <Button label="Skip for now" variant="ghost" onPress={() => finish(true)} style={{ flex: 1 }} disabled={saving} />
          </View>
        </View>
      )}
    </AuthFrame>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 1, minHeight: 60 },
  symbol: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
});
