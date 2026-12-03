import { Link } from 'expo-router';
import { View } from 'react-native';

import { EmptyState } from '@/components/ui/Feedback';
import { Text } from '@/components/ui/Text';
import { useTheme } from '@/theme/ThemeProvider';

export default function NotFound() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, padding: 24 }}>
      <EmptyState icon="compass" title="Page not found" message="That page doesn’t exist or has moved." />
      <Link href="/">
        <Text tone="primary" variant="bodyStrong">
          Go to dashboard
        </Text>
      </Link>
    </View>
  );
}
