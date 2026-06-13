/**
 * Design tokens matching the Doctor Dashboard.
 * Use across: Dashboard, Patients, Appointments, Alerts, Profile, AI Assistant.
 */
export const theme = {
  // Page
  pageBg: "#eff6ff",

  // Card
  cardBg: "#fff",
  cardRadius: 16,
  cardPadding: 12,
  cardShadow: {
    shadowColor: "#000",
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },

  // Card header / Section title
  cardTitleSize: 13,
  cardTitleWeight: "700" as const,
  cardTitleColor: "#3b82f6",

  // Primary
  primary: "#3b82f6",
  primaryBg: "#eff6ff",

  // Text
  text: "#1e293b",
  textSecondary: "#64748b",
  textMuted: "#94a3b8",

  // Icon box (avatar, icon in colored circle)
  iconBoxSize: 32,
  iconBoxRadius: 16,

  // Table
  thSize: 10,
  thColor: "#64748b",
  tdSize: 11,
  tdColor: "#1e293b",
  rowBorder: "#f8fafc",

  // Tag
  tagBg: "#f1f5f9",
  tagTextSize: 9,
  tagTextColor: "#475569",

  // Status colors
  green: "#10b981",
  amber: "#f59e0b",
  red: "#ef4444",
  blue: "#3b82f6",
};
