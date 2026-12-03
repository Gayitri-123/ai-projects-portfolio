import { Link, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { Button } from '@/components/ui/Button';
import { InlineNotice } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/TextField';
import { Text } from '@/components/ui/Text';
import { AuthFrame } from '@/features/auth/AuthFrame';
import { validateSignIn } from '@/lib/validation';
import { useAuth } from '@/store/AuthProvider';

export function SignInScreen() {
  const router = useRouter();
  const { signIn, startDemo, backendConfigured } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  const submit = async () => {
    setFormError(null);
    const v = validateSignIn({ email, password });
    if (!v.ok) return setErrors(v.errors);
    setErrors({});
    setLoading(true);
    const r = await signIn(v.data.email, v.data.password);
    setLoading(false);
    if (!r.ok) setFormError(r.error);
  };

  return (
    <AuthFrame title="Sign in" subtitle="Welcome back. Pick up where you left off.">
      {formError && <InlineNotice tone="error">{formError}</InlineNotice>}
      <View style={{ gap: 16 }}>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          error={errors.email}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          placeholder="you@example.com"
        />
        <TextField
          ref={passwordRef}
          label="Password"
          value={password}
          onChangeText={setPassword}
          error={errors.password}
          secureToggle
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
          placeholder="Your password"
        />
        <View style={{ alignItems: 'flex-end' }}>
          <Link href="/reset-password" accessibilityRole="link">
            <Text variant="label" tone="primary">
              Forgot password?
            </Text>
          </Link>
        </View>
        <Button label="Sign in" size="lg" loading={loading} onPress={submit} />
        {!backendConfigured && <Button label="Continue with the demo instead" variant="ghost" onPress={() => startDemo({ seed: true })} />}
      </View>
      <Text variant="body" tone="muted" align="center">
        New here?{' '}
        <Text variant="bodyStrong" tone="primary" accessibilityRole="link" onPress={() => router.replace('/sign-up')}>
          Create an account
        </Text>
      </Text>
    </AuthFrame>
  );
}
