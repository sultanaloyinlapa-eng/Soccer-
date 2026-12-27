import React from 'react';
import { ClubCrest, ClubKit, PlayerAvatarConfig } from '../types/game';

interface CrestProps {
  crest: ClubCrest;
  size?: number;
  className?: string;
}

export const ClubCrestSvg: React.FC<CrestProps> = ({ crest, size = 48, className = '' }) => {
  const uid = React.useId().replace(/:/g, '');
  const { shape, primary, secondary, accent, initials, founded, stars, stripeStyle } = crest;

  const renderShapePath = () => {
    if (shape === 'circle') {
      return 'M 50 12 A 38 38 0 1 1 49.99 12 Z';
    }
    if (shape === 'diamond') {
      return 'M 50 8 L 88 50 L 50 92 L 12 50 Z';
    }
    // shield or laurel
    return 'M 18 16 L 50 10 L 82 16 L 82 52 C 82 72 50 90 50 90 C 50 90 18 72 18 52 Z';
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`shrink-0 ${className}`}
      aria-label={`${initials} club crest`}
    >
      <defs>
        <clipPath id={`clip-${uid}`}>
          <path d={renderShapePath()} />
        </clipPath>
        <linearGradient id={`sheen-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.28" />
          <stop offset="48%" stopColor="#FFFFFF" stopOpacity="0.02" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.25" />
        </linearGradient>
      </defs>

      {/* Stars above crest */}
      {stars > 0 && (
        <g fill={accent}>
          {Array.from({ length: Math.min(3, stars) }).map((_, idx) => {
            const offset = (idx - (Math.min(3, stars) - 1) / 2) * 14;
            const cx = 50 + offset;
            const cy = 6;
            return (
              <polygon
                key={idx}
                points={`${cx},${cy - 4} ${cx + 1.3},${cy - 1} ${cx + 4.5},${cy - 1} ${cx + 2},${cy + 1} ${cx + 2.8},${cy + 4} ${cx},${cy + 2.2} ${cx - 2.8},${cy + 4} ${cx - 2},${cy + 1} ${cx - 4.5},${cy - 1} ${cx - 1.3},${cy - 1}`}
              />
            );
          })}
        </g>
      )}

      {/* Laurel Wreath option */}
      {shape === 'laurel' && (
        <g stroke={accent} strokeWidth="2.5" fill="none" strokeLinecap="round" opacity="0.9">
          <path d="M 14 64 C 8 48 10 30 20 18" />
          <path d="M 86 64 C 92 48 90 30 80 18" />
          <path d="M 12 50 L 18 46 M 11 38 L 17 36 M 14 27 L 20 27" />
          <path d="M 88 50 L 82 46 M 89 38 L 83 36 M 86 27 L 80 27" />
        </g>
      )}

      {/* Crest Body */}
      <g clipPath={`url(#clip-${uid})`}>
        <rect x="0" y="0" width="100" height="100" fill={primary} />
        {stripeStyle === 'vertical' && (
          <g fill={secondary}>
            <rect x="24" y="0" width="10" height="100" />
            <rect x="45" y="0" width="10" height="100" />
            <rect x="66" y="0" width="10" height="100" />
          </g>
        )}
        {stripeStyle === 'halves' && <rect x="50" y="0" width="50" height="100" fill={secondary} />}
        {stripeStyle === 'diagonal' && (
          <polygon points="0,78 78,0 100,0 100,22 22,100 0,100" fill={secondary} />
        )}
        <rect x="0" y="0" width="100" height="100" fill={`url(#sheen-${uid})`} />
        {/* Center Banner Ribbon */}
        <rect x="10" y="39" width="80" height="22" fill="#0B0F17" fillOpacity="0.82" />
        <line x1="10" y1="39" x2="90" y2="39" stroke={accent} strokeWidth="1.5" />
        <line x1="10" y1="61" x2="90" y2="61" stroke={accent} strokeWidth="1.5" />
      </g>

      {/* Metallic Border */}
      <path d={renderShapePath()} fill="none" stroke={accent} strokeWidth="3.5" />
      <path d={renderShapePath()} fill="none" stroke="#FFFFFF" strokeOpacity="0.3" strokeWidth="1" />

      {/* Initials & Founding Year */}
      <text
        x="50"
        y="54.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize={initials.length > 3 ? '14' : '17'}
        fontWeight="800"
        fontFamily="Barlow Condensed, sans-serif"
        letterSpacing="1"
      >
        {initials}
      </text>
      <text
        x="50"
        y="74"
        textAnchor="middle"
        fill="#FFFFFF"
        fillOpacity="0.9"
        fontSize="8.5"
        fontWeight="700"
        fontFamily="JetBrains Mono, monospace"
      >
        {founded}
      </text>
    </svg>
  );
};

interface KitProps {
  kit: ClubKit;
  size?: number;
  sponsorText?: string;
  number?: number;
}

export const ClubKitSvg: React.FC<KitProps> = ({ kit, size = 96, sponsorText = 'APEX', number }) => {
  const uid = React.useId().replace(/:/g, '');
  const jerseyPath =
    'M 32 14 L 41 11 C 45 18 55 18 59 11 L 68 14 L 90 28 L 82 47 L 72 41 L 72 88 L 28 88 L 28 41 L 18 47 L 10 28 Z';

  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className="shrink-0" aria-label="Club Jersey">
      <defs>
        <clipPath id={`kit-clip-${uid}`}>
          <path d={jerseyPath} />
        </clipPath>
        <linearGradient id={`kit-shade-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#kit-clip-${uid})`}>
        <rect x="0" y="0" width="100" height="100" fill={kit.primary} />
        {kit.pattern === 'stripes' && (
          <g fill={kit.secondary}>
            <rect x="30" y="0" width="8" height="100" />
            <rect x="46" y="0" width="8" height="100" />
            <rect x="62" y="0" width="8" height="100" />
          </g>
        )}
        {kit.pattern === 'hoops' && (
          <g fill={kit.secondary}>
            <rect x="0" y="25" width="100" height="10" />
            <rect x="0" y="45" width="100" height="10" />
            <rect x="0" y="65" width="100" height="10" />
          </g>
        )}
        {kit.pattern === 'sash' && (
          <polygon points="18,12 36,12 84,88 66,88" fill={kit.secondary} />
        )}
        {kit.pattern === 'half' && <rect x="50" y="0" width="50" height="100" fill={kit.secondary} />}
        {kit.pattern === 'chevron' && (
          <polygon points="24,32 50,52 76,32 76,45 50,65 24,45" fill={kit.secondary} />
        )}
        {kit.pattern === 'retro' && (
          <g fill={kit.secondary} opacity="0.85">
            <rect x="26" y="10" width="48" height="18" />
            <rect x="0" y="34" width="100" height="4" fill={kit.accent} />
          </g>
        )}
        <rect x="0" y="0" width="100" height="100" fill={`url(#kit-shade-${uid})`} />
        {/* Sleeve Cuffs */}
        <path d="M 10 28 L 18 47 L 22 44 L 14 26 Z" fill={kit.accent} />
        <path d="M 90 28 L 82 47 L 78 44 L 86 26 Z" fill={kit.accent} />
      </g>

      {/* Collar & Outline */}
      <path d="M 41 11 C 45 20 55 20 59 11" fill="none" stroke={kit.accent} strokeWidth="3.5" />
      <path d={jerseyPath} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />

      {/* Crest dot */}
      <circle cx="60" cy="31" r="4" fill={kit.accent} stroke="#0B0F17" strokeWidth="1" />

      {/* Sponsor / Number */}
      {number !== undefined ? (
        <text
          x="50"
          y="63"
          textAnchor="middle"
          fill="#FFFFFF"
          stroke="#0B0F17"
          strokeWidth="0.8"
          fontSize="22"
          fontWeight="800"
          fontFamily="Barlow Condensed, sans-serif"
        >
          {number}
        </text>
      ) : (
        <text
          x="50"
          y="55"
          textAnchor="middle"
          fill="#FFFFFF"
          stroke="#0B0F17"
          strokeWidth="0.5"
          fontSize="9"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
          letterSpacing="1"
        >
          {sponsorText.slice(0, 8).toUpperCase()}
        </text>
      )}
    </svg>
  );
};

interface PortraitProps {
  avatar: PlayerAvatarConfig;
  kitColors: [string, string];
  size?: number;
  className?: string;
}

export const PlayerPortraitSvg: React.FC<PortraitProps> = ({
  avatar,
  kitColors,
  size = 56,
  className = '',
}) => {
  const uid = React.useId().replace(/:/g, '');
  const [primary, secondary] = kitColors;

  const shiftHex = (hex: string, amt: number): string => {
    const clean = (hex || '#D4A17A').replace('#', '');
    const full =
      clean.length === 3
        ? clean
            .split('')
            .map((c) => c + c)
            .join('')
        : clean.padEnd(6, '8').slice(0, 6);
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return '#D4A17A';
    const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + amt * 255)));
    return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
  };

  const skinHighlight = shiftHex(avatar.skinTone, 0.14);
  const skinMid = avatar.skinTone;
  const skinShadow = shiftHex(avatar.skinTone, -0.18);
  const skinDeep = shiftHex(avatar.skinTone, -0.32);
  const hairHighlight = shiftHex(avatar.hairColor, 0.14);
  const hairDeep = shiftHex(avatar.hairColor, -0.18);
  const lipUpper = shiftHex(avatar.skinTone, -0.22);
  const lipLower = shiftHex(avatar.skinTone, -0.1);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={`shrink-0 rounded-xl bg-slate-950 ${className}`}
      aria-label="Player portrait"
    >
      <defs>
        <radialGradient id={`bg-${uid}`} cx="50%" cy="32%" r="75%">
          <stop offset="0%" stopColor={primary} stopOpacity="0.42" />
          <stop offset="55%" stopColor="#121A28" stopOpacity="0.96" />
          <stop offset="100%" stopColor="#070A10" stopOpacity="1" />
        </radialGradient>
        <radialGradient id={`skin-${uid}`} cx="44%" cy="34%" r="64%">
          <stop offset="0%" stopColor={skinHighlight} />
          <stop offset="55%" stopColor={skinMid} />
          <stop offset="86%" stopColor={skinShadow} />
          <stop offset="100%" stopColor={skinDeep} />
        </radialGradient>
        <linearGradient id={`neck-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={skinDeep} />
          <stop offset="40%" stopColor={skinShadow} />
          <stop offset="100%" stopColor={skinMid} />
        </linearGradient>
        <linearGradient id={`jersey-${uid}`} x1="15%" y1="0%" x2="85%" y2="100%">
          <stop offset="0%" stopColor={shiftHex(primary, 0.1)} />
          <stop offset="55%" stopColor={primary} />
          <stop offset="100%" stopColor={shiftHex(primary, -0.26)} />
        </linearGradient>
        <linearGradient id={`hair-${uid}`} x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor={hairHighlight} />
          <stop offset="55%" stopColor={avatar.hairColor} />
          <stop offset="100%" stopColor={hairDeep} />
        </linearGradient>
        <radialGradient id={`cheek-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#C9645A" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#C9645A" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`frame-${uid}`}>
          <rect width="100" height="100" rx="14" />
        </clipPath>
        <clipPath id={`head-clip-${uid}`}>
          <path d="M 32.5 36 C 32.5 21 40 16 50 16 C 60 16 67.5 21 67.5 36 C 67.5 47 64.2 56.5 57.6 62.2 C 54.4 64.8 52.2 66 50 66 C 47.8 66 45.6 64.8 42.4 62.2 C 35.8 56.5 32.5 47 32.5 36 Z" />
        </clipPath>
      </defs>

      <g clipPath={`url(#frame-${uid})`}>
        {/* Studio Backdrop + subtle rim light */}
        <rect width="100" height="100" fill={`url(#bg-${uid})`} />
        <ellipse cx="50" cy="40" rx="34" ry="30" fill="#FFFFFF" fillOpacity="0.04" />

        {/* Athletic Shoulders & Jersey */}
        <path
          d="M 8 100 C 10 78 25 71 40 69 L 50 75 L 60 69 C 75 71 90 78 92 100 Z"
          fill={`url(#jersey-${uid})`}
        />
        {/* Subtle shoulder folds */}
        <path d="M 22 77 C 28 84 30 92 31 100" stroke="#000000" strokeOpacity="0.18" strokeWidth="3" fill="none" />
        <path d="M 78 77 C 72 84 70 92 69 100" stroke="#000000" strokeOpacity="0.18" strokeWidth="3" fill="none" />
        {/* Shoulder trim & V-collar */}
        <path d="M 38 69.5 L 50 83 L 62 69.5" fill="none" stroke={secondary} strokeWidth="3.2" strokeLinejoin="round" />
        <path d="M 41 69.5 L 50 79.5 L 59 69.5" fill="none" stroke="#FFFFFF" strokeOpacity="0.24" strokeWidth="1" />
        {/* Mini chest crest emblem */}
        <circle cx="62" cy="88" r="3.4" fill={secondary} stroke="#0B0F17" strokeWidth="0.9" />

        {/* Neck with Sternocleidomastoid shadows */}
        <path d="M 41 60 L 41 72 C 44 76 56 76 59 72 L 59 60 Z" fill={`url(#neck-${uid})`} />
        <path d="M 43.5 62 C 44 68 46.5 72 48.5 74" stroke={skinDeep} strokeOpacity="0.32" strokeWidth="1.4" fill="none" />
        <path d="M 56.5 62 C 56 68 53.5 72 51.5 74" stroke={skinDeep} strokeOpacity="0.32" strokeWidth="1.4" fill="none" />

        {/* Long Hair Back Layer */}
        {avatar.hairStyle === 'long' && (
          <path
            d="M 28 38 C 26 16 74 16 72 38 L 76 70 C 71 72 67 70 64 66 L 36 66 C 33 70 29 72 24 70 Z"
            fill={`url(#hair-${uid})`}
          />
        )}

        {/* Anatomically Contoured Ears */}
        <g>
          <path d="M 33.4 39.5 C 29.8 39 29 44.5 30.8 49 C 31.8 51.2 33.6 51.6 34.4 49.5 Z" fill={skinShadow} />
          <path d="M 32.8 41.5 C 31 42 30.8 46.2 32.5 48.5" stroke={skinDeep} strokeOpacity="0.45" strokeWidth="1.1" fill="none" />
          <path d="M 66.6 39.5 C 70.2 39 71 44.5 69.2 49 C 68.2 51.2 66.4 51.6 65.6 49.5 Z" fill={skinShadow} />
          <path d="M 67.2 41.5 C 69 42 69.2 46.2 67.5 48.5" stroke={skinDeep} strokeOpacity="0.45" strokeWidth="1.1" fill="none" />
        </g>

        {/* Sculpted Head Silhouette */}
        <path
          d="M 32.5 36 C 32.5 21 40 16 50 16 C 60 16 67.5 21 67.5 36 C 67.5 47 64.2 56.5 57.6 62.2 C 54.4 64.8 52.2 66 50 66 C 47.8 66 45.6 64.8 42.4 62.2 C 35.8 56.5 32.5 47 32.5 36 Z"
          fill={`url(#skin-${uid})`}
        />

        {/* Facial Lighting, Cheekbones, Eyes, Nose, Lips & Hair clipped cleanly to Head */}
        <g clipPath={`url(#head-clip-${uid})`}>
          {/* Warm Sub-surface Cheek & Nose Blush */}
          <ellipse cx="40.5" cy="47.5" rx="7.5" ry="5" fill={`url(#cheek-${uid})`} />
          <ellipse cx="59.5" cy="47.5" rx="7.5" ry="5" fill={`url(#cheek-${uid})`} />

          {/* Cheekbone & Temple Sculpting */}
          <path d="M 33 44 C 35.5 51 39 56 44 61" stroke={skinDeep} strokeOpacity="0.22" strokeWidth="3.5" fill="none" />
          <path d="M 67 44 C 64.5 51 61 56 56 61" stroke={skinDeep} strokeOpacity="0.22" strokeWidth="3.5" fill="none" />

          {/* Forehead soft specular sheen */}
          <ellipse cx="48" cy="28" rx="9" ry="4.5" fill="#FFFFFF" fillOpacity="0.09" />

          {/* Eye Sockets Ambient Shadow */}
          <ellipse cx="42.5" cy="40.2" rx="6.2" ry="3.8" fill={skinDeep} fillOpacity="0.22" />
          <ellipse cx="57.5" cy="40.2" rx="6.2" ry="3.8" fill={skinDeep} fillOpacity="0.22" />

          {/* Left Realistic Almond Eye */}
          <g>
            <path d="M 37.8 40.3 Q 42.5 37.4 46.8 40.3 Q 42.5 42.6 37.8 40.3 Z" fill="#EFECE7" />
            <circle cx="42.5" cy="40.1" r="2.1" fill="#3E2A1E" />
            <circle cx="42.5" cy="40.1" r="1.05" fill="#111317" />
            <circle cx="41.8" cy="39.4" r="0.6" fill="#FFFFFF" fillOpacity="0.9" />
            <path d="M 37.3 40.2 Q 42.5 36.8 47.2 40.1" stroke={skinDeep} strokeWidth="1.2" fill="none" strokeLinecap="round" />
            <path d="M 38.2 41 Q 42.5 43.1 46.5 40.9" stroke={skinDeep} strokeOpacity="0.35" strokeWidth="0.6" fill="none" />
            {/* Left Brow */}
            <path d="M 36.6 35.8 Q 42.2 33.4 47.2 35.4" stroke={avatar.hairColor} strokeWidth="2.1" fill="none" strokeLinecap="round" opacity="0.88" />
          </g>

          {/* Right Realistic Almond Eye */}
          <g>
            <path d="M 53.2 40.3 Q 57.5 37.4 62.2 40.3 Q 57.5 42.6 53.2 40.3 Z" fill="#EFECE7" />
            <circle cx="57.5" cy="40.1" r="2.1" fill="#3E2A1E" />
            <circle cx="57.5" cy="40.1" r="1.05" fill="#111317" />
            <circle cx="56.8" cy="39.4" r="0.6" fill="#FFFFFF" fillOpacity="0.9" />
            <path d="M 52.8 40.1 Q 57.5 36.8 62.7 40.2" stroke={skinDeep} strokeWidth="1.2" fill="none" strokeLinecap="round" />
            <path d="M 53.5 40.9 Q 57.5 43.1 61.8 41" stroke={skinDeep} strokeOpacity="0.35" strokeWidth="0.6" fill="none" />
            {/* Right Brow */}
            <path d="M 52.8 35.4 Q 57.8 33.4 63.4 35.8" stroke={avatar.hairColor} strokeWidth="2.1" fill="none" strokeLinecap="round" opacity="0.88" />
          </g>

          {/* Sculpted Nose Bridge, Tip & Nostrils */}
          <path d="M 48.2 39.5 L 47 47.5 Q 50 49.5 53 47.5 L 51.8 39.5" fill={skinShadow} fillOpacity="0.28" />
          <line x1="49.7" y1="39.5" x2="49.7" y2="46.8" stroke={skinHighlight} strokeOpacity="0.52" strokeWidth="1.4" strokeLinecap="round" />
          <ellipse cx="50" cy="47.8" rx="2.6" ry="1.6" fill={skinHighlight} fillOpacity="0.35" />
          <ellipse cx="47.6" cy="49.1" rx="1.4" ry="0.75" fill={skinDeep} fillOpacity="0.55" />
          <ellipse cx="52.4" cy="49.1" rx="1.4" ry="0.75" fill={skinDeep} fillOpacity="0.55" />

          {/* Philtrum subtle crease */}
          <path d="M 48.9 50.2 L 49.2 52.8 M 51.1 50.2 L 50.8 52.8" stroke={skinDeep} strokeOpacity="0.25" strokeWidth="0.65" />

          {/* Realistic Stubble / Full Beard */}
          {avatar.facialHair === 'stubble' && (
            <g>
              <path
                d="M 33.2 46.5 C 34.5 58 42.5 65.5 50 65.5 C 57.5 65.5 65.5 58 66.8 46.5 L 63.5 47.5 C 61 55.5 56 59 50 59 C 44 59 39 55.5 36.5 47.5 Z"
                fill={avatar.hairColor}
                fillOpacity="0.28"
              />
              <ellipse cx="50" cy="52.6" rx="6.5" ry="1.6" fill={avatar.hairColor} fillOpacity="0.24" />
            </g>
          )}
          {avatar.facialHair === 'beard' && (
            <g>
              <path
                d="M 32.8 45 C 33.8 59.5 42 66.2 50 66.2 C 58 66.2 66.2 59.5 67.2 45 L 63.2 46.5 C 61.5 52.5 58 55 55.5 56 C 53 57 52 58 50 58 C 48 58 47 57 44.5 56 C 42 55 38.5 52.5 36.8 46.5 Z"
                fill={`url(#hair-${uid})`}
                fillOpacity="0.92"
              />
              <path
                d="M 43 53.2 Q 46.8 50.8 50 52.2 Q 53.2 50.8 57 53.2 Q 53 54.6 50 53.6 Q 47 54.6 43 53.2 Z"
                fill={hairDeep}
                fillOpacity="0.9"
              />
              {/* Beard highlight strands */}
              <path d="M 42 61 L 43 64 M 46 62 L 46.5 65 M 54 62 L 53.5 65 M 58 61 L 57 64" stroke={hairHighlight} strokeOpacity="0.25" strokeWidth="0.8" />
            </g>
          )}

          {/* Natural Shaded Lips */}
          <path d="M 44 55 Q 47.4 53.3 50 54.1 Q 52.6 53.3 56 55 Q 50 55.6 44 55 Z" fill={lipUpper} fillOpacity="0.82" />
          <path d="M 44.3 55.1 Q 50 58.3 55.7 55.1 Q 50 55.8 44.3 55.1 Z" fill={lipLower} fillOpacity="0.78" />
          <path d="M 44 55.1 Q 50 55.8 56 55.1" stroke={skinDeep} strokeOpacity="0.58" strokeWidth="0.75" fill="none" />
          <ellipse cx="50" cy="56.5" rx="2.8" ry="0.65" fill="#FFFFFF" fillOpacity="0.2" />

          {/* Chin light */}
          {avatar.facialHair === 'none' && (
            <ellipse cx="50" cy="61.5" rx="4.2" ry="1.8" fill={skinHighlight} fillOpacity="0.26" />
          )}

          {/* Sideburns */}
          {avatar.hairStyle !== 'bald' && (
            <>
              <rect x="32.5" y="34" width="2.8" height="11" fill={avatar.hairColor} fillOpacity="0.78" />
              <rect x="64.7" y="34" width="2.8" height="11" fill={avatar.hairColor} fillOpacity="0.78" />
            </>
          )}
        </g>

        {/* Textured Hair Styles Overlaid Cleanly */}
        {avatar.hairStyle === 'short' && (
          <g>
            <path
              d="M 31.8 34 C 31 19 39 12.5 50 12.5 C 61 12.5 69 19 68.2 34 C 66.2 26.5 60 22.8 50 22.2 C 40 22.8 33.8 26.5 31.8 34 Z"
              fill={`url(#hair-${uid})`}
            />
            <path d="M 38 19 C 43 16 55 16 61 20" stroke={hairHighlight} strokeOpacity="0.32" strokeWidth="1.4" fill="none" strokeLinecap="round" />
            <path d="M 35 24 C 42 20 56 20 64 24" stroke={hairDeep} strokeOpacity="0.32" strokeWidth="1" fill="none" />
          </g>
        )}
        {avatar.hairStyle === 'fade' && (
          <g>
            <path
              d="M 32.8 31 C 32.5 18 40 12 50 12 C 60 12 67.5 18 67.2 31 C 65 23 59 20.5 50 20.5 C 41 20.5 35 23 32.8 31 Z"
              fill={`url(#hair-${uid})`}
            />
            <path d="M 33.2 29 L 35.8 35 M 66.8 29 L 64.2 35" stroke={avatar.hairColor} strokeOpacity="0.35" strokeWidth="2.2" />
            <path d="M 39 17.5 C 44 14.5 56 14.5 61 17.5" stroke={hairHighlight} strokeOpacity="0.34" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          </g>
        )}
        {avatar.hairStyle === 'curly' && (
          <g fill={`url(#hair-${uid})`}>
            <path d="M 31 35 C 28 24 34 15 44 13 C 49 10 56 11 61 14 C 69 18 71 27 68 35 C 64 26 57 22 50 22 C 43 22 36 26 31 35 Z" />
            <circle cx="37" cy="21" r="5" />
            <circle cx="44" cy="16" r="5.5" />
            <circle cx="51" cy="15" r="5.8" />
            <circle cx="58" cy="17" r="5.2" />
            <circle cx="64" cy="22" r="4.8" />
            <circle cx="34" cy="27" r="4" />
            <circle cx="66" cy="27" r="4" />
            <path d="M 41 18 Q 44 15 47 18 M 51 17 Q 54 14 57 17" stroke={hairHighlight} strokeOpacity="0.28" strokeWidth="1" fill="none" />
          </g>
        )}
        {avatar.hairStyle === 'mohawk' && (
          <g>
            <path d="M 32.5 32 L 35 24 C 40 20 60 20 65 24 L 67.5 32" fill={avatar.hairColor} fillOpacity="0.2" />
            <path
              d="M 43.5 23 L 45.2 9.5 Q 50 6.8 54.8 9.5 L 56.5 23 Q 50 21 43.5 23 Z"
              fill={`url(#hair-${uid})`}
            />
            <path d="M 47.5 11 L 47.2 21 M 51.8 11 L 52 21" stroke={hairHighlight} strokeOpacity="0.32" strokeWidth="1.1" />
          </g>
        )}
        {avatar.hairStyle === 'long' && (
          <g>
            <path
              d="M 31 35 C 30 19 39 12.5 50 12.5 C 61 12.5 70 19 69 35 C 65 25 58 21.5 50 21.5 C 42 21.5 35 25 31 35 Z"
              fill={`url(#hair-${uid})`}
            />
            <path d="M 39 18 C 44 15 56 15 61 19" stroke={hairHighlight} strokeOpacity="0.32" strokeWidth="1.3" fill="none" />
          </g>
        )}

        {/* Crisp Inner Frame Sheen */}
        <rect
          x="0.75"
          y="0.75"
          width="98.5"
          height="98.5"
          rx="13.25"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.14"
          strokeWidth="1.5"
        />
      </g>
    </svg>
  );
};

