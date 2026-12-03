import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppStoreProvider, useAppStore } from '@/store/AppStore';
import { AuthProvider } from '@/store/AuthProvider';
import { ToastProvider } from '@/store/ToastProvider';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

/** Keeps the theme in step with the signed-in user's saved preference. */
function ThemeSync() {
  const { profile } = useAppStore();
  const { setPreference, scheme, colors } = useTheme();
  useEffect(() => {
    if (profile?.theme) setPreference(profile.theme);
  }, [profile?.theme, setPreference]);
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.style.colorScheme = scheme;
      document.body.style.backgroundColor = colors.background;
    }
  }, [scheme, colors.background]);
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

function Navigator() {
  const { colors } = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined' && !document.getElementById('inter-font')) {
      const link = document.createElement('link');
      link.id = 'inter-font';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';
      document.head.appendChild(link);
      document.title = 'SpendWise AI';
    }
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <AppStoreProvider>
              <ThemeSync />
              <Navigator />
            </AppStoreProvider>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
