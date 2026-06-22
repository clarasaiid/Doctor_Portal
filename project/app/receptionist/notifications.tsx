import { Stack } from 'expo-router';
import NotificationsPanel from '@/components/NotificationsPanel';

export default function ReceptionistNotificationsScreen() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <NotificationsPanel scope="clinic" />
    </>
  );
}
