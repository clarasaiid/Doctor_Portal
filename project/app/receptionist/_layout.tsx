import { useEffect } from 'react';
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { Stack, router } from 'expo-router';
import ReceptionistTopNav from '@/components/ReceptionistTopNav';
import { useAuth } from '@/contexts/auth-context';

export default function ReceptionistLayout() {
  const { isReady, isAuthenticated, session } = useAuth();

  useEffect(() => {
    if (!isReady) return;
    if (!isAuthenticated) {
      router.replace('/login');
      return;
    }
    if (session?.role !== 'receptionist') {
      router.replace('/(tabs)');
    }
  }, [isReady, isAuthenticated, session?.role]);

  if (!isReady || !isAuthenticated || session?.role !== 'receptionist') {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }

  return (
    <View style={styles.wrapper}>
      <ReceptionistTopNav />
      <View style={styles.content}>
        <Stack screenOptions={{ headerShown: false, contentStyle: { flex: 1 } }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, backgroundColor: '#eff6ff' },
  content: { flex: 1, minHeight: 0 },
  boot: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#eff6ff' },
});
