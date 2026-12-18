import { useState } from 'react';
import { Crown, User } from 'lucide-react';

interface PortraitFrameProps {
  src: string;
  alt: string;
  sizeClass?: string;
  isEmperor?: boolean;
  shape?: 'square' | 'circle';
  className?: string;
}

export function PortraitFrame({
  src,
  alt,
  sizeClass = 'w-14 h-14',
  isEmperor = false,
  shape = 'square',
  className = '',
}: PortraitFrameProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden ${
        shape === 'circle' ? 'rounded-full' : 'rounded-lg'
      } border ${
        isEmperor ? 'border-[#D4AF37]' : 'border-[#7A5C38]'
      } bg-[#231410] shrink-0 ${sizeClass} ${className}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-b from-[#3A1E16] to-[#1A0E0B] text-[#D4AF37]">
          {isEmperor ? <Crown className="w-6 h-6" /> : <User className="w-6 h-6" />}
        </div>
      )}
    </div>
  );
}
