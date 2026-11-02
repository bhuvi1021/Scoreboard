import { Stack } from 'expo-router';

import { MatchProvider } from '@/state/MatchContext';

export default function RootLayout() {
  return (
    <MatchProvider>
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
    </MatchProvider>
  );
}
