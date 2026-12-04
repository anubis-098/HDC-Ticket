import { useCallback, useEffect, useState } from 'react';
import { Bell } from 'lucide-react';

export function useNotificationToast() {
  const [toast, setToast] = useState<{ id: number; text: string }>();
  const showToast = useCallback((text: string) => {
    setToast((current) => ({ id: (current?.id ?? 0) + 1, text }));
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(undefined), 5000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  return { toast, showToast };
}

export function NotificationToast({ toast }: {
  toast?: { id: number; text: string };
}) {
  return (
    <div className="helpdesk-toast-region" role="status" aria-atomic="true">
      {toast && (
        <div className="helpdesk-toast" key={toast.id}>
          <Bell size={19} aria-hidden="true" />
          <span>{toast.text}</span>
        </div>
      )}
    </div>
  );
}
