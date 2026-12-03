import { Feather } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/layout/Brand';
import { useLayout } from '@/components/layout/useLayout';
import { InlineNotice } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { useAuth } from '@/store/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';
import { palette } from '@/theme/tokens';

const POINTS: { icon: 'pie-chart' | 'target' | 'message-circle' | 'lock'; title: string; text: string }[] = [
  { icon: 'pie-chart', title: 'Budgets that warn you early', text: 'Category limits with clear near-limit and over-budget alerts.' },
  { icon: 'target', title: 'Savings goals with a plan', text: 'See exactly how much to set aside each month to stay on track.' },
  { icon: 'message-circle', title: 'Answers from your own data', text: 'Ask where your money went — every answer shows the figures it used.' },
  { icon: 'lock', title: 'Private by design', text: 'Your data is isolated per account. No bank logins required.' },
];

/** Shared frame for auth screens: brand panel beside the form on desktop, form only on mobile. */
export function AuthFrame({ title, subtitle, children, showBackendNotice = true }: { title: string; subtitle?: string; children: ReactNode; showBackendNotice?: boolean }) {
  const { colors, radius } = useTheme();
  const { isMobile, isDesktop } = useLayout();
  const insets = useSafeAreaInsets();
  const { backendConfigured } = useAuth();

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {isDesktop && (
        <View style={[styles.hero, { backgroundColor: palette.navy800 }]}>
          <View style={styles.brandRow}>
            <BrandMark size={40} />
            <Text variant="title" style={{ color: '#FFFFFF' }}>
              SpendWise <Text variant="title" style={{ color: '#4FD1A5' }}>AI</Text>
            </Text>
          </View>
          <View style={{ gap: 12, maxWidth: 440 }}>
            <Text variant="display" style={{ color: '#FFFFFF' }}>
              Know where your money goes — and where it should.
            </Text>
            <Text variant="body" style={{ color: '#B9C7DA', fontSize: 16, lineHeight: 24 }}>
              Track spending, stay inside your budgets, and reach savings goals with guidance grounded in your own numbers.
            </Text>
          </View>
          <View style={{ gap: 18, maxWidth: 440 }}>
            {POINTS.map((p) => (
              <View key={p.title} style={styles.point}>
                <View style={[styles.pointIcon, { borderRadius: radius.md }]}>
                  <Feather name={p.icon} size={18} color="#4FD1A5" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong" style={{ color: '#FFFFFF' }}>
                    {p.title}
                  </Text>
                  <Text variant="caption" style={{ color: '#9FB0C6' }}>
                    {p.text}
                  </Text>
                </View>
              </View>
            ))}
          </View>
          <Text variant="caption" style={{ color: '#7F93AD' }}>
            SpendWise AI does not connect to bank accounts or move money.
          </Text>
        </View>
      )}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[styles.formWrap, { paddingTop: insets.top + (isMobile ? 24 : 48), paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
          <View style={styles.form}>
            {!isDesktop && (
              <View style={[styles.brandRow, { marginBottom: 8 }]}>
                <BrandMark size={36} />
                <Text variant="heading" style={{ fontWeight: '700' }}>
                  SpendWise <Text variant="heading" tone="primary" style={{ fontWeight: '700' }}>AI</Text>
                </Text>
              </View>
            )}
            <View style={{ gap: 6 }}>
              <Text variant={isMobile ? 'title' : 'display'} accessibilityRole="header" style={isMobile ? { fontSize: 26, lineHeight: 32 } : undefined}>
                {title}
              </Text>
              {subtitle && (
                <Text variant="body" tone="muted">
                  {subtitle}
                </Text>
              )}
            </View>
            {showBackendNotice && !backendConfigured && (
              <InlineNotice tone="warning" title="Backend not configured">
                Email accounts need Supabase keys in .env. Until then you can explore the full app in demo mode — data stays on this device.
              </InlineNotice>
            )}
            {children}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  hero: { width: '44%', maxWidth: 620, padding: 56, justifyContent: 'space-between', gap: 32 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  point: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  pointIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(79, 209, 165, 0.12)' },
  formWrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  form: { width: '100%', maxWidth: 420, gap: 20 },
});
