import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useLayout } from '@/components/layout/useLayout';
import { useTheme } from '@/theme/ThemeProvider';

/** Scrollable page body with responsive gutters and a readable max width. */
export function Screen({ children, maxWidth = 1280, onRefresh, refreshing, contentStyle, scroll = true }: { children: ReactNode; maxWidth?: number; onRefresh?: () => void; refreshing?: boolean; contentStyle?: StyleProp<ViewStyle>; scroll?: boolean }) {
  const { gutter, isMobile } = useLayout();
  const { colors } = useTheme();
  const inner = <View style={[styles.inner, { maxWidth, paddingHorizontal: gutter, paddingTop: isMobile ? 16 : 28, paddingBottom: isMobile ? 110 : 48, gap: isMobile ? 16 : 24 }, contentStyle]}>{children}</View>;
  if (!scroll) return <View style={[styles.flex, { backgroundColor: colors.background }]}>{inner}</View>;
  return (
    <ScrollView
      style={[styles.flex, { backgroundColor: colors.background }]}
      contentContainerStyle={{ flexGrow: 1 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} /> : undefined}
    >
      {inner}
    </ScrollView>
  );
}

/** Responsive row: stacks on mobile, splits into weighted columns on wider screens. */
export function Row({ children, gap = 24, stackBelow = 'tablet', style }: { children: ReactNode; gap?: number; stackBelow?: 'tablet' | 'desktop'; style?: StyleProp<ViewStyle> }) {
  const { isMobile, isTablet } = useLayout();
  const stack = isMobile || (stackBelow === 'desktop' && isTablet);
  return <View style={[{ flexDirection: stack ? 'column' : 'row', gap: isMobile ? 16 : gap, alignItems: stack ? 'stretch' : 'flex-start' }, style]}>{children}</View>;
}

export function Col({ children, flex = 1, style }: { children: ReactNode; flex?: number; style?: StyleProp<ViewStyle> }) {
  const { isMobile } = useLayout();
  return <View style={[isMobile ? { alignSelf: 'stretch' } : { flex, minWidth: 0, gap: 24 }, isMobile && { gap: 16 }, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  inner: { width: '100%', alignSelf: 'center', flexGrow: 1 },
});
