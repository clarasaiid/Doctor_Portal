declare module 'lucide-react-native' {
  import { ComponentType } from 'react';
  import { SvgProps } from 'react-native-svg';

  export interface LucideProps extends SvgProps {
    size?: string | number;
    color?: string;
    stroke?: string; // Alias for color
    strokeWidth?: string | number;
    absoluteStrokeWidth?: boolean;
  }

  export type LucideIcon = ComponentType<LucideProps>;

  export const LayoutDashboard: LucideIcon;
  export const Users: LucideIcon;
  export const Calendar: LucideIcon;
  export const CalendarClock: LucideIcon;
  export const Bell: LucideIcon;
  export const UserCircle: LucideIcon;
  export const Plus: LucideIcon;
  export const FileText: LucideIcon;
  export const AlertTriangle: LucideIcon;
  export const Clock: LucideIcon;
  export const TrendingUp: LucideIcon;
  export const Search: LucideIcon;
  export const Filter: LucideIcon;
  export const User: LucideIcon;
  export const Phone: LucideIcon;
  export const Mail: LucideIcon;
  export const CreditCard: LucideIcon;
  export const Activity: LucideIcon;
  export const AlertCircle: LucideIcon;
  export const Pill: LucideIcon;
  export const TestTube: LucideIcon;
  export const ImageIcon: LucideIcon;
  export const Shield: LucideIcon;
  export const ChevronRight: LucideIcon;
  export const HelpCircle: LucideIcon;
  export const LogOut: LucideIcon;
  export const Info: LucideIcon;
  export const Eye: LucideIcon;
  export const FlaskConical: LucideIcon;
  export const StickyNote: LucideIcon;
  export const X: LucideIcon;
  export const TrendingDown: LucideIcon;
  export const Menu: LucideIcon;
  export const PanelLeft: LucideIcon;
  export const SquareCheck: LucideIcon;
  export const Zap: LucideIcon;
  export const Bot: LucideIcon;
  export const Settings: LucideIcon;
  export const Check: LucideIcon;
  export const CheckCheck: LucideIcon;
  export const Circle: LucideIcon;
  export const RotateCcw: LucideIcon;
  export const Building2: LucideIcon;
  export const UserRound: LucideIcon;
  export const Send: LucideIcon;
  export const Wifi: LucideIcon;
  export const WifiOff: LucideIcon;
  export const ClipboardList: LucideIcon;
  export const ListOrdered: LucideIcon;
  export const List: LucideIcon;
  export const LayoutGrid: LucideIcon;
  export const Lock: LucideIcon;
  export const UserPlus: LucideIcon;
  export const Wallet: LucideIcon;
  export const Newspaper: LucideIcon;
  export const ExternalLink: LucideIcon;
  export const ChevronLeft: LucideIcon;
}
