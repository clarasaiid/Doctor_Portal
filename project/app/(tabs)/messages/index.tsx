import { Stack } from 'expo-router';
import MessagesPanel from '@/components/MessagesPanel';

export default function MessagesScreen() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <MessagesPanel />
    </>
  );
}
