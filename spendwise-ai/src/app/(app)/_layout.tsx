import { Redirect, Stack, usePathname } from 'expo-router';

import { AppShell } from '@/components/layout/AppShell';
import { SplashScreen } from '@/features/common/SplashScreen';
import { useAppStore } from '@/store/AppStore';
import { useAuth } from '@/store/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';

export default function AppLayout() {
  const { state } = useAuth();
  const { profile, status } = useAppStore();
  const { colors } = useTheme();
  const pathname = usePathname();

  if (state.status === 'loading') return <SplashScreen />;
  if (state.status === 'signedOut') return <Redirect href="/welcome" />;
  if (status === 'ready' && profile && !profile.onboarded && pathname !== '/onboarding') return <Redirect href="/onboarding" />;

  return (
    <AppShell>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background }, animation: 'fade' }}>
        <Stack.Screen name="transaction/new" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="transaction/[id]" options={{ animation: 'slide_from_bottom' }} />
      </Stack>
    </AppShell>
  );
}
