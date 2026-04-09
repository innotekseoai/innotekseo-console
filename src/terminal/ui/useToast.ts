import { useState, useEffect, useCallback } from "react";

interface Toast {
  id: string;
  message: string;
  color: string;
  expiresAt: number;
}

export function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((message: string, color: string = "green", durationMs: number = 3000) => {
    const toast: Toast = {
      id: `toast-${Date.now()}`,
      message,
      color,
      expiresAt: Date.now() + durationMs,
    };
    setToasts((prev) => [...prev, toast]);
  }, []);

  useEffect(() => {
    if (toasts.length === 0) return;
    const interval = setInterval(() => {
      const now = Date.now();
      setToasts((prev) => prev.filter((t) => t.expiresAt > now));
    }, 500);
    return () => clearInterval(interval);
  }, [toasts.length]);

  return { toasts, addToast };
}
