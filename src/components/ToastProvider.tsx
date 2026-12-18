import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export type ToastTone = 'positive' | 'negative' | 'neutral' | 'gold';

export interface ToastPayload {
  id?: string;
  text: string;
  tone?: ToastTone;
  /** Thời gian hiển thị (ms) */
  duration?: number;
}

interface ToastItem extends Required<Omit<ToastPayload, 'id'>> {
  id: string;
}

interface ToastContextValue {
  pushToast: (payload: ToastPayload) => void;
  /** Đẩy nhiều toast cùng lúc, ví dụ đọc delta từ state */
  pushDeltas: (deltas: Array<{ label: string; value: number; suffix?: string }>) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_CLASS: Record<ToastTone, string> = {
  positive: 'border-jade-light/70 bg-[#0F2A1D]/95 text-[#BBF7D0]',
  negative: 'border-[#DC2626]/75 bg-[#3B1010]/95 text-[#FECACA]',
  gold: 'border-gold/80 bg-[#2A1B0C]/96 text-gold-pale',
  neutral: 'border-bronze/70 bg-lacquer/96 text-parchment',
};

let toastSeq = 0;

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const remove = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    ({ text, tone = 'neutral', duration = 3400 }: ToastPayload) => {
      if (!text) return;
      toastSeq += 1;
      const id = `toast_${toastSeq}`;
      setToasts((prev) => [...prev.slice(-4), { id, text, tone, duration }]);
      window.setTimeout(() => remove(id), duration);
    },
    [remove]
  );

  const pushDeltas = useCallback(
    (deltas: Array<{ label: string; value: number; suffix?: string }>) => {
      const parts = deltas
        .filter((d) => d.value !== 0 && Number.isFinite(d.value))
        .map((d) => {
          const sign = d.value > 0 ? '+' : '−';
          return `${sign}${Math.abs(d.value).toLocaleString('vi-VN')} ${d.label}${
            d.suffix ? ` ${d.suffix}` : ''
          }`;
        });
      if (parts.length === 0) return;
      const hasPositive = deltas.some((d) => d.value > 0);
      const hasNegative = deltas.some((d) => d.value < 0);
      pushToast({
        text: parts.join(' · '),
        tone: hasPositive && !hasNegative ? 'positive' : hasNegative && !hasPositive ? 'negative' : 'gold',
      });
    },
    [pushToast]
  );

  const value = useMemo(() => ({ pushToast, pushDeltas }), [pushToast, pushDeltas]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-[92px] z-[60] flex flex-col items-center gap-1.5 px-3"
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`animate-toast-rise pointer-events-auto max-w-md w-full sm:w-auto px-3.5 py-2 rounded border shadow-[var(--shadow-imperial)] text-xs font-medium leading-snug ${TONE_CLASS[toast.tone]}`}
          >
            {toast.text}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    // Fallback an toàn nếu component dùng ngoài provider
    return {
      pushToast: () => undefined,
      pushDeltas: () => undefined,
    };
  }
  return ctx;
}
