// Type declaration to help TypeScript resolve @tanstack/react-query
declare module '@tanstack/react-query' {
  import type { ReactNode, ComponentType } from 'react';
  
  export class QueryClient {
    constructor(options?: any);
  }
  
  export interface QueryClientProviderProps {
    client: QueryClient;
    children?: ReactNode;
  }
  
  export const QueryClientProvider: ComponentType<QueryClientProviderProps>;
}
