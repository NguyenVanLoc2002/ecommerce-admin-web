import { useEffect } from 'react';

export function useBeforeUnload(isDirty: boolean, message = 'Rời trang khi chưa lưu thay đổi?') {
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = message;
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty, message]);
}
