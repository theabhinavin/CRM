import React, { useState } from 'react';
import type { Product } from '../types';

interface Props {
  product: Product;
  className?: string;
}

export const ProductMedia: React.FC<Props> = ({ product, className = 'aspect-[4/3]' }) => {
  const [failed, setFailed] = useState(false);

  if (product.imageUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-white ${className}`}>
        <img
          src={product.imageUrl}
          alt={`${product.model} — ${product.name}`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-contain p-1 transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden bg-[#F1F3F6] border-b border-slate-200 ${className}`}
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(15,20,28,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,20,28,0.04) 1px, transparent 1px)',
        backgroundSize: '20px 20px',
      }}
    >
      <svg
        viewBox="0 0 240 160"
        className="h-28 w-44 text-[#1C2431]"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        aria-label={`${product.model} technical schematic`}
      >
        {product.schematicKey === 'hoist' && (
          <>
            <rect x="85" y="14" width="22" height="132" stroke="#475569" />
            {[28, 46, 64, 82, 100, 118, 134].map((y) => (
              <path key={y} d={`M85 ${y} L107 ${y + 12} M107 ${y} L85 ${y + 12}`} stroke="#94A3B8" strokeWidth="1" />
            ))}
            <rect x="107" y="54" width="52" height="44" fill="#C8102E" fillOpacity="0.12" stroke="#C8102E" strokeWidth="2" />
            <line x1="120" y1="54" x2="120" y2="98" stroke="#C8102E" strokeDasharray="3 3" />
            <line x1="145" y1="54" x2="145" y2="98" stroke="#C8102E" strokeDasharray="3 3" />
            <line x1="52" y1="146" x2="190" y2="146" stroke="#1C2431" strokeWidth="2" />
            <text x="16" y="138" fontSize="9" fill="#64748B" fontFamily="JetBrains Mono">MAX 100M</text>
          </>
        )}
        {product.schematicKey === 'spiral' && (
          <>
            <rect x="48" y="88" width="144" height="50" fill="#FFFFFF" stroke="#1C2431" strokeWidth="1.8" />
            <circle cx="96" cy="70" r="24" stroke="#C8102E" strokeWidth="2" fill="#C8102E" fillOpacity="0.08" />
            <circle cx="144" cy="70" r="14" stroke="#475569" strokeWidth="1.5" />
            <path d="M72 48 C 110 22, 152 22, 178 48" stroke="#C8102E" strokeWidth="2" strokeDasharray="4 3" />
            <circle cx="62" cy="138" r="7" fill="#1C2431" />
            <circle cx="178" cy="138" r="7" fill="#1C2431" />
            <text x="22" y="28" fontSize="9" fill="#64748B" fontFamily="JetBrains Mono">360° SPIRAL</text>
          </>
        )}
        {product.schematicKey === 'stirrup' && (
          <>
            <rect x="42" y="76" width="156" height="56" fill="#FFFFFF" stroke="#1C2431" strokeWidth="1.8" />
            <rect x="86" y="42" width="54" height="24" rx="2" stroke="#C8102E" strokeWidth="2" fill="#C8102E" fillOpacity="0.1" />
            <circle cx="164" cy="66" r="12" stroke="#1C2431" strokeWidth="1.8" />
            <circle cx="164" cy="66" r="3" fill="#C8102E" />
            <line x1="56" y1="132" x2="56" y2="144" stroke="#1C2431" strokeWidth="3" />
            <line x1="184" y1="132" x2="184" y2="144" stroke="#1C2431" strokeWidth="3" />
            <text x="22" y="28" fontSize="9" fill="#64748B" fontFamily="JetBrains Mono">PLC 3-ANGLE</text>
          </>
        )}
        {(product.schematicKey === 'straightener' || !product.schematicKey) && (
          <>
            <rect x="44" y="64" width="152" height="68" fill="#FFFFFF" stroke="#1C2431" strokeWidth="1.8" />
            {[74, 98, 122, 146, 170].map((x, idx) => (
              <circle
                key={x}
                cx={x}
                cy={idx % 2 === 0 ? 84 : 102}
                r="7"
                stroke="#C8102E"
                strokeWidth="1.6"
                fill="#C8102E"
                fillOpacity="0.1"
              />
            ))}
            <line x1="16" y1="93" x2="224" y2="93" stroke="#1C2431" strokeWidth="2" />
            <text x="22" y="28" fontSize="9" fill="#64748B" fontFamily="JetBrains Mono">25 M/MIN</text>
          </>
        )}
      </svg>
      <div className="mt-1 text-[11px] font-medium text-slate-500 tracking-wide">
        Official photo pending upload · Technical CAD Schematic
      </div>
    </div>
  );
};
