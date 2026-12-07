import { useState } from 'react';

interface BrandMarkProps {
  customLogoUrl?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

const DEFAULT_ALKAWTHAR_EMBLEM = './assets/aistudio/Al-Kawthar_University_Emblem_Refinement_b9067194.png';

export function BrandMark({ customLogoUrl, size = 'md' }: BrandMarkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dimension =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'lg'
        ? 'h-14 w-14'
        : size === 'xl'
          ? 'h-24 w-24'
          : 'h-10 w-10';

  const src = customLogoUrl || DEFAULT_ALKAWTHAR_EMBLEM;

  if (!imgFailed) {
    return (
      <img
        src={src}
        alt="Al-Kawthar University Professional Development Center Logo"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dimension} rounded-full bg-white object-contain p-0.5 border border-slate-200 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dimension} rounded-full bg-white text-[#0A192F] font-display font-bold flex items-center justify-center border border-slate-200 shrink-0 text-xs`}
    >
      AKU
    </div>
  );
}
