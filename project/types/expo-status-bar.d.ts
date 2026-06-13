// Type declaration to help TypeScript resolve expo-status-bar
declare module 'expo-status-bar' {
  import type { ComponentType } from 'react';
  
  export type StatusBarStyle = 'auto' | 'inverted' | 'light' | 'dark';
  export type StatusBarAnimation = 'none' | 'fade' | 'slide';
  
  export interface StatusBarProps {
    style?: StatusBarStyle;
    hidden?: boolean;
    animated?: boolean;
    translucent?: boolean;
    backgroundColor?: string;
    networkActivityIndicatorVisible?: boolean;
  }
  
  export const StatusBar: ComponentType<StatusBarProps>;
}
