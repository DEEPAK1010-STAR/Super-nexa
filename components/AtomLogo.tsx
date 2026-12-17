
import React from 'react';

interface AtomLogoProps {
  className?: string;
  size?: number;
}

export const AtomLogo: React.FC<AtomLogoProps> = ({ className = "w-full h-full", size }) => {
  const rawId = React.useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  const coreGlowId = `coreGlow-${uid}`;
  const beamGradientId = `beamGradient-${uid}`;
  const ultraGlowId = `ultraGlow-${uid}`;
  const frontProjectionId = `frontProjection-${uid}`;
  const rayGradientId = `rayGradient-${uid}`;

  return (
    <svg 
      className={`${className}`} 
      viewBox="0 0 24 24" 
      fill="none" 
      xmlns="http://www.w3.org/2000/svg"
      style={size ? { width: size, height: size } : {}}
    >
      <defs>
        <radialGradient id={coreGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="15%" stopColor="#93c5fd" />
          <stop offset="40%" stopColor="#3b82f6" />
          <stop offset="70%" stopColor="#1d4ed8" stopOpacity="0.6" />
          <stop offset="100%" stopColor="#1e3a8a" stopOpacity="0" />
        </radialGradient>
        
        <radialGradient id={beamGradientId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
        </radialGradient>

        <filter id={ultraGlowId} x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="2" result="blur" />
          <feComposite in="SourceGraphic" in2="blur" operator="over" />
        </filter>
        
        <filter id={frontProjectionId} x="-150%" y="-150%" width="400%" height="400%">
          <feGaussianBlur stdDeviation="6" result="blur" />
          <feColorMatrix in="blur" type="matrix" values="0 0 0 0 0.37 0 0 0 0 0.64 0 0 0 0 0.98 0 0 0 1.2 0" />
        </filter>

        <linearGradient id={rayGradientId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Extreme Front Projection Light (The "Emitting" effect) */}
      <circle cx="12" cy="12" r="11" fill={`url(#${coreGlowId})`} filter={`url(#${frontProjectionId})`} className="animate-pulse opacity-80" />

      {/* Intense Light Beams projecting forward and outward */}
      <g className="animate-[spin_12s_linear_infinite]">
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((angle) => (
          <rect 
            key={angle}
            x="11.8" 
            y="-2" 
            width="0.4" 
            height="14" 
            fill={`url(#${beamGradientId})`} 
            transform={`rotate(${angle} 12 12)`}
            className="opacity-60"
          />
        ))}
      </g>

      {/* Dynamic Light Rays */}
      <g className="animate-[spin_8s_linear_infinite_reverse]">
        {[45, 135, 225, 315].map((angle) => (
          <path
            key={angle}
            d="M12 12 L24 24"
            stroke={`url(#${rayGradientId})`}
            strokeWidth="0.2"
            transform={`rotate(${angle} 12 12)`}
            className="animate-pulse"
          />
        ))}
      </g>

      {/* Secondary Orbital Rings - More defined */}
      <g className="animate-[spin_25s_linear_infinite_reverse]">
        <circle cx="12" cy="12" r="9" stroke="#3b82f6" strokeWidth="0.05" strokeDasharray="0.5 2" className="opacity-40" />
        <circle cx="12" cy="12" r="7" stroke="#60a5fa" strokeWidth="0.05" strokeDasharray="1 3" className="opacity-50" />
      </g>

      {/* The Giant Core (The "Soul") - Larger and more intense */}
      <g filter={`url(#${ultraGlowId})`}>
        {/* Outer Halo */}
        <circle cx="12" cy="12" r="5.5" fill="#2563eb" className="opacity-30 animate-ping" />
        
        {/* Main Body */}
        <circle cx="12" cy="12" r="4.5" fill={`url(#${coreGlowId})`} className="animate-pulse" />
        
        {/* Intense Center Point - The "Eye" of the Soul */}
        <circle cx="12" cy="12" r="1.8" fill="#ffffff" className="shadow-[0_0_30px_#ffffff]" />
      </g>

      {/* Floating High-Energy Particles & Power Symbols */}
      <g className="animate-[spin_18s_linear_infinite]">
        {/* Music Symbol (Sonic Architect) */}
        <g transform="translate(19 5) scale(0.05)" className="opacity-60">
          <path d="M9 18V5l12-2v13" stroke="#ffffff" strokeWidth="2" fill="none" />
          <circle cx="6" cy="18" r="3" stroke="#ffffff" strokeWidth="2" fill="none" />
          <circle cx="18" cy="16" r="3" stroke="#ffffff" strokeWidth="2" fill="none" />
        </g>
        
        {/* Heart Symbol (Sentient Companion) */}
        <g transform="translate(5 19) scale(0.05)" className="opacity-60">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" fill="#60a5fa" />
        </g>
        
        {/* Star Symbol (Mentor/Advisor) */}
        <g transform="translate(12 3) scale(0.05)" className="opacity-80">
          <path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill="#ffffff" />
        </g>
        
        {/* Grid/Target Symbol (Strategist) */}
        <g transform="translate(3 12) scale(0.05)" className="opacity-60">
          <rect x="3" y="3" width="7" height="7" stroke="#93c5fd" strokeWidth="2" fill="none" />
          <rect x="14" y="3" width="7" height="7" stroke="#93c5fd" strokeWidth="2" fill="none" />
          <rect x="14" y="14" width="7" height="7" stroke="#93c5fd" strokeWidth="2" fill="none" />
          <rect x="3" y="14" width="7" height="7" stroke="#93c5fd" strokeWidth="2" fill="none" />
        </g>
      </g>
    </svg>
  );
};
