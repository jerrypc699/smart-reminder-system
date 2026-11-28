import { Capacitor } from '@capacitor/core';

export const REMOTE_API_ORIGIN = 'https://smart-reminder-system.ahmedelgayar2016.workers.dev';

export function getApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (Capacitor.isNativePlatform()) {
    return `${REMOTE_API_ORIGIN}${cleanPath}`;
  }
  if (typeof window !== 'undefined') {
    const origin = window.location.origin;
    if (origin !== REMOTE_API_ORIGIN) {
      return `${REMOTE_API_ORIGIN}${cleanPath}`;
    }
  }
  return cleanPath;
}

