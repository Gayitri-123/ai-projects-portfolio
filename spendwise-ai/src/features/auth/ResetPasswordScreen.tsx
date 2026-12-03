import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { InlineNotice } from '@/components/ui/Feedback';
import { TextField } from '@/components/ui/TextField';
import { Text } from '@/components/ui/Text';
import { AuthFrame } from '@/features/auth/AuthFrame';
import { emailSchema, passwordSchema } from '@/lib/validation';
import { useAuth } from '@/store/AuthProvider';

/**
 * Two steps on one route:
 * 1. Signed out → request a reset link by email.
 * 2. Arrived from the link (Supabase signs the user in for recovery) → set a new password.
 */
export function ResetPasswordScreen() {
  const router = useRouter();
  const { state, resetPassword, updatePassword } = useAuth();
  const recovering = state.status === 'signedIn' && state.user.mode === 'supabase';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    setNotice(null);
    const parsed = recovering ? passwordSchema.safeParse(password) : emailSchema.safeParse(email);
    if (!parsed.success) return setError(parsed.error.issues[0]?.message);
    setError(undefined);
    setLoading(true);
    const r = recovering ? await updatePassword(parsed.data) : await resetPassword(parsed.data);
    setLoading(false);
    setNotice(r.ok ? { tone: 'success', text: r.message ?? 'Done.' } : { tone: 'error', text: r.error });
  };

  return (
    <AuthFrame title={recovering ? 'Choose a new password' : 'Reset your password'} subtitle={recovering ? 'Use at least 8 characters with a letter and a number.' : 'Enter the email you signed up with and we’ll send you a reset link.'}>
      {notice && <InlineNotice tone={notice.tone}>{notice.text}</InlineNotice>}
      <View style={{ gap: 16 }}>
        {recovering ? (
          <TextField label="New password" value={password} onChangeText={setPassword} error={error} secureToggle autoComplete="new-password" textContentType="newPassword" onSubmitEditing={submit} />
        ) : (
          <TextField label="Email" value={email} onChangeText={setEmail} error={error} autoCapitalize="none" autoComplete="email" keyboardType="email-address" placeholder="you@example.com" onSubmitEditing={submit} />
        )}
        <Button label={recovering ? 'Update password' : 'Send reset link'} size="lg" loading={loading} onPress={submit} />
        {recovering && notice?.tone === 'success' ? (
          <Button label="Go to dashboard" variant="secondary" onPress={() => router.replace('/dashboard')} />
        ) : (
          <Text variant="body" tone="muted" align="center">
            Remembered it?{' '}
            <Text variant="bodyStrong" tone="primary" accessibilityRole="link" onPress={() => router.replace('/sign-in')}>
              Back to sign in
            </Text>
          </Text>
        )}
      </View>
    </AuthFrame>
  );
}
