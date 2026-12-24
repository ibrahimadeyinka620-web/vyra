import { useState } from 'react';
import { Shirt } from 'lucide-react';

interface GarmentImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function GarmentImage({ src, alt, className = '', fallbackLabel }: GarmentImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F2EEF5] text-[#675B75] p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Shirt className="w-6 h-6 mb-2 text-[#3D1C5E]/50" strokeWidth={1.5} />
        <span className="text-xs leading-snug max-w-[14ch] truncate">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
