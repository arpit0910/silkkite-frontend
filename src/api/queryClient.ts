import { QueryClient } from '@tanstack/react-query';

// One cache per authenticated browser session; cleared synchronously on session changes.
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});
