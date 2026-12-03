import { Redirect } from 'expo-router';

import { SplashScreen } from '@/features/common/SplashScreen';
import { useAuth } from '@/store/AuthProvider';

export default function Index() {
  const { state } = useAuth();
  if (state.status === 'loading') return <SplashScreen />;
  return <Redirect href={state.status === 'signedIn' ? '/dashboard' : '/welcome'} />;
}
