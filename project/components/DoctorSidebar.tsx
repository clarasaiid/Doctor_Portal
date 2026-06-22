import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  useWindowDimensions,
} from 'react-native';
import { router, usePathname } from 'expo-router';
import {
  LayoutDashboard,
  Users,
  Wallet,
  UserCircle,
  Mail,
  HelpCircle,
  LogOut,
} from 'lucide-react-native';
import { useAuth } from '@/contexts/auth-context';
import { cp } from '@/constants/carepulse-theme';
import DiabetesCareHubBrand from '@/components/DiabetesCareHubBrand';

const NAV = [
  { path: '/', label: 'Dashboard', Icon: LayoutDashboard },
  { path: '/patients', label: 'Patients', Icon: Users },
  { path: '/finance', label: 'Finance', Icon: Wallet },
  { path: '/profile', label: 'Profile', Icon: UserCircle },
  { path: '/messages', label: 'Messages', Icon: Mail },
] as const;

const SIDEBAR_WIDTH = 196;
const MIN_WIDTH = 900;

function isActive(pathname: string, path: string) {
  if (path === '/') return pathname === '/' || pathname === '';
  return pathname === path || pathname.startsWith(path + '/');
}

export default function DoctorSidebar() {
  const { width } = useWindowDimensions();
  const pathname = usePathname();
  const { logout } = useAuth();

  if (width < MIN_WIDTH) return null;

  return (
    <View style={styles.sidebar}>
      <View style={styles.brand}>
        <DiabetesCareHubBrand compact />
      </View>

      <View style={styles.nav}>
        {NAV.map(({ path, label, Icon }) => {
          const active = isActive(pathname, path);
          return (
            <TouchableOpacity
              key={path}
              style={[styles.navItem, active && styles.navItemActive]}
              onPress={() => router.push(path as '/')}
            >
              <Icon
                size={18}
                color={active ? cp.onSecondaryContainer : cp.onSurfaceVariant}
              />
              <Text style={[styles.navLabel, active && styles.navLabelActive]} numberOfLines={1}>
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.footer}>
        <TouchableOpacity style={styles.footerItem} onPress={() => router.push('/profile')}>
          <HelpCircle size={18} color={cp.onSurfaceVariant} />
          <Text style={styles.footerLabel} numberOfLines={1}>Help</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.footerItem} onPress={() => logout()}>
          <LogOut size={18} color={cp.error} />
          <Text style={[styles.footerLabel, { color: cp.error }]} numberOfLines={1}>Logout</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export { SIDEBAR_WIDTH, MIN_WIDTH };

const styles = StyleSheet.create({
  sidebar: {
    width: SIDEBAR_WIDTH,
    alignSelf: 'stretch',
    backgroundColor: cp.surfaceContainerLow,
    borderRightWidth: 1,
    borderRightColor: cp.outlineVariant,
    paddingVertical: 16,
  },
  brand: {
    paddingHorizontal: 10,
    marginBottom: 20,
    alignItems: 'center',
  },
  nav: { flex: 1, gap: 2 },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 6,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
  },
  navItemActive: { backgroundColor: cp.secondaryContainer },
  navLabel: { fontSize: 13, fontWeight: '500', color: cp.onSurfaceVariant, flex: 1 },
  navLabelActive: { color: cp.onSecondaryContainer, fontWeight: '600' },
  footer: {
    borderTopWidth: 1,
    borderTopColor: cp.outlineVariant,
    paddingTop: 12,
    gap: 2,
  },
  footerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 6,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
  },
  footerLabel: { fontSize: 13, color: cp.onSurfaceVariant, flex: 1 },
});
