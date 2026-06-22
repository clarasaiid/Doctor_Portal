import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { Stack } from 'expo-router';
import { UserCircle, Shield, Bell, HelpCircle, LogOut, ChevronRight } from 'lucide-react-native';
import { useUser } from '@/contexts/user-context';
import { useAuth } from '@/contexts/auth-context';
import { cp } from '@/constants/carepulse-theme';

export default function ProfileScreen() {
  const { userName, role, identifier } = useUser();
  const { logout } = useAuth();

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.content}>
        <View style={styles.profileCard}>
          <View style={styles.avatarLarge}>
            <UserCircle size={40} color={cp.primaryContainer} />
          </View>
          <Text style={styles.userName}>{userName}</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>{role.charAt(0).toUpperCase() + role.slice(1)}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Account Settings</Text>
          <View style={styles.docRow}>
            <View style={[styles.iconBox, styles.iconBlue]}>
              <Shield size={15} color={cp.primaryContainer} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.docName}>Role & Permissions</Text>
              <Text style={styles.docSub} numberOfLines={1}>
                Doctor — full clinical access{identifier ? ` · ${identifier}` : ''}
              </Text>
            </View>
          </View>
          <TouchableOpacity style={[styles.docRow, styles.docRowLast]}>
            <View style={[styles.iconBox, styles.iconBlue]}>
              <Bell size={15} color={cp.primaryContainer} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.docName}>Notifications</Text>
              <Text style={styles.docSub}>Manage alert preferences</Text>
            </View>
            <ChevronRight size={16} color="#94a3b8" />
          </TouchableOpacity>
        </View>

        <View style={[styles.card, styles.cardGrow]}>
          <Text style={styles.cardTitle}>Support</Text>
          <TouchableOpacity style={styles.docRow}>
            <View style={[styles.iconBox, styles.iconMuted]}>
              <HelpCircle size={15} color={cp.onSurfaceVariant} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.docName}>Help & Documentation</Text>
              <Text style={styles.docSub}>User guides and FAQs</Text>
            </View>
            <ChevronRight size={16} color="#94a3b8" />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.docRow, styles.docRowLast]} onPress={() => logout()}>
            <View style={[styles.iconBox, styles.iconDanger]}>
              <LogOut size={15} color={cp.error} />
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.docName, styles.logoutText]}>Log Out</Text>
            </View>
            <ChevronRight size={16} color="#94a3b8" />
          </TouchableOpacity>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Diabetes Care Hub · v1.0.0</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: cp.background, overflow: 'hidden' },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
    minHeight: 0,
  },
  profileCard: {
    alignItems: 'center',
    backgroundColor: cp.surfaceContainerLowest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: cp.cardBorder,
    paddingVertical: 14,
    paddingHorizontal: 12,
    flexShrink: 0,
  },
  avatarLarge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: cp.surfaceContainerLow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  userName: { fontSize: 17, fontWeight: '700', color: cp.onSurface, marginBottom: 6 },
  roleBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: cp.surfaceContainerLow,
  },
  roleText: { fontSize: 11, fontWeight: '700', color: cp.primaryContainer },
  card: {
    backgroundColor: cp.surfaceContainerLowest,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: cp.cardBorder,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
    flexShrink: 0,
  },
  cardGrow: { flex: 1, minHeight: 0, justifyContent: 'flex-start' },
  cardTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: cp.primaryContainer,
    marginBottom: 6,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    gap: 10,
  },
  docRowLast: { borderBottomWidth: 0 },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBlue: { backgroundColor: cp.surfaceContainerLow },
  iconMuted: { backgroundColor: '#f1f5f9' },
  iconDanger: { backgroundColor: '#fee2e2' },
  rowText: { flex: 1, minWidth: 0 },
  docName: { fontSize: 12, fontWeight: '600', color: cp.onSurface },
  docSub: { fontSize: 10, color: cp.onSurfaceVariant, marginTop: 1 },
  logoutText: { color: cp.error },
  footer: {
    alignItems: 'center',
    paddingTop: 4,
    flexShrink: 0,
  },
  footerText: { fontSize: 10, color: cp.onSurfaceVariant, fontWeight: '500' },
});
