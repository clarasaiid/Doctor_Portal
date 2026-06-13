import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, usePathname } from "expo-router";
import {
  User,
  LayoutDashboard,
  FileText,
  Calendar,
  UserCircle,
  Settings,
  Search,
  Bell,
  Wallet,
} from "lucide-react-native";
import { useUser } from "@/contexts/user-context";

const tabs = [
  { path: "/", label: "Dashboard", Icon: LayoutDashboard },
  { path: "/patients", label: "Patients", Icon: FileText },
  { path: "/appointments", label: "Appointments", Icon: Calendar },
  { path: "/finance", label: "Finance", Icon: Wallet },
  { path: "/profile", label: "Profile", Icon: UserCircle },
] as const;

const accent = "#3b82f6";
const textSecondary = "#64748b";

function getFirstName(name: string): string {
  const n = (name || "").replace(/^Dr\.\s*/i, "").trim();
  return n.split(/\s+/)[0] || "User";
}

export default function TopNavHeader() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { userName } = useUser();
  const firstName = getFirstName(userName);

  const isActive = (path: string) => {
    if (path === "/") return pathname === "/" || pathname === "";
    return pathname === path || pathname.startsWith(path + "/");
  };

  return (
    <View style={[styles.wrapper, { paddingTop: insets.top }]}>
      <View style={styles.container}>
        {/* Left: Brand / Hello */}
        <View style={styles.left}>
          <View style={styles.logoCircle}>
            <Text style={styles.logoText}>D</Text>
          </View>
          <View>
            <Text style={styles.brandTitle}>Doctor Dashboard</Text>
            <Text style={styles.greeting}>Hello, Dr. {firstName}</Text>
          </View>
        </View>

        {/* Center: Navigation Tabs */}
        <View style={styles.center}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.tabsContainer}
          >
            {tabs.map(({ path, label, Icon }) => {
              const active = isActive(path);
              return (
                <TouchableOpacity
                  key={path}
                  style={[styles.tab, active && styles.tabActive]}
                  onPress={() => router.push(path as "/")}
                >
                  <Icon
                    size={18}
                    color={active ? "#fff" : textSecondary}
                  />
                  <Text
                    style={[
                      styles.tabLabel,
                      active ? styles.tabLabelActive : styles.tabLabelInactive,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* Right: Actions */}
        <View style={styles.right}>
          <TouchableOpacity style={styles.iconBtn}>
            <Search size={20} color={textSecondary} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconBtn}>
            <Bell size={20} color={textSecondary} />
            <View style={styles.badge} />
          </TouchableOpacity>
          <TouchableOpacity style={styles.avatarBtn} onPress={() => router.push("/profile")}>
            <User size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: "#ffffff",
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
    zIndex: 10,
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 12,
    height: 70,
  },
  // LEFT
  left: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    width: 200,
  },
  logoCircle: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: '#3b82f6',
    alignItems: 'center', justifyContent: 'center',
  },
  logoText: { color: '#fff', fontSize: 20, fontWeight: '700' },
  brandTitle: { fontSize: 14, fontWeight: '700', color: '#1e293b' },
  greeting: { fontSize: 11, color: '#64748b' },

  // CENTER
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: '#f1f5f9',
    padding: 4,
    borderRadius: 24,
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
  },
  tabActive: {
    backgroundColor: "#2563eb",
    shadowColor: "#000", shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 2 }
  },
  tabLabel: { fontSize: 13, fontWeight: "600" },
  tabLabelActive: { color: "#fff" },
  tabLabelInactive: { color: "#64748b" },

  // RIGHT
  right: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: 'flex-end',
    gap: 12,
    width: 200,
  },
  iconBtn: {
    padding: 8, borderRadius: 8, backgroundColor: '#f8fafc',
  },
  badge: {
    position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: '#ef4444', borderWidth: 1, borderColor: '#fff'
  },
  avatarBtn: {
    width: 36, height: 36, borderRadius: 18, backgroundColor: '#3b82f6', alignItems: 'center', justifyContent: 'center'
  }
});
