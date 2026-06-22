export const cp = {
  background: '#f8f9ff',
  primary: '#004ac6',
  primaryContainer: '#2563eb',
  onPrimary: '#ffffff',
  onSurface: '#0b1c30',
  onSurfaceVariant: '#434655',
  surfaceContainerLow: '#eff6ff',
  surfaceContainerLowest: '#ffffff',
  surfaceContainer: '#e5eeff',
  secondaryContainer: '#86f2e4',
  onSecondaryContainer: '#006f66',
  outlineVariant: '#c3c6d7',
  error: '#ba1a1a',
  cardBorder: '#e2e8f0',
  brandTitle: '#2563eb',
  brandSubtitle: '#004ac6',
  brandLine: '#3b82f6',
  brandLineAlt: '#60a5fa',
} as const;

export const cpStatus = {
  waiting: { bg: '#e2e8f0', color: '#475569' },
  active: { bg: 'rgba(134, 242, 228, 0.35)', color: '#006f66' },
  completed: { bg: 'rgba(0, 74, 198, 0.1)', color: '#004ac6' },
  late: { bg: '#fef3c7', color: '#b45309' },
  cancelled: { bg: '#fee2e2', color: '#ba1a1a' },
} as const;
