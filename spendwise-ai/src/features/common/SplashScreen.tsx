import { ActivityIndicator, View } from 'react-native';

import { BrandMark } from '@/components/layout/Brand';
import { useTheme } from '@/theme/ThemeProvider';

export function SplashScreen() {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel="Loading SpendWise AI" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, backgroundColor: colors.background }}>
      <BrandMark size={56} />
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}
