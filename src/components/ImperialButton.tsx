import React from 'react';
import { imperialAudio } from '../utils/audio';

export type ImperialButtonVariant = 'gold' | 'crimson' | 'jade' | 'ghost' | 'parchment';
export type ImperialButtonSize = 'sm' | 'md' | 'lg';

export interface ImperialButtonCost {
  /** Số Tinh lực tiêu hao (hiện chip ⚡n) */
  ap?: number;
  /** Số lượng bạc tiêu hao (hiện chip số lượng) */
  silver?: number;
  /** Số thạch lương tiêu hao */
  grain?: number;
}

export interface ImperialButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: ImperialButtonVariant;
  size?: ImperialButtonSize;
  /** Nhãn chính của nút */
  children: React.ReactNode;
  /** Dòng phụ nhỏ dưới nhãn (mô tả ngắn) */
  hint?: React.ReactNode;
  /** Icon hiển thị bên trái nhãn */
  icon?: React.ReactNode;
  /** Icon hiển thị bên phải (ví dụ mũi tên) */
  trailing?: React.ReactNode;
  /** Chi phí hiển thị ngay trên nút */
  cost?: ImperialButtonCost;
  /** Lý do nút bị vô hiệu hoá — hiện trong tooltip + dòng chú thích */
  disabledReason?: string;
  /** Căn nội dung: trái (mặc định) hay giữa */
  align?: 'left' | 'center';
  /** Bật hiệu ứng nhịp thở (dùng cho hành động quan trọng) */
  breathing?: boolean;
  /** Bật hiệu ứng đóng dấu khi bấm */
  stampOnClick?: boolean;
  /** Kéo nút rộng hết khung chứa */
  fullWidth?: boolean;
}

const VARIANT_CLASS: Record<ImperialButtonVariant, string> = {
  gold: [
    'border-gold/70 bg-gradient-to-b from-[#2E1B11] to-lacquer',
    'text-gold-pale',
    'hover:border-gold-bright hover:shadow-[var(--shadow-gold-glow)]',
  ].join(' '),
  crimson: [
    'border-gold/80 bg-gradient-to-r from-crimson/95 to-[#531313]/95',
    'text-gold-pale',
    'hover:from-crimson-bright hover:to-[#631717] hover:border-gold-bright',
    'shadow-[0_8px_24px_rgba(0,0,0,0.45)]',
  ].join(' '),
  jade: [
    'border-jade/70 bg-gradient-to-b from-[#16382A] to-[#0F2419]',
    'text-[#ECFDF5]',
    'hover:border-jade-light hover:shadow-[0_6px_20px_rgba(52,211,153,0.22)]',
  ].join(' '),
  ghost: [
    'border-bronze/60 bg-lacquer-ink/70',
    'text-parchment',
    'hover:border-gold/70 hover:bg-[#231510]',
  ].join(' '),
  // Dùng cho nút nằm trên mặt giấy tấu (nền sáng) trong Thiết Triều.
  parchment: [
    'border-[#8E6A3A]/60 bg-[#FAF2E1]',
    'text-[#1D110E]',
    'hover:border-crimson hover:bg-[#FFF9ED]',
  ].join(' '),
};

/** Màu dòng chú thích phụ — nền giấy sáng cần chữ đậm hơn. */
const HINT_CLASS: Record<ImperialButtonVariant, string> = {
  gold: 'text-muted',
  crimson: 'text-muted',
  jade: 'text-muted',
  ghost: 'text-muted',
  parchment: 'text-[#4E3422]',
};

const SIZE_CLASS: Record<ImperialButtonSize, string> = {
  sm: 'min-h-[44px] px-3 py-1.5 text-xs gap-1.5',
  md: 'min-h-[46px] px-4 py-2 text-sm gap-2',
  lg: 'min-h-[54px] px-5 py-3 text-base gap-2.5',
};

const ICON_SIZE: Record<ImperialButtonSize, string> = {
  sm: 'w-4 h-4',
  md: 'w-4 h-4',
  lg: 'w-5 h-5',
};

function CostChip({ cost }: { cost: ImperialButtonCost }) {
  const chips: React.ReactNode[] = [];
  if (typeof cost.ap === 'number' && cost.ap > 0) {
    chips.push(
      <span
        key="ap"
        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm border border-[#60A5FA]/45 bg-[#0F2033] text-xs font-mono-num font-bold text-[#BFDBFE] leading-none"
      >
        ⚡{cost.ap}
      </span>
    );
  }
  if (typeof cost.silver === 'number' && cost.silver > 0) {
    chips.push(
      <span
        key="silver"
        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm border border-gold/40 bg-[#2A1B0C] text-xs font-mono-num font-bold text-gold-bright leading-none"
      >
        {cost.silver.toLocaleString('vi-VN')} lượng
      </span>
    );
  }
  if (typeof cost.grain === 'number' && cost.grain > 0) {
    chips.push(
      <span
        key="grain"
        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm border border-[#A3E635]/35 bg-[#1A2410] text-xs font-mono-num font-bold text-[#D9F99D] leading-none"
      >
        {cost.grain.toLocaleString('vi-VN')} thạch
      </span>
    );
  }
  if (chips.length === 0) return null;
  return <span className="inline-flex flex-wrap items-center gap-1 shrink-0">{chips}</span>;
}

/**
 * Nút dùng chung cho toàn bộ giao diện Đế Vương Chi Lộ.
 * Màu sắc lấy từ token @theme (gold, lacquer, jade, crimson...) trong index.css.
 */
export function ImperialButton({
  variant = 'gold',
  size = 'md',
  children,
  hint,
  icon,
  trailing,
  cost,
  disabledReason,
  align = 'left',
  breathing = false,
  stampOnClick = false,
  fullWidth = false,
  className = '',
  disabled,
  onClick,
  ...rest
}: ImperialButtonProps) {
  const isDisabled = Boolean(disabled);
  const iconClass = ICON_SIZE[size];

  return (
    <button
      type="button"
      {...rest}
      disabled={isDisabled}
      title={isDisabled && disabledReason ? disabledReason : rest.title}
      aria-disabled={isDisabled}
      onClick={(event) => {
        if (isDisabled) return;
        if (stampOnClick) imperialAudio.playSealStamp();
        onClick?.(event);
      }}
      className={[
        'relative rounded border transition-all duration-150',
        'active:scale-[0.97]',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-bright/80',
        'disabled:cursor-not-allowed disabled:opacity-45 disabled:saturate-0',
        SIZE_CLASS[size],
        VARIANT_CLASS[variant],
        align === 'center' ? 'flex flex-col items-center justify-center text-center' : 'flex items-center justify-between text-left',
        fullWidth ? 'w-full' : '',
        breathing && !isDisabled ? 'animate-imperial-breathe' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span
        className={`flex min-w-0 ${
          align === 'center' ? 'flex-col items-center' : 'flex-1 items-center gap-2'
        }`}
      >
        {icon && <span className={`shrink-0 ${iconClass}`}>{icon}</span>}
        <span className="min-w-0">
          <span className="block font-display font-semibold leading-tight">{children}</span>
          {/* Nút bị vô hiệu hoá không nhận focus, nên lý do phải hiện thành chữ
              thay vì chỉ nằm trong tooltip/sr-only. */}
          {isDisabled && disabledReason ? (
            <span className="mt-0.5 block text-xs font-normal leading-snug text-warning/90">
              {disabledReason}
            </span>
          ) : (
            hint && (
              <span className={`mt-0.5 block text-xs font-normal leading-snug ${HINT_CLASS[variant]}`}>
                {hint}
              </span>
            )
          )}
        </span>
      </span>

      <span className="flex shrink-0 items-center gap-1.5">
        {cost && <CostChip cost={cost} />}
        {trailing}
      </span>

    </button>
  );
}
