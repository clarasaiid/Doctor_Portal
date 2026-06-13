import { Tabs, Redirect } from "expo-router";
import { LayoutDashboard, FileText, Calendar, UserCircle, Wallet } from "lucide-react-native";
import React from "react";
import { View, StyleSheet, ActivityIndicator } from "react-native";
import TopNavHeader from "@/components/TopNavHeader";
import { useAuth } from "@/contexts/auth-context";
import { useUser } from "@/contexts/user-context";

export default function TabLayout() {
  const { isReady, isAuthenticated } = useAuth();
  const { role } = useUser();

  if (!isReady) {
    return (
      <View style={styles.boot}>
        <ActivityIndicator size="large" color="#3b82f6" />
      </View>
    );
  }
  if (!isAuthenticated) {
    return <Redirect href="/login" />;
  }
  if (role === "receptionist") {
    return <Redirect href="/receptionist" />;
  }

  return (
    <View style={styles.wrapper}>
      <TopNavHeader />
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: "#1e40af",
          tabBarInactiveTintColor: "#64748b",
          headerShown: false,
          tabBarStyle: { display: "none" },
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" as const },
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
            title: "Appointments",
            tabBarIcon: ({ color }: { color: string }) => <Calendar size={24} color={color} />,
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
          name="profile"
          options={{
            title: "Profile",
            tabBarIcon: ({ color }: { color: string }) => <UserCircle size={24} color={color} />,
          }}
        />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1 },
  boot: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#eff6ff" },
});
