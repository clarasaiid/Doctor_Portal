import { Stack } from 'expo-router';
import MessagesPanel from '@/components/MessagesPanel';

export default function ReceptionistMessagesScreen() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <MessagesPanel defaultTab="staff" />
    </>
  );
}
