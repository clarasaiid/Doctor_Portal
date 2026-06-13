// Type declaration to help TypeScript resolve @nkzw/create-context-hook
declare module '@nkzw/create-context-hook' {
  import { FunctionComponent, ReactNode } from 'react';

  type CreateContextHookReturn<T> = [
    Context: FunctionComponent<{ children: ReactNode }>,
    useHook: () => T
  ];

  type CreateContextHook = {
    <T>(contextInitializer: () => T, defaultValue?: T): CreateContextHookReturn<T>;
  };

  const createContextHook: CreateContextHook;
  export default createContextHook;
}
