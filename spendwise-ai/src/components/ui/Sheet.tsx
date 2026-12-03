import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLayout } from '@/components/layout/useLayout';
import { Button, IconButton } from '@/components/ui/Button';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';

interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** Max width of the centered dialog on larger screens. */
  width?: number;
}

/**
 * Bottom sheet on phones, centered dialog on tablet/desktop. Closes on
 * backdrop press, Escape (web) and the Android back button.
 */
export function Sheet({ visible, onClose, title, subtitle, children, footer, width = 520 }: SheetProps) {
  const { colors, radius, shadow } = useTheme();
  const { isMobile, height } = useLayout();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType={isMobile ? 'slide' : 'fade'} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.root, isMobile ? styles.bottom : styles.center]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} />
        <View
          accessibilityViewIsModal
          aria-modal
          role="dialog"
          aria-label={title}
          style={[
            styles.panel,
            shadow.raised,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              maxHeight: height * (isMobile ? 0.92 : 0.86),
              width: isMobile ? '100%' : width,
              maxWidth: '100%',
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              borderBottomLeftRadius: isMobile ? 0 : radius.xl,
              borderBottomRightRadius: isMobile ? 0 : radius.xl,
              paddingBottom: isMobile ? Math.max(insets.bottom, 12) : 0,
            },
          ]}
        >
          {isMobile && <View style={[styles.grabber, { backgroundColor: colors.borderStrong }]} />}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text variant="title" accessibilityRole="header" style={{ fontSize: 19 }}>
                {title}
              </Text>
              {subtitle && (
                <Text variant="caption" tone="muted" style={{ marginTop: 2 }}>
                  {subtitle}
                </Text>
              )}
            </View>
            <IconButton icon="x" label="Close" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {children}
          </ScrollView>
          {footer && <View style={[styles.footer, { borderTopColor: colors.border }]}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

interface ConfirmProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

export function ConfirmDialog({ visible, title, message, confirmLabel, destructive, loading, onConfirm, onCancel, children }: ConfirmProps) {
  return (
    <Sheet
      visible={visible}
      onClose={onCancel}
      title={title}
      width={440}
      footer={
        <View style={styles.actions}>
          <Button label="Cancel" variant="secondary" onPress={onCancel} style={{ flex: 1 }} />
          <Button label={confirmLabel} variant={destructive ? 'danger' : 'primary'} icon={destructive ? 'trash-2' : undefined} loading={loading} onPress={onConfirm} style={{ flex: 1 }} />
        </View>
      }
    >
      <Text variant="body" tone="muted">
        {message}
      </Text>
      {children}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bottom: { justifyContent: 'flex-end' },
  center: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  panel: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  grabber: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 4, gap: 8 },
  body: { paddingHorizontal: 20, paddingVertical: 12, gap: 16 },
  footer: { paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: StyleSheet.hairlineWidth },
  actions: { flexDirection: 'row', gap: 12 },
});
