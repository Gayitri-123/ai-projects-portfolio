import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';

interface CardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  padding?: number;
  /** Optional header row. */
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  accessibilityLabel?: string;
}

export function Card({ children, style, padding, title, subtitle, action, accessibilityLabel }: CardProps) {
  const { colors, radius, shadow, spacing, scheme } = useTheme();
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.card,
        scheme === 'light' && shadow.card,
        { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.lg, padding: padding ?? spacing.xl },
        style,
      ]}
    >
      {(title || action) && (
        <View style={[styles.header, { marginBottom: spacing.lg }]}>
          <View style={{ flex: 1 }}>
            {title && (
              <Text variant="heading" accessibilityRole="header">
                {title}
              </Text>
            )}
            {subtitle && (
              <Text variant="caption" tone="muted" style={{ marginTop: 2 }}>
                {subtitle}
              </Text>
            )}
          </View>
          {action}
        </View>
      )}
      {children}
    </View>
  );
}

export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }, style]} />;
}

const styles = StyleSheet.create({
  card: { borderWidth: StyleSheet.hairlineWidth },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
});
