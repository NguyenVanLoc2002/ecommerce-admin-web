import { useEffect } from 'react';
import { ADMIN_APP_TITLE } from '@/constants/branding';

export function usePageTitle(title: string) {
  useEffect(() => {
    const appTitle = import.meta.env.VITE_APP_TITLE || ADMIN_APP_TITLE;
    document.title = `${title} · ${appTitle}`;
    return () => {
      document.title = appTitle;
    };
  }, [title]);
}
