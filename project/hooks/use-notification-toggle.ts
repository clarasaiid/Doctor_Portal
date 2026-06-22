import { useRef } from 'react';
import { router, usePathname, type Href } from 'expo-router';

export function useNotificationToggle(notificationsPath: string, fallbackPath: string) {
  const pathname = usePathname();
  const returnPath = useRef<string>(fallbackPath);

  const isOnNotifications =
    pathname === notificationsPath || pathname.startsWith(`${notificationsPath}/`);

  const toggleNotifications = () => {
    if (isOnNotifications) {
      router.push(returnPath.current as Href);
      return;
    }
    returnPath.current =
      pathname && !pathname.startsWith(notificationsPath) ? pathname : fallbackPath;
    router.push(notificationsPath as Href);
  };

  return { toggleNotifications, isOnNotifications };
}
