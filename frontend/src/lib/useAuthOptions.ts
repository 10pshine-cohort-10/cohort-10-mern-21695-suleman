import { useEffect, useState } from 'react';
import { request } from './authApi';

export function useAuthOptions() {
  const [options, setOptions] = useState<{ providers: string[]; reset: boolean }>({ providers: [], reset: false });
  useEffect(() => {
    const controller = new AbortController();
    request<typeof options>('/auth/options', { signal: controller.signal })
      .then(setOptions).catch(() => { /* Keep email login available offline. */ });
    return () => controller.abort();
  }, []);
  return options;
}
