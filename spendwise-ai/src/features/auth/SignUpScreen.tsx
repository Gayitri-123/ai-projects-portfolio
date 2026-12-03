import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { InlineNotice } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/TextField';
import { Text } from '@/components/ui/Text';
import { AuthFrame } from '@/features/auth/AuthFrame';
import { validateSignUp } from '@/lib/validation';
import { useAuth } from '@/store/AuthProvider';

type Field = 'name' | 'email' | 'password' | 'confirm';

export function SignUpScreen() {
  const router = useRouter();
  const { signUp, startDemo, backendConfigured } = useAuth();
  const [v, setV] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [result, setResult] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const set = (k: Field) => (t: string) => setV((s) => ({ ...s, [k]: t }));

  const submit = async () => {
    setResult(null);
    const r = validateSignUp(v);
    if (!r.ok) return setErrors(r.errors);
    setErrors({});
    setLoading(true);
    const out = await signUp(r.data.name, r.data.email, r.data.password);
    setLoading(false);
    if (!out.ok) setResult({ tone: 'error', text: out.error });
    else if (out.message) setResult({ tone: 'success', text: out.message });
  };

  return (
    <AuthFrame title="Create your account" subtitle="Free to use. No bank connection needed.">
      {result && <InlineNotice tone={result.tone}>{result.text}</InlineNotice>}
      <View style={{ gap: 16 }}>
        <TextField label="Your name" value={v.name} onChangeText={set('name')} error={errors.name} autoComplete="name" textContentType="name" placeholder="e.g. Priya" />
        <TextField label="Email" value={v.email} onChangeText={set('email')} error={errors.email} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress" placeholder="you@example.com" />
        <TextField label="Password" value={v.password} onChangeText={set('password')} error={errors.password} helper="At least 8 characters, with a letter and a number." secureToggle autoComplete="new-password" textContentType="newPassword" />
        <TextField label="Confirm password" value={v.confirm} onChangeText={set('confirm')} error={errors.confirm} secureToggle autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={submit} />
        <Button label="Create account" size="lg" loading={loading} onPress={submit} />
        {!backendConfigured && <Button label="Continue with the demo instead" variant="ghost" onPress={() => startDemo({ seed: false, displayName: v.name.trim() || 'there' })} />}
      </View>
      <Text variant="caption" tone="subtle" align="center">
        By creating an account you agree to keep your login details private. SpendWise AI never asks for bank credentials.
      </Text>
      <Text variant="body" tone="muted" align="center">
        Already have an account?{' '}
        <Text variant="bodyStrong" tone="primary" accessibilityRole="link" onPress={() => router.replace('/sign-in')}>
          Sign in
        </Text>
      </Text>
    </AuthFrame>
  );
}
