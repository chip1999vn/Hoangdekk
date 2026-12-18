import React, { useEffect, useRef } from 'react';

/**
 * Khung modal dùng chung cho toàn bộ Đế Vương Chi Lộ.
 *
 * Xử lý những việc mà 17 modal trước đây lặp lại (và thường làm thiếu):
 * - Khoá cuộn nền (`body.overflow`) khi modal mở, kể cả modal lồng nhau.
 * - Đưa focus vào phần tử đầu tiên và **giữ focus trong modal** (focus trap Tab/Shift+Tab).
 * - Đóng bằng `Esc` hoặc chạm nền mờ (chỉ khi truyền `onClose`).
 * - Trả focus về nơi cũ khi đóng, đánh dấu `role="dialog"` + `aria-modal` cho trình đọc màn hình.
 * - Chỉ modal trên cùng nhận `Esc`/`Tab`, để hộp xác nhận lồng trong modal không đóng cả hai.
 */
export interface ModalShellProps {
  children: React.ReactNode;
  /** Có truyền thì Esc / chạm nền sẽ gọi hàm này. Không truyền = modal bắt buộc. */
  onClose?: () => void;
  /** Tắt đóng khi chạm nền (vẫn giữ Esc nếu có onClose). */
  closeOnBackdrop?: boolean;
  /** Lớp Tailwind cho bề rộng, ví dụ "max-w-3xl". */
  maxWidth?: string;
  /** Lớp Tailwind cho chiều cao tối đa, ví dụ "max-h-[92vh]". */
  maxHeight?: string;
  /** Modal tối quan trọng (kết thúc tháng, kế vị) nằm trên các modal khác. */
  elevated?: boolean;
  /** id của tiêu đề bên trong, dùng cho aria-labelledby. */
  labelledBy?: string;
  /** Nhãn thay thế khi không có tiêu đề. */
  ariaLabel?: string;
  /** Lớp bổ sung cho khung panel. */
  className?: string;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled]):not([type="file"]):not([type="hidden"])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/** Thứ tự mở modal, dùng để biết lớp nào đang nằm trên cùng. */
const modalStack: symbol[] = [];

/**
 * Đếm số modal đang mở. Modal lồng nhau (xác nhận trên nền một modal khác) mà
 * mỗi lớp tự lưu/khôi phục `body.overflow` sẽ làm nền cuộn lại khi lớp trên
 * đóng trước — nên chỉ lớp ngoài cùng được khôi phục.
 */
let openModalCount = 0;
let overflowBeforeLock = '';

function lockBodyScroll() {
  if (openModalCount === 0) {
    overflowBeforeLock = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  openModalCount += 1;
}

function unlockBodyScroll() {
  openModalCount = Math.max(0, openModalCount - 1);
  if (openModalCount === 0) {
    document.body.style.overflow = overflowBeforeLock;
  }
}

function getFocusable(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (node) => node.offsetWidth > 0 || node.offsetHeight > 0 || node === document.activeElement
  );
}

export function ModalShell({
  children,
  onClose,
  closeOnBackdrop = true,
  maxWidth = 'max-w-3xl',
  maxHeight = 'max-h-[92vh]',
  elevated = false,
  labelledBy,
  ariaLabel,
  className = '',
}: ModalShellProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  /**
   * `onClose` thường được truyền dưới dạng arrow inline, đổi danh tính mỗi lần
   * cha render. Giữ trong ref để effect chỉ chạy đúng một lần khi mở — nếu không,
   * mỗi lần gõ phím trong ô nhập sẽ bị cướp focus về phần tử đầu modal.
   */
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const token = Symbol('modal');
    modalStack.push(token);

    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;

    // Focus phần tử đầu tiên để trình đọc màn hình đọc đúng ngữ cảnh modal.
    const initial = panel ? getFocusable(panel)[0] ?? panel : null;
    initial?.focus({ preventScroll: true });

    lockBodyScroll();

    const isTopmost = () => modalStack[modalStack.length - 1] === token;

    const handleKeyDown = (event: KeyboardEvent) => {
      // Modal bên dưới không phản ứng phím khi còn lớp trên.
      if (!isTopmost()) return;

      if (event.key === 'Escape' && onCloseRef.current) {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;

      const nodes = getFocusable(panel);
      if (nodes.length === 0) {
        event.preventDefault();
        return;
      }
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey && (active === first || !panel.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      const idx = modalStack.indexOf(token);
      if (idx !== -1) modalStack.splice(idx, 1);
      unlockBodyScroll();
      // Chỉ trả focus nếu phần tử gốc còn trong DOM (nút có thể đã bị gỡ).
      const target = restoreFocusRef.current;
      if (target && document.contains(target)) target.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 ${elevated ? 'z-50' : 'z-40'} bg-black/80 flex items-center justify-center p-3 sm:p-5`}
      onMouseDown={(event) => {
        if (!onClose || !closeOnBackdrop) return;
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : ariaLabel}
        tabIndex={-1}
        className={[
          'w-full flex flex-col rounded-lg border border-gold/60 bg-lacquer shadow-2xl overflow-hidden',
          'focus:outline-none',
          maxWidth,
          maxHeight,
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {children}
      </div>
    </div>
  );
}

/** Khung chờ khi modal được tải theo nhu cầu (code-splitting). */
export function ModalFallback({ label = 'Đang mở sổ sách…' }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-40 bg-black/70 flex items-center justify-center p-4">
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-2.5 rounded border border-gold/40 bg-lacquer px-4 py-3 text-xs text-muted"
      >
        <span className="h-3 w-3 rounded-full border-2 border-gold/40 border-t-gold-bright animate-spin" />
        <span>{label}</span>
      </div>
    </div>
  );
}
