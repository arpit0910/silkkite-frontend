import { ApiClientError } from './client.js';
import { QueryClient } from '@tanstack/react-query';

// One cache per authenticated browser session; cleared synchronously on session changes.
export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: (attempt, error) => attempt < 1 && (!(error instanceof ApiClientError) || error.status === 0 || error.status >= 500), refetchOnWindowFocus: false } },
});
