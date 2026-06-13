import { useEffect } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { Stack, router } from 'expo-router';
import ReceptionistTopNav from '@/components/ReceptionistTopNav';
import { useAuth } from '@/contexts/auth-context';
import { useUser } from '@/contexts/user-context';

export default function ReceptionistLayout() {
  const { isReady, isAuthenticated } = useAuth();
  const { role } = useUser();

  useEffect(() => {
    if (!isReady) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    if (role !== 'receptionist') {
      router.replace('/(tabs)');
    }
  }, [isReady, isAuthenticated, role]);

  if (!isReady || !isAuthenticated || role !== 'receptionist') {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      <ReceptionistTopNav />
      <Stack screenOptions={{ headerShown: false }} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#eff6ff' },
  boot: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#eff6ff' },
});
