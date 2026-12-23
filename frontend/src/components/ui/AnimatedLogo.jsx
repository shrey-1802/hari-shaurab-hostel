import React from 'react';
import logoImg from '../../assets/logo.png';

export const AnimatedLogo = ({
  size = 'hero', // 'small' | 'medium' | 'large' | 'hero'
  showText = false,
  className = '',
  animated = true,
}) => {
  const sizeConfig = {
    small: {
      img: 'w-16 h-16',
      card: 'p-2 rounded-2xl',
      ring: 'w-24 h-24',
    },
    medium: {
      img: 'w-24 h-24',
      card: 'p-3.5 rounded-2xl',
      ring: 'w-36 h-36',
    },
    large: {
      img: 'w-36 h-36',
      card: 'p-5 rounded-3xl',
      ring: 'w-48 h-48',
    },
    hero: {
      img: 'w-40 sm:w-52 h-auto max-h-52',
      card: 'p-5 sm:p-7 rounded-[28px] sm:rounded-[32px]',
      ring: 'w-64 sm:w-72 h-64 sm:h-72',
    },
  };

  const current = sizeConfig[size] || sizeConfig.hero;

  return (
    <div className={`flex flex-col items-center justify-center relative ${className}`}>
      {/* Subtle static radiant glow on desktop only (avoids mobile GPU blur repaints) */}
      {animated && (
        <div
          className="hidden sm:block absolute -inset-6 bg-gradient-to-r from-gold-300/35 via-amber-400/25 to-gold-500/30 rounded-full blur-2xl -z-10 opacity-70 pointer-events-none"
        />
      )}

      {/* Subtle gold ring on larger screens */}
      {animated && (size === 'hero' || size === 'large') && (
        <div
          className={`hidden sm:block absolute ${current.ring} rounded-full border border-dashed border-gold-400/45 pointer-events-none -z-10`}
          style={{ animation: 'logoSunburst 45s linear infinite' }}
        />
      )}

      {/* Crisp Logo Card — zero backdrop-blur repaint overhead on mobile */}
      <div
        className={`relative flex items-center justify-center bg-white shadow-soft-lg border-2 border-gold-200/90 transition-transform duration-200 lg:hover:scale-[1.03] ${current.card}`}
      >
        <img
          src={logoImg}
          alt="Hari-Saurabh Hostel Logo"
          decoding="async"
          className={`${current.img} object-contain select-none`}
        />

        {animated && (size === 'hero' || size === 'large') && (
          <div className="absolute top-2.5 right-2.5 w-3 h-3 bg-gradient-to-tr from-gold-400 to-amber-400 rounded-full" />
        )}
      </div>

      {/* Optional Subtext */}
      {showText && (
        <div className="text-center mt-4">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#4A4A4A] tracking-tight">
            HARI-SAURABH <span className="gold-gradient-text">HOSTEL</span>
          </h2>
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mt-0.5">
            Smart Administration System
          </p>
        </div>
      )}
    </div>
  );
};
