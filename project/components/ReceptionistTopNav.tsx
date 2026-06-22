import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname, type Href } from 'expo-router';
import {
  LayoutDashboard,
  Calendar,
  FileText,
  UserCircle,
  Bell,
  Mail,
  User,
  Wallet,
} from 'lucide-react-native';
import { useUser } from '@/contexts/user-context';
import { useNotifications } from '@/contexts/notifications-context';
import { useMessages } from '@/contexts/messages-context';
import { useNotificationToggle } from '@/hooks/use-notification-toggle';
import { useMessageToggle } from '@/hooks/use-message-toggle';

const tabs = [
  { href: '/receptionist', label: 'Home', Icon: LayoutDashboard },
  { href: '/receptionist/appointments', label: 'Appointments', Icon: Calendar },
  { href: '/receptionist/patients', label: 'Patients', Icon: FileText },
  { href: '/receptionist/finance', label: 'Finance', Icon: Wallet },
  { href: '/receptionist/profile', label: 'Profile', Icon: UserCircle },
] as const;

const textSecondary = '#64748b';

function firstName(name: string) {
  const n = (name || '').trim();
  return n.split(/\s+/)[0] || 'User';
}

export default function ReceptionistTopNav() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { userName } = useUser();
  const fn = firstName(userName);
  const { unreadClinic } = useNotifications();
  const { unreadStaff } = useMessages();
  const { toggleNotifications } = useNotificationToggle('/receptionist/notifications', '/receptionist');
  const { toggleMessages } = useMessageToggle('/receptionist/messages', '/receptionist');

  const isActive = (href: string) => {
    if (href === '/receptionist') {
      return (
        pathname === '/receptionist' ||
        pathname === '/receptionist/' ||
        pathname === '/receptionist/index'
      );
    }
    return pathname === href || pathname.startsWith(href + '/');
  };

  return (
    <View style={[styles.wrapper, { paddingTop: insets.top }]}>
      <View style={styles.container}>
        <View style={styles.left}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoText}>R</Text>
          </View>
          <View>
            <Text style={styles.brandTitle}>Reception Desk</Text>
            <Text style={styles.greeting}>Hello, {fn}</Text>
          </View>
        </View>

        <View style={styles.center}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsContainer}
          >
            {tabs.map(({ href, label, Icon }) => {
              const active = isActive(href);
              return (
                <TouchableOpacity
                  key={href}
                  style={[styles.tab, active && styles.tabActive]}
                  onPress={() => router.push(href as Href)}
                >
                  <Icon size={18} color={active ? '#fff' : textSecondary} />
                  <Text style={[styles.tabLabel, active ? styles.tabLabelActive : styles.tabLabelInactive]}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.right}>
          <TouchableOpacity style={styles.iconBtn} onPress={toggleMessages}>
            <Mail size={20} color={textSecondary} />
            {unreadStaff > 0 && <View style={styles.badge} />}
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={toggleNotifications}>
            <Bell size={20} color={textSecondary} />
            {unreadClinic > 0 && <View style={styles.badge} />}
          </TouchableOpacity>
          <TouchableOpacity style={styles.avatarBtn} onPress={() => router.push('/receptionist/profile')}>
            <User size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
    zIndex: 10,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    minHeight: 70,
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: 10, width: 200 },
  logoCircle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { color: '#fff', fontSize: 18, fontWeight: '700' },
  brandTitle: { fontSize: 14, fontWeight: '700', color: '#1e293b' },
  greeting: { fontSize: 11, color: '#64748b' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#f1f5f9',
    padding: 4,
    borderRadius: 24,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  tabActive: {
    backgroundColor: '#3b82f6',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  tabLabel: { fontSize: 12, fontWeight: '600' },
  tabLabelActive: { color: '#fff' },
  tabLabelInactive: { color: '#64748b' },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
    width: 200,
  },
  iconBtn: { padding: 8, borderRadius: 8, backgroundColor: '#f8fafc' },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
    borderWidth: 1,
    borderColor: '#fff',
  },
  avatarBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#3b82f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
