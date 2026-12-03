import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Chip } from '@/components/ui/Controls';
import { Sheet } from '@/components/ui/Sheet';
import { Text } from '@/components/ui/Text';
import { DEFAULT_WARN_AT } from '@/lib/finance';
import { warnThresholdSchema } from '@/lib/validation';
import { useAppStore } from '@/store/AppStore';
import { useToast } from '@/store/ToastProvider';

const OPTIONS = [50, 60, 70, 75, 80, 85, 90, 95];

/** Lets the user choose when budgets show a "near limit" warning. Over 100 % is always "over budget". */
export function WarnThresholdControl({ compact }: { compact?: boolean }) {
  const { profile, updateProfile } = useAppStore();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const current = profile?.budgetWarnThreshold ?? DEFAULT_WARN_AT;

  const choose = async (v: number) => {
    const r = warnThresholdSchema.safeParse(v);
    if (!r.success) return toast.show(r.error.issues[0].message, 'error');
    if (await updateProfile({ budgetWarnThreshold: r.data })) toast.show(`Budgets now warn at ${r.data}%`, 'success');
    setOpen(false);
  };

  return (
    <>
      {compact ? (
        <Chip label={`Warn at ${current}%`} icon="sliders" onPress={() => setOpen(true)} />
      ) : (
        <View style={{ gap: 6 }}>
          <Text variant="label" tone="muted">
            Budget warning threshold
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text variant="bodyStrong">{`${current}% of a budget`}</Text>
            <Button label="Change" size="sm" variant="secondary" onPress={() => setOpen(true)} />
          </View>
          <Text variant="caption" tone="subtle">
            Budgets show “Near limit” from this point and “Over budget” once spending passes 100%.
          </Text>
        </View>
      )}
      <Sheet visible={open} onClose={() => setOpen(false)} title="Warn me when a budget reaches…" width={420}>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {OPTIONS.map((v) => (
            <Chip key={v} label={`${v}%`} selected={v === current} onPress={() => choose(v)} />
          ))}
        </View>
        <Text variant="caption" tone="muted">
          Applies to the overall budget and every category budget, in all months.
        </Text>
      </Sheet>
    </>
  );
}
