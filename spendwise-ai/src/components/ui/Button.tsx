import { Feather } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type PressableStateCallbackType, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';
import { HIT_TARGET } from '@/theme/tokens';

export type FeatherName = ComponentProps<typeof Feather>['name'];

/** react-native-web adds `hovered` / `focused` to Pressable state. */
export type InteractionState = PressableStateCallbackType & { hovered?: boolean; focused?: boolean };

/**
 * Web only: show focus rings for keyboard navigation, not mouse clicks
 * (the equivalent of CSS :focus-visible, which RN-web doesn't expose).
 */
let keyboardModality = false;
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' || e.key.startsWith('Arrow')) keyboardModality = true;
  }, true);
  document.addEventListener('pointerdown', () => {
    keyboardModality = false;
  }, true);
}

export function focusRing(focused: boolean | undefined, color: string): ViewStyle | null {
  if (!focused || Platform.OS !== 'web' || !keyboardModality) return null;
  return { outlineColor: color, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 } as ViewStyle;
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerGhost';

interface ButtonProps {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  icon?: FeatherName;
  iconRight?: FeatherName;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({ label, onPress, variant = 'primary', size = 'md', icon, iconRight, loading, disabled, fullWidth, accessibilityHint, style }: ButtonProps) {
  const { colors, radius } = useTheme();
  const inactive = disabled || loading;
  const palette: Record<Variant, { bg: string; bgHover: string; bgPressed: string; fg: string; border: string }> = {
    primary: { bg: colors.primary, bgHover: colors.primaryPressed, bgPressed: colors.primaryPressed, fg: colors.onPrimary, border: 'transparent' },
    secondary: { bg: colors.surface, bgHover: colors.surfaceMuted, bgPressed: colors.border, fg: colors.text, border: colors.borderStrong },
    ghost: { bg: 'transparent', bgHover: colors.surfaceMuted, bgPressed: colors.border, fg: colors.primary, border: 'transparent' },
    danger: { bg: colors.expense, bgHover: colors.expense, bgPressed: colors.expense, fg: '#FFFFFF', border: 'transparent' },
    dangerGhost: { bg: 'transparent', bgHover: colors.expenseSoft, bgPressed: colors.expenseSoft, fg: colors.expense, border: 'transparent' },
  };
  const p = palette[variant];
  const height = size === 'sm' ? 36 : size === 'lg' ? 52 : HIT_TARGET;
  const fontSize = size === 'sm' ? 13 : size === 'lg' ? 16 : 15;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={(s) => {
        const st = s as InteractionState;
        return [
          styles.base,
          {
            height,
            paddingHorizontal: size === 'sm' ? 12 : 18,
            borderRadius: radius.md,
            backgroundColor: st.pressed ? p.bgPressed : st.hovered ? p.bgHover : p.bg,
            borderColor: p.border,
            opacity: inactive ? 0.5 : st.pressed && variant === 'danger' ? 0.85 : 1,
          },
          fullWidth && { alignSelf: 'stretch' },
          focusRing(st.focused, colors.focus),
          Platform.OS === 'web' && ({ cursor: inactive ? 'not-allowed' : 'pointer', transitionDuration: '120ms' } as ViewStyle),
          style,
        ];
      }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={p.fg} />
      ) : (
        <View style={styles.row}>
          {icon && <Feather name={icon} size={fontSize + 2} color={p.fg} />}
          <Text style={{ color: p.fg, fontSize, fontWeight: '600' }} numberOfLines={1}>
            {label}
          </Text>
          {iconRight && <Feather name={iconRight} size={fontSize + 2} color={p.fg} />}
        </View>
      )}
    </Pressable>
  );
}

interface IconButtonProps {
  icon: FeatherName;
  label: string;
  onPress?: () => void;
  variant?: 'plain' | 'outline' | 'filled';
  size?: number;
  color?: string;
  disabled?: boolean;
  badge?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({ icon, label, onPress, variant = 'plain', size = 20, color, disabled, badge, style }: IconButtonProps) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={(s) => {
        const st = s as InteractionState;
        return [
          styles.icon,
          {
            borderRadius: radius.md,
            backgroundColor: variant === 'filled' ? colors.primary : st.pressed ? colors.border : st.hovered ? colors.surfaceMuted : 'transparent',
            borderWidth: variant === 'outline' ? 1 : 0,
            borderColor: colors.border,
            opacity: disabled ? 0.4 : 1,
          },
          focusRing(st.focused, colors.focus),
          style,
        ];
      }}
    >
      <Feather name={icon} size={size} color={color ?? (variant === 'filled' ? colors.onPrimary : colors.textMuted)} />
      {badge && <View style={[styles.badge, { backgroundColor: colors.expense, borderColor: colors.surface }]} />}
    </Pressable>
  );
}

/** Low-level pressable with consistent hover / press / focus treatment. */
export function PressableCard({ onPress, children, style, accessibilityLabel, accessibilityHint }: { onPress?: () => void; children: ReactNode; style?: StyleProp<ViewStyle>; accessibilityLabel?: string; accessibilityHint?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={(s) => {
        const st = s as InteractionState;
        return [{ backgroundColor: st.pressed ? colors.surfaceMuted : st.hovered ? colors.surfaceMuted : 'transparent' }, focusRing(st.focused, colors.focus), style];
      }}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: HIT_TARGET, height: HIT_TARGET, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 10, right: 11, width: 9, height: 9, borderRadius: 5, borderWidth: 2 },
});
