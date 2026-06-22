import { Tabs, Redirect } from "expo-router";
import { LayoutDashboard, FileText, UserCircle, Wallet } from "lucide-react-native";
import React from "react";
import { View, StyleSheet, ActivityIndicator } from "react-native";
import TopNavHeader from "@/components/TopNavHeader";
import DoctorSidebar from "@/components/DoctorSidebar";
import { useAuth } from "@/contexts/auth-context";
import { cp } from "@/constants/carepulse-theme";

export default function TabLayout() {
  const { isReady, isAuthenticated, session } = useAuth();

  if (!isReady) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color={cp.primary} />
      </View>
    );
  }
  if (!isAuthenticated) {
    return <Redirect href="/login" />;
  }
  if (session?.role === "receptionist") {
    return <Redirect href="/receptionist" />;
  }

  return (
    <View style={styles.wrapper}>
      <DoctorSidebar />
      <View style={styles.main}>
        <TopNavHeader />
        <Tabs
        screenOptions={{
          tabBarActiveTintColor: "#1e40af",
          tabBarInactiveTintColor: "#64748b",
          headerShown: false,
          tabBarStyle: { display: "none" },
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" as const },
          sceneStyle: { flex: 1, backgroundColor: cp.background },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Dashboard",
            tabBarIcon: ({ color }: { color: string }) => <LayoutDashboard size={24} color={color} />,
          }}
        />
        <Tabs.Screen
          name="patients"
          options={{
            title: "Patients",
            tabBarIcon: ({ color }: { color: string }) => <FileText size={24} color={color} />,
          }}
        />
        <Tabs.Screen
          name="appointments"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen
          name="finance"
          options={{
            title: "Finance",
            tabBarIcon: ({ color }: { color: string }) => <Wallet size={24} color={color} />,
          }}
        />
        <Tabs.Screen
          name="ai-assistant"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen
          name="messages"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen
          name="notifications"
          options={{
            href: null,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: "Profile",
            tabBarIcon: ({ color }: { color: string }) => <UserCircle size={24} color={color} />,
          }}
        />
        </Tabs>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, flexDirection: 'row', backgroundColor: cp.background },
  main: { flex: 1, minWidth: 0, overflow: 'hidden' },
  boot: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: cp.background },
});
