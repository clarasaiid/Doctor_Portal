import { Stack } from 'expo-router';

export default function AppointmentsLayout() {
  return (
    <Stack screenOptions={{ headerShown: true }}>
      <Stack.Screen
        name="index"
        options={{
          title: 'Appointments',
          headerLargeTitle: true,
        }}
      />
      <Stack.Screen
        name="[date]"
        options={{
          title: 'Day appointments',
          headerBackTitle: 'Dashboard',
        }}
      />
    </Stack>
  );
}
