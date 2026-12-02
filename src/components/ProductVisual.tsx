import { useEffect, useState } from 'react';
import type { CatalogueItem } from '../types/store';

interface ProductVisualProps {
  imageUrl?: string;
  artworkKey?: string;
  name: string;
  className?: string;
}

export function ProductVisual({
  imageUrl,
  artworkKey = '',
  name,
  className = 'w-full h-full object-cover',
}: ProductVisualProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl]);

  if (imageUrl && !imgError) {
    return (
      <img
        src={imageUrl}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={className}
      />
    );
  }

  return <StudioProductPlate artworkKey={artworkKey} name={name} />;
}

function StudioProductPlate({ artworkKey, name }: { artworkKey: string; name: string }) {
  const key = artworkKey.toLowerCase();

  return (
    <div
      className="w-full h-full bg-gradient-to-br from-[#F4F5F7] via-[#ECEEF2] to-[#E3E6EC] flex items-center justify-center relative overflow-hidden select-none"
      role="img"
      aria-label={name}
    >
      <div
        className="absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            'radial-gradient(circle at 25% 20%, rgba(255,255,255,0.9), transparent 60%)',
        }}
      />

      {key === 'belt' && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 drop-shadow-md">
          <ellipse cx="120" cy="148" rx="78" ry="10" fill="rgba(30,30,36,0.12)" />
          <path
            d="M44 92 C44 62, 196 62, 196 92 C196 122, 44 122, 44 92 Z"
            fill="none"
            stroke="#2B1F1A"
            strokeWidth="20"
          />
          <path
            d="M44 92 C44 62, 196 62, 196 92"
            fill="none"
            stroke="#46332B"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <rect x="100" y="96" width="42" height="28" rx="4" fill="#C4C7CE" stroke="#7E838F" strokeWidth="2.5" />
          <rect x="108" y="103" width="26" height="14" rx="2" fill="#ECEEF2" />
          <rect x="118" y="96" width="5" height="28" fill="#8D929E" />
          <circle cx="72" cy="110" r="2.2" fill="#ECEEF2" />
          <circle cx="82" cy="112" r="2.2" fill="#ECEEF2" />
          <circle cx="92" cy="113" r="2.2" fill="#ECEEF2" />
        </svg>
      )}

      {key === 'denim' && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 drop-shadow-md">
          <ellipse cx="120" cy="158" rx="64" ry="8" fill="rgba(30,30,36,0.1)" />
          <path d="M84 26 L156 26 L166 148 L130 148 L120 76 L110 148 L74 148 Z" fill="#1F3047" />
          <path d="M84 26 L156 26 L158 38 L82 38 Z" fill="#172437" />
          <line x1="120" y1="38" x2="120" y2="74" stroke="#6F86A6" strokeWidth="1.5" strokeDasharray="3 2" />
          <path d="M86 44 Q98 54 102 42" fill="none" stroke="#6F86A6" strokeWidth="1.5" />
          <path d="M154 44 Q142 54 138 42" fill="none" stroke="#6F86A6" strokeWidth="1.5" />
          <circle cx="120" cy="32" r="2.5" fill="#B89B5E" />
          <rect x="74" y="142" width="36" height="6" fill="#2A405E" />
          <rect x="130" y="142" width="36" height="6" fill="#2A405E" />
        </svg>
      )}

      {key === 'socks' && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 drop-shadow-md">
          <ellipse cx="120" cy="154" rx="70" ry="8" fill="rgba(30,30,36,0.1)" />
          <g transform="translate(-26, 4)">
            <path d="M88 32 L114 32 L114 106 L142 126 C148 131 144 142 134 142 L94 142 C88 142 86 135 86 126 Z" fill="#2B2E36" />
            <rect x="88" y="32" width="26" height="14" fill="#1E2026" />
          </g>
          <g transform="translate(8, -2)">
            <path d="M88 32 L114 32 L114 106 L142 126 C148 131 144 142 134 142 L94 142 C88 142 86 135 86 126 Z" fill="#1E2B3E" />
            <rect x="88" y="32" width="26" height="14" fill="#141E2D" />
          </g>
          <g transform="translate(42, 6)">
            <path d="M88 32 L114 32 L114 106 L142 126 C148 131 144 142 134 142 L94 142 C88 142 86 135 86 126 Z" fill="#73191F" />
            <rect x="88" y="32" width="26" height="14" fill="#521015" />
          </g>
        </svg>
      )}

      {key === 'parfum' && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 drop-shadow-md">
          <ellipse cx="120" cy="154" rx="48" ry="8" fill="rgba(30,30,36,0.14)" />
          <rect x="104" y="28" width="32" height="22" rx="2" fill="#1E1E24" />
          <rect x="110" y="50" width="20" height="8" fill="#B5985A" />
          <rect x="78" y="58" width="84" height="92" rx="6" fill="#FFFFFF" fillOpacity="0.72" stroke="#D1D5DB" strokeWidth="2" />
          <rect x="84" y="66" width="72" height="76" rx="3" fill="#B8823A" fillOpacity="0.32" />
          <rect x="92" y="80" width="56" height="46" rx="1" fill="#FFFFFF" stroke="#1E1E24" strokeWidth="1" />
          <text x="120" y="99" textAnchor="middle" fontSize="8" fontWeight="700" letterSpacing="1.5" fill="#1E1E24">
            MODERN
          </text>
          <text x="120" y="110" textAnchor="middle" fontSize="6.5" fontWeight="600" letterSpacing="1" fill="#8B1E24">
            OUD NOIR
          </text>
          <text x="120" y="120" textAnchor="middle" fontSize="5" fill="#6C757D">
            100 ML EDP
          </text>
        </svg>
      )}

      {key === 'chinos' && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 drop-shadow-md">
          <ellipse cx="120" cy="158" rx="60" ry="8" fill="rgba(30,30,36,0.1)" />
          <path d="M84 26 L156 26 L164 148 L130 148 L120 74 L110 148 L76 148 Z" fill="#C9B99B" />
          <path d="M84 26 L156 26 L158 37 L82 37 Z" fill="#B8A788" />
          <line x1="98" y1="42" x2="92" y2="146" stroke="#B3A283" strokeWidth="1.2" />
          <line x1="142" y1="42" x2="148" y2="146" stroke="#B3A283" strokeWidth="1.2" />
        </svg>
      )}

      {key === 'shirting_white' && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 drop-shadow-md">
          <ellipse cx="120" cy="152" rx="70" ry="8" fill="rgba(30,30,36,0.1)" />
          <rect x="64" y="34" width="112" height="114" rx="4" fill="#FFFFFF" stroke="#D7DBE2" strokeWidth="1.5" />
          <path d="M86 34 L120 62 L154 34" fill="#F8F9FA" stroke="#D7DBE2" strokeWidth="1.5" />
          <path d="M90 34 L120 56 L150 34" fill="none" stroke="#CBD2DC" strokeWidth="1.5" />
          <circle cx="120" cy="76" r="2.5" fill="#CBD2DC" />
          <circle cx="120" cy="98" r="2.5" fill="#CBD2DC" />
          <circle cx="120" cy="120" r="2.5" fill="#CBD2DC" />
        </svg>
      )}

      {!['belt', 'denim', 'socks', 'parfum', 'chinos', 'shirting_white'].includes(key) && (
        <svg viewBox="0 0 240 180" className="w-4/5 h-4/5 drop-shadow-md">
          <rect x="52" y="34" width="136" height="112" rx="6" fill="#FFFFFF" stroke="#D6D9E0" strokeWidth="1.5" />
          <rect x="64" y="46" width="112" height="88" rx="3" fill="#F8F9FA" stroke="#E4E7ED" strokeWidth="1" />
          <path d="M92 68 L120 52 L148 68 L142 122 L98 122 Z" fill="#1E1E24" opacity="0.88" />
          <path d="M112 56 L120 74 L128 56" fill="#8B1E24" />
        </svg>
      )}
    </div>
  );
}

export function FabricSwatchVisual({ item }: { item: CatalogueItem }) {
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
  }, [item.imageUrl]);

  if (item.imageUrl && !imgErr) {
    return (
      <img
        src={item.imageUrl}
        alt={item.title}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgErr(true)}
        className="w-full h-full object-cover"
      />
    );
  }

  const patternStyles: Record<CatalogueItem['patternType'], string> = {
    solid: 'none',
    pinstripe:
      'repeating-linear-gradient(90deg, transparent, transparent 14px, rgba(255,255,255,0.22) 14px, rgba(255,255,255,0.22) 15px)',
    herringbone:
      'repeating-linear-gradient(45deg, rgba(255,255,255,0.08) 0px, rgba(255,255,255,0.08) 4px, transparent 4px, transparent 8px), repeating-linear-gradient(-45deg, rgba(0,0,0,0.08) 0px, rgba(0,0,0,0.08) 4px, transparent 4px, transparent 8px)',
    check:
      'repeating-linear-gradient(90deg, transparent, transparent 22px, rgba(255,255,255,0.18) 22px, rgba(255,255,255,0.18) 23px), repeating-linear-gradient(0deg, transparent, transparent 22px, rgba(255,255,255,0.18) 22px, rgba(255,255,255,0.18) 23px)',
    twill:
      'repeating-linear-gradient(135deg, rgba(255,255,255,0.09) 0px, rgba(255,255,255,0.09) 2px, transparent 2px, transparent 5px)',
    oxford:
      'radial-gradient(rgba(30,30,36,0.08) 1px, transparent 1px)',
  };

  return (
    <div
      className="w-full h-full relative flex items-end p-5"
      style={{
        backgroundColor: item.colorHex || '#1E1E24',
        backgroundImage: patternStyles[item.patternType] || 'none',
        backgroundSize: item.patternType === 'oxford' ? '6px 6px' : undefined,
      }}
    >
      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-white/10" />
      <div className="relative z-10 text-xs font-mono uppercase tracking-widest text-white/90 bg-black/45 px-2.5 py-1">
        {item.code}
      </div>
    </div>
  );
}
