import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, Switch, View, type StyleProp, type ViewStyle } from 'react-native';

import { focusRing, type FeatherName, type InteractionState } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';

interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: FeatherName;
  /** Tint for the selected state (e.g. income green / expense red). */
  tint?: string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  size = 'md',
  style,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel: string;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
}) {
  const { colors, radius } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={[styles.segment, { backgroundColor: colors.surfaceMuted, borderRadius: radius.md, borderColor: colors.border }, style]}>
      {options.map((o) => {
        const selected = o.value === value;
        const fg = selected ? (o.tint ?? colors.text) : colors.textMuted;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={o.label}
            onPress={() => onChange(o.value)}
            style={(s) => {
              const st = s as InteractionState;
              return [
                styles.segmentItem,
                { height: size === 'sm' ? 32 : 40, borderRadius: radius.sm + 2 },
                selected && { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: StyleSheet.hairlineWidth },
                !selected && st.hovered && { backgroundColor: colors.border },
                focusRing(st.focused, colors.focus),
              ];
            }}
          >
            {o.icon && <Feather name={o.icon} size={size === 'sm' ? 14 : 16} color={fg} />}
            <Text variant="label" style={{ color: fg, fontWeight: selected ? '600' : '500' }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress, icon, count }: { label: string; selected?: boolean; onPress?: () => void; icon?: FeatherName; count?: number }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={count != null ? `${label}, ${count}` : label}
      onPress={onPress}
      style={(s) => {
        const st = s as InteractionState;
        return [
          styles.chip,
          {
            borderRadius: radius.pill,
            borderColor: selected ? colors.primary : colors.border,
            backgroundColor: selected ? colors.primarySoft : st.hovered ? colors.surfaceMuted : colors.surface,
          },
          focusRing(st.focused, colors.focus),
        ];
      }}
    >
      {selected ? <Feather name="check" size={14} color={colors.primary} /> : icon ? <Feather name={icon} size={14} color={colors.textMuted} /> : null}
      <Text variant="label" style={{ color: selected ? colors.primary : colors.text }}>
        {label}
      </Text>
      {count != null && (
        <Text variant="caption" tone="subtle">
          {count}
        </Text>
      )}
    </Pressable>
  );
}

export function Checkbox({ label, checked, onChange, description }: { label: string; checked: boolean; onChange: (v: boolean) => void; description?: string }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={() => onChange(!checked)}
      style={(s) => [{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 8, minHeight: 44 }, focusRing((s as InteractionState).focused, colors.focus)]}
    >
      <View style={{ width: 22, height: 22, borderRadius: radius.sm - 2, borderWidth: 2, borderColor: checked ? colors.primary : colors.borderStrong, backgroundColor: checked ? colors.primary : colors.surface, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        {checked && <Feather name="check" size={14} color={colors.onPrimary} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{label}</Text>
        {description && (
          <Text variant="caption" tone="muted">
            {description}
          </Text>
        )}
      </View>
    </Pressable>
  );
}

export function ToggleRow({ label, description, value, onChange, icon }: { label: string; description?: string; value: boolean; onChange: (v: boolean) => void; icon?: FeatherName }) {
  const { colors } = useTheme();
  return (
    <View style={styles.toggleRow}>
      {icon && <Feather name={icon} size={18} color={colors.textMuted} />}
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{label}</Text>
        {description && (
          <Text variant="caption" tone="muted">
            {description}
          </Text>
        )}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.primary, false: colors.borderStrong }}
        thumbColor="#FFFFFF"
        {...({ activeThumbColor: '#FFFFFF' } as object)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  segment: { flexDirection: 'row', padding: 3, gap: 3, borderWidth: StyleSheet.hairlineWidth },
  segmentItem: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderWidth: 1 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, minHeight: 56 },
});
