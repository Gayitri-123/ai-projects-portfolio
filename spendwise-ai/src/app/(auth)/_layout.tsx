import { Redirect, Stack, usePathname } from 'expo-router';

import { SplashScreen } from '@/features/common/SplashScreen';
import { useAuth } from '@/store/AuthProvider';
import { useTheme } from '@/theme/ThemeProvider';

export default function AuthLayout() {
  const { state } = useAuth();
  const { colors } = useTheme();
  const pathname = usePathname();
  if (state.status === 'loading') return <SplashScreen />;
  // A password-recovery link signs the user in, so the reset screen must stay reachable.
  if (state.status === 'signedIn' && pathname !== '/reset-password') return <Redirect href="/dashboard" />;
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
