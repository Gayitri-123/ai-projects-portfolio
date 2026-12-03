import { Feather } from '@expo/vector-icons';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { Button, type FeatherName } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import type { BudgetStatus } from '@/lib/finance';
import { formatPercent } from '@/lib/money';
import { useTheme } from '@/theme/ThemeProvider';

export function statusColors(status: BudgetStatus, colors: ReturnType<typeof useTheme>['colors']) {
  if (status === 'over') return { fg: colors.expense, bg: colors.expenseSoft };
  if (status === 'warning') return { fg: colors.warning, bg: colors.warningSoft };
  return { fg: colors.primary, bg: colors.primarySoft };
}

const STATUS_META: Record<BudgetStatus, { label: string; icon: FeatherName }> = {
  ok: { label: 'On track', icon: 'check-circle' },
  warning: { label: 'Near limit', icon: 'alert-triangle' },
  over: { label: 'Over budget', icon: 'alert-octagon' },
};

/** Status communicated with icon + text + colour, never colour alone. */
export function StatusPill({ status, label }: { status: BudgetStatus; label?: string }) {
  const { colors, radius } = useTheme();
  const c = statusColors(status, colors);
  const meta = STATUS_META[status];
  return (
    <View style={[styles.pill, { backgroundColor: c.bg, borderRadius: radius.pill }]}>
      <Feather name={meta.icon} size={12} color={c.fg} />
      <Text variant="caption" style={{ color: c.fg, fontWeight: '600' }}>
        {label ?? meta.label}
      </Text>
    </View>
  );
}

export function Pill({ label, icon, tone = 'neutral' }: { label: string; icon?: FeatherName; tone?: 'neutral' | 'primary' | 'income' | 'expense' | 'warning' }) {
  const { colors, radius } = useTheme();
  const map = {
    neutral: { fg: colors.textMuted, bg: colors.surfaceMuted },
    primary: { fg: colors.primary, bg: colors.primarySoft },
    income: { fg: colors.income, bg: colors.incomeSoft },
    expense: { fg: colors.expense, bg: colors.expenseSoft },
    warning: { fg: colors.warning, bg: colors.warningSoft },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: map.bg, borderRadius: radius.pill }]}>
      {icon && <Feather name={icon} size={12} color={map.fg} />}
      <Text variant="caption" style={{ color: map.fg, fontWeight: '600' }}>
        {label}
      </Text>
    </View>
  );
}

export function ProgressBar({ value, status = 'ok', height = 8, accessibilityLabel, color }: { value: number; status?: BudgetStatus; height?: number; accessibilityLabel: string; color?: string }) {
  const { colors, radius } = useTheme();
  const c = statusColors(status, colors);
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct), text: formatPercent(value) }}
      style={{ height, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }}
    >
      <View style={{ width: `${pct}%` as DimensionValue, height: '100%', backgroundColor: color ?? c.fg, borderRadius: radius.pill }} />
    </View>
  );
}

export function ProgressRing({ value, size = 72, stroke = 7, color, children, accessibilityLabel }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode; accessibilityLabel: string }) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.surfaceMuted} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color ?? colors.primary}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={circ * (1 - pct / 100)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

export function Skeleton({ width = '100%', height = 14, radius: r, style }: { width?: DimensionValue; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  const { colors, radius } = useTheme();
  const pulse = useState(() => new Animated.Value(0.55))[0];
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[{ width, height, borderRadius: r ?? radius.sm, backgroundColor: colors.skeleton, opacity: pulse }, style]} />;
}

export function EmptyState({
  icon,
  title,
  message,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  compact,
}: {
  icon: FeatherName;
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  compact?: boolean;
}) {
  const { colors, radius } = useTheme();
  return (
    <View style={[styles.empty, { paddingVertical: compact ? 20 : 40 }]}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.primarySoft, borderRadius: radius.lg }]}>
        <Feather name={icon} size={24} color={colors.primary} />
      </View>
      <Text variant="heading" align="center">
        {title}
      </Text>
      <Text variant="body" tone="muted" align="center" style={{ maxWidth: 360 }}>
        {message}
      </Text>
      {(actionLabel || secondaryLabel) && (
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          {actionLabel && <Button label={actionLabel} icon="plus" onPress={onAction} />}
          {secondaryLabel && <Button label={secondaryLabel} variant="secondary" onPress={onSecondary} />}
        </View>
      )}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { colors, radius } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.expenseSoft, borderRadius: radius.lg }]}>
        <Feather name="wifi-off" size={24} color={colors.expense} />
      </View>
      <Text variant="heading" align="center">
        We couldn’t load your data
      </Text>
      <Text variant="body" tone="muted" align="center" style={{ maxWidth: 380 }}>
        {message}
      </Text>
      {onRetry && <Button label="Try again" icon="refresh-cw" variant="secondary" onPress={onRetry} />}
    </View>
  );
}

export function InlineNotice({ tone = 'info', icon, title, children, style }: { tone?: 'info' | 'warning' | 'error' | 'success'; icon?: FeatherName; title?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors, radius } = useTheme();
  const map = {
    info: { fg: colors.focus, bg: colors.surfaceMuted, icon: 'info' as FeatherName },
    warning: { fg: colors.warning, bg: colors.warningSoft, icon: 'alert-triangle' as FeatherName },
    error: { fg: colors.expense, bg: colors.expenseSoft, icon: 'alert-circle' as FeatherName },
    success: { fg: colors.income, bg: colors.incomeSoft, icon: 'check-circle' as FeatherName },
  }[tone];
  return (
    <View accessibilityRole={tone === 'error' ? 'alert' : undefined} style={[styles.notice, { backgroundColor: map.bg, borderRadius: radius.md, borderColor: colors.border }, style]}>
      <Feather name={icon ?? map.icon} size={16} color={map.fg} style={{ marginTop: 2 }} />
      <View style={{ flex: 1, gap: 2 }}>
        {title && <Text variant="bodyStrong">{title}</Text>}
        {typeof children === 'string' ? (
          <Text variant="caption" tone="muted">
            {children}
          </Text>
        ) : (
          children
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  empty: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 40, paddingHorizontal: 16 },
  emptyIcon: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  notice: { flexDirection: 'row', gap: 10, padding: 12, borderWidth: StyleSheet.hairlineWidth },
});
