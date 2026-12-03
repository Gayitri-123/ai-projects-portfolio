import { Feather } from '@expo/vector-icons';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';

export type ToastKind = 'success' | 'error' | 'info';
interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
  action?: { label: string; onPress: () => void };
}

interface ToastContextValue {
  show(message: string, kind?: ToastKind, action?: Toast['action']): void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const show = useCallback<ToastContextValue['show']>(
    (message, kind = 'success', action) => {
      const id = ++seq.current;
      setToasts((t) => [...t.slice(-2), { id, kind, message, action }]);
      AccessibilityInfo.announceForAccessibility?.(message);
      setTimeout(() => dismiss(id), action ? 6000 : 3500);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ show }), [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function ToastViewport({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.viewport, { top: insets.top + 12 }]}>
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={() => onDismiss(t.id)} />
      ))}
    </View>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const { colors, radius, shadow } = useTheme();
  const opacity = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }).start();
  }, [opacity]);
  const icon = toast.kind === 'success' ? 'check-circle' : toast.kind === 'error' ? 'alert-circle' : 'info';
  const tint = toast.kind === 'success' ? colors.income : toast.kind === 'error' ? colors.expense : colors.focus;
  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.toast, shadow.raised, { opacity, backgroundColor: colors.surfaceRaised, borderColor: colors.border, borderRadius: radius.md }]}
    >
      <Feather name={icon} size={18} color={tint} />
      <Text style={[styles.text, { color: colors.text }]}>{toast.message}</Text>
      {toast.action && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            toast.action?.onPress();
            onDismiss();
          }}
          hitSlop={8}
        >
          <Text style={{ color: colors.primary, fontWeight: '600' }}>{toast.action.label}</Text>
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss notification" onPress={onDismiss} hitSlop={10}>
        <Feather name="x" size={16} color={colors.textSubtle} />
      </Pressable>
    </Animated.View>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

const styles = StyleSheet.create({
  viewport: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 8, zIndex: 1000, paddingHorizontal: 16 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth, maxWidth: 480, width: '100%' },
  text: { flex: 1, fontSize: 14, lineHeight: 20 },
});
