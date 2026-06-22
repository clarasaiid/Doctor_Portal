import { useRef } from 'react';
import { router, usePathname, type Href } from 'expo-router';

export function useMessageToggle(messagesPath: string, fallbackPath: string) {
  const pathname = usePathname();
  const returnPath = useRef<string>(fallbackPath);

  const isOnMessages =
    pathname === messagesPath || pathname.startsWith(`${messagesPath}/`);

  const toggleMessages = () => {
    if (isOnMessages) {
      router.push(returnPath.current as Href);
      return;
    }
    returnPath.current =
      pathname && !pathname.startsWith(messagesPath) ? pathname : fallbackPath;
    router.push(messagesPath as Href);
  };

  return { toggleMessages, isOnMessages };
}
