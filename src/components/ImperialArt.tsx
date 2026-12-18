
export function ImperialTitleLockup() {
  return (
    <div className="select-none">
      <div className="flex items-center gap-3 mb-2">
        <span className="text-xs tracking-[0.28em] text-[#D4AF37] uppercase font-medium">
          Lịch Sử Mô Phỏng · 帝王之路
        </span>
      </div>
      <svg
        viewBox="0 0 460 110"
        className="w-full max-w-[440px] h-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.75)]"
        role="img"
        aria-label="Đế Vương Chi Lộ"
      >
        <defs>
          <linearGradient id="goldLeaf" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#FFF2C2" />
            <stop offset="50%" stopColor="#D4AF37" />
            <stop offset="100%" stopColor="#9C7322" />
          </linearGradient>
        </defs>
        <text
          x="4"
          y="62"
          fill="url(#goldLeaf)"
          fontFamily="'Noto Serif', 'Cinzel', Georgia, serif"
          fontWeight="700"
          fontSize="44"
          letterSpacing="2"
        >
          ĐẾ VƯƠNG CHI LỘ
        </text>
        <line x1="4" y1="78" x2="340" y2="78" stroke="#D4AF37" strokeOpacity="0.45" strokeWidth="1.2" />
        <text
          x="4"
          y="99"
          fill="#E8D8B8"
          fontFamily="'Plus Jakarta Sans', sans-serif"
          fontSize="13.5"
          letterSpacing="1.2"
          opacity="0.9"
        >
          Triều đình · Hậu cung · Bách quan · Xã tắc thiên thu
        </text>
        {/* Cinnabar Imperial Seal Stamp */}
        <g transform="translate(384, 24)">
          <rect x="0" y="0" width="54" height="54" rx="4" fill="#A9241B" stroke="#D4AF37" strokeWidth="1.2" />
          <rect x="4" y="4" width="46" height="46" rx="2" fill="none" stroke="#F4EAD5" strokeOpacity="0.45" strokeWidth="0.8" />
          <text
            x="27"
            y="24"
            textAnchor="middle"
            fill="#F4EAD5"
            fontFamily="'Noto Serif', serif"
            fontSize="14"
            fontWeight="700"
          >
            帝王
          </text>
          <text
            x="27"
            y="43"
            textAnchor="middle"
            fill="#F4EAD5"
            fontFamily="'Noto Serif', serif"
            fontSize="14"
            fontWeight="700"
          >
            之路
          </text>
        </g>
      </svg>
    </div>
  );
}

export function DeskArtifactScrollSvg({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect x="10" y="18" width="44" height="28" rx="3" fill="#E8C66B" stroke="#7A5616" strokeWidth="2" />
      <rect x="6" y="15" width="7" height="34" rx="3" fill="#5A2818" stroke="#D4AF37" strokeWidth="1.5" />
      <rect x="51" y="15" width="7" height="34" rx="3" fill="#5A2818" stroke="#D4AF37" strokeWidth="1.5" />
      <path d="M22 25h20M22 32h20M22 39h13" stroke="#6E3B16" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="44" cy="40" r="4" fill="#B91C1C" />
    </svg>
  );
}

export function DeskArtifactRosterSvg({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect x="14" y="12" width="36" height="42" rx="3" fill="#C99E32" stroke="#5A3E11" strokeWidth="2" />
      <rect x="14" y="12" width="7" height="42" fill="#4B2017" />
      <rect x="27" y="19" width="16" height="22" rx="1.5" fill="#F6E9CE" stroke="#7A5616" strokeWidth="1.2" />
      <path d="M31 25h8M31 30h8M31 35h5" stroke="#5A2818" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function DeskArtifactJadeSealSvg({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect x="14" y="34" width="36" height="18" rx="2.5" fill="#58A878" stroke="#23573A" strokeWidth="2" />
      <path d="M22 34c0-10 4-16 10-16s10 6 10 16" fill="#73C692" stroke="#23573A" strokeWidth="2" />
      <circle cx="32" cy="24" r="3" fill="#DDF6E4" opacity="0.7" />
      <rect x="18" y="47" width="28" height="3" fill="#B91C1C" opacity="0.85" />
    </svg>
  );
}

export function DeskArtifactTreasuryKeySvg({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="22" cy="26" r="11" fill="none" stroke="#EAB308" strokeWidth="4" />
      <circle cx="22" cy="26" r="4" fill="#D4AF37" />
      <path d="M32 30l20 14M44 38l-4 6M50 42l-4 6" stroke="#EAB308" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function DeskArtifactChronicleSvg({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path d="M12 16h18v34H12a3 3 0 01-3-3V19a3 3 0 013-3z" fill="#7C1D1D" stroke="#D4AF37" strokeWidth="1.8" />
      <path d="M34 16h18a3 3 0 013 3v28a3 3 0 01-3 3H34V16z" fill="#F4EAD5" stroke="#856333" strokeWidth="1.8" />
      <path d="M39 24h10M39 30h10M39 36h7" stroke="#5C3B24" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function DragonMedallionCrestSvg({ className = 'w-full h-full' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="medallionGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF4C8" />
          <stop offset="45%" stopColor="#E5B94C" />
          <stop offset="100%" stopColor="#9A6F1C" />
        </linearGradient>
      </defs>
      {/* Outer ornate ring */}
      <circle cx="60" cy="60" r="55" fill="none" stroke="url(#medallionGold)" strokeWidth="2.5" strokeDasharray="6 3" opacity="0.85" />
      {/* Upper dragon cloud crest */}
      <path
        d="M26 30 C34 14, 52 10, 60 12 C68 10, 86 14, 94 30 C84 22, 72 20, 60 22 C48 20, 36 22, 26 30 Z"
        fill="url(#medallionGold)"
        opacity="0.95"
      />
      <circle cx="60" cy="15" r="4" fill="#FFF3C4" />
      {/* Bottom cloud flourish */}
      <path
        d="M36 98 C45 106, 75 106, 84 98 C74 101, 46 101, 36 98 Z"
        fill="url(#medallionGold)"
        opacity="0.8"
      />
    </svg>
  );
}

