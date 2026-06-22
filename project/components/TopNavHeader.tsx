import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Image,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, usePathname } from 'expo-router';
import {
  LayoutDashboard,
  Users,
  Wallet,
  UserCircle,
  Bell,
  Mail,
  Settings,
  Search,
  Calendar,
} from 'lucide-react-native';
import { useUser } from "@/contexts/user-context";
import { useNotifications } from "@/contexts/notifications-context";
import { useMessages } from "@/contexts/messages-context";
import { useNotificationToggle } from "@/hooks/use-notification-toggle";
import { useMessageToggle } from "@/hooks/use-message-toggle";
import { cp } from "@/constants/carepulse-theme";
import { MIN_WIDTH } from "@/components/DoctorSidebar";
import { DASHBOARD_DEMO_MODE } from "@/constants/dashboard-demo";

const mobileTabs = [
  { path: "/", label: "Dashboard", Icon: LayoutDashboard },
  { path: "/patients", label: "Patients", Icon: Users },
  { path: "/finance", label: "Finance", Icon: Wallet },
  { path: "/profile", label: "Profile", Icon: UserCircle },
] as const;

function getFirstName(name: string): string {
  const n = (name || "").replace(/^Dr\.\s*/i, "").trim();
  return n.split(/\s+/)[0] || "User";
}

function avatarUrl(name: string) {
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=2563eb&color=fff&size=80`;
}

export default function TopNavHeader() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const { userName } = useUser();
  const firstName = DASHBOARD_DEMO_MODE ? 'Amira' : getFirstName(userName);
  const profileRole = DASHBOARD_DEMO_MODE ? 'ENDOCRINOLOGIST' : 'DOCTOR';
  const profileDisplayName = DASHBOARD_DEMO_MODE ? 'Dr. Amira El-Sayed' : `Dr. ${firstName}`;
  const { unreadDoctor } = useNotifications();
  const { unreadStaff, unreadPatient } = useMessages();
  const { toggleNotifications } = useNotificationToggle('/notifications', '/');
  const { toggleMessages } = useMessageToggle('/messages', '/');
  const messageUnread = unreadStaff + unreadPatient;
  const showMobileTabs = width < MIN_WIDTH;
  const onNotifications =
    pathname === '/notifications' || pathname.startsWith('/notifications/');

  const isActive = (path: string) => {
    if (path === "/") return pathname === "/" || pathname === "";
    return pathname === path || pathname.startsWith(path + "/");
  };

  const headerTop = Platform.OS === 'web' ? 8 : Math.min(insets.top, 12);
  const todayDisplay = new Date().toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <View style={[styles.wrapper, { paddingTop: headerTop }]}>
      <View style={styles.container}>
        <View style={styles.left}>
          {width >= 640 && (
            <View style={styles.searchWrap}>
              <Search size={18} color={cp.onSurfaceVariant} style={styles.searchIcon} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search patients, records, or labs..."
                placeholderTextColor="#94a3b8"
                onFocus={() => router.push('/patients')}
              />
            </View>
          )}
          <View style={styles.dateBtn}>
            <Calendar size={16} color={cp.onSurface} />
            <Text style={styles.dateBtnText}>{todayDisplay}</Text>
          </View>
        </View>

        <View style={styles.right}>
          <TouchableOpacity style={styles.iconBtn} onPress={toggleMessages}>
            <Mail size={20} color={cp.onSurfaceVariant} />
            {messageUnread > 0 && <View style={styles.badge} />}
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={toggleNotifications}>
            <Bell size={20} color={cp.onSurfaceVariant} />
            {unreadDoctor > 0 && !onNotifications && <View style={styles.badge} />}
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn} onPress={() => router.push('/profile')}>
            <Settings size={20} color={cp.onSurfaceVariant} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.profile} onPress={() => router.push('/profile')}>
            {width >= 1024 && (
              <View style={styles.profileText}>
                <Text style={styles.profileName}>{profileDisplayName}</Text>
                <Text style={styles.profileRole}>{profileRole}</Text>
              </View>
            )}
            <Image source={{ uri: avatarUrl(DASHBOARD_DEMO_MODE ? 'Amira El-Sayed' : userName || 'Doctor') }} style={styles.avatar} />
          </TouchableOpacity>
        </View>
      </View>

      {showMobileTabs && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.mobileTabs}
        >
          {mobileTabs.map(({ path, label, Icon }) => {
            const active = isActive(path);
            return (
              <TouchableOpacity
                key={path}
                style={[styles.mobileTab, active && styles.mobileTabActive]}
                onPress={() => router.push(path as '/')}
              >
                <Icon size={16} color={active ? cp.onPrimary : cp.onSurfaceVariant} />
                <Text style={[styles.mobileTabLabel, active && styles.mobileTabLabelActive]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: cp.surfaceContainerLowest,
    borderBottomWidth: 1,
    borderBottomColor: cp.outlineVariant,
    zIndex: 10,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    height: 56,
    gap: 16,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: cp.surfaceContainerLow,
    borderRadius: 999,
    width: 280,
    maxWidth: '42%',
    paddingHorizontal: 12,
    height: 40,
  },
  dateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: cp.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: cp.outlineVariant,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    flexShrink: 0,
  },
  dateBtnText: { fontSize: 13, fontWeight: '600', color: cp.onSurface },
  searchIcon: { marginRight: 8 },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: cp.onSurface,
    outlineStyle: 'none',
  } as object,
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    padding: 8,
    borderRadius: 999,
  },
  badge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: cp.error,
    borderWidth: 2,
    borderColor: cp.surfaceContainerLowest,
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginLeft: 8,
    paddingLeft: 16,
    borderLeftWidth: 1,
    borderLeftColor: cp.outlineVariant,
  },
  profileText: { alignItems: 'flex-end' },
  profileName: { fontSize: 16, fontWeight: '600', color: cp.onSurface },
  profileRole: {
    fontSize: 10,
    fontWeight: '500',
    color: cp.onSurfaceVariant,
    letterSpacing: 1,
    marginTop: 2,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: cp.primaryContainer,
  },
  mobileTabs: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  mobileTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: cp.surfaceContainerLow,
  },
  mobileTabActive: { backgroundColor: cp.primaryContainer },
  mobileTabLabel: { fontSize: 12, fontWeight: '600', color: cp.onSurfaceVariant },
  mobileTabLabelActive: { color: cp.onPrimary },
});
