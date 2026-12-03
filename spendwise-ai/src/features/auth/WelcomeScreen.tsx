import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Divider } from '@/components/ui/Card';
import { Text } from '@/components/ui/Text';
import { AuthFrame } from '@/features/auth/AuthFrame';
import { useAuth } from '@/store/AuthProvider';

export function WelcomeScreen() {
  const router = useRouter();
  const { startDemo } = useAuth();
  const [busy, setBusy] = useState<'seed' | 'empty' | null>(null);

  const demo = async (seed: boolean) => {
    setBusy(seed ? 'seed' : 'empty');
    await startDemo({ seed, displayName: seed ? 'Aarav' : 'there' });
  };

  return (
    <AuthFrame title="Welcome to SpendWise AI" subtitle="A calm, clear view of your money — budgets, goals and insights in one place." showBackendNotice={false}>
      <View style={{ gap: 12 }}>
        <Button label="Create an account" size="lg" onPress={() => router.push('/sign-up')} />
        <Button label="Sign in" size="lg" variant="secondary" onPress={() => router.push('/sign-in')} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Divider style={{ flex: 1 }} />
        <Text variant="caption" tone="subtle">
          or try it first
        </Text>
        <Divider style={{ flex: 1 }} />
      </View>
      <View style={{ gap: 10 }}>
        <Button label="Explore with sample data" icon="play-circle" variant="ghost" loading={busy === 'seed'} disabled={busy !== null} onPress={() => demo(true)} accessibilityHint="Opens a demo with six months of example transactions" />
        <Button label="Start an empty demo" icon="file" variant="ghost" loading={busy === 'empty'} disabled={busy !== null} onPress={() => demo(false)} accessibilityHint="Opens a demo with no data, starting from onboarding" />
        <Text variant="caption" tone="subtle" align="center">
          Demo data is stored only on this device and is never uploaded.
        </Text>
      </View>
    </AuthFrame>
  );
}
