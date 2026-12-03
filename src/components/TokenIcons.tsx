import type { TokenId } from '../game/types';

interface TokenSvgProps {
  token: TokenId;
  className?: string;
  color?: string;
}

export function TokenIcon({ token, className = 'w-5 h-5', color = 'currentColor' }: TokenSvgProps) {
  switch (token) {
    case 'tophat':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M7 5h10l-1 11H8L7 5Z" fill={color} fillOpacity="0.88" stroke="#18110c" strokeWidth="1.2" />
          <rect x="7.5" y="13" width="9" height="2.4" fill="#18110c" fillOpacity="0.6" />
          <path d="M3 16.5c2.5 1.8 15.5 1.8 18 0 .5 1.4-2 2.8-9 2.8s-9.5-1.4-9-2.8Z" fill={color} stroke="#18110c" strokeWidth="1.2" />
        </svg>
      );
    case 'dog':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M4 11l2-3 1 2h7l2-4 1.5 2 2.5.5v3l-2.5 1-.5 2.5H15v4h-2v-3H9v3H7v-4.5L5 14l-1-3Z"
            fill={color}
            stroke="#18110c"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'racecar':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M2.5 14.5l4-3.5h5l2-2h3.5l4.5 3.5v2H2.5v-.5Z"
            fill={color}
            stroke="#18110c"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="7" cy="15.5" r="2.6" fill="#18110c" stroke={color} strokeWidth="1.2" />
          <circle cx="17.5" cy="15.5" r="2.6" fill="#18110c" stroke={color} strokeWidth="1.2" />
        </svg>
      );
    case 'battleship':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M9 7h2v4H9V7Zm3 1.5h2V11h-2V8.5Z" fill={color} />
          <path d="M7 11h9v2.5H7V11Z" fill={color} stroke="#18110c" strokeWidth="1" />
          <path d="M2.5 13.5h19l-2.5 4H5l-2.5-4Z" fill={color} stroke="#18110c" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'thimble':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M8.5 5.5C9.5 4.2 14.5 4.2 15.5 5.5L17.5 18H6.5L8.5 5.5Z"
            fill={color}
            stroke="#18110c"
            strokeWidth="1.2"
          />
          <rect x="5.5" y="17.2" width="13" height="2.4" rx="1.2" fill={color} stroke="#18110c" strokeWidth="1.1" />
          <circle cx="10.5" cy="9.5" r="0.8" fill="#18110c" />
          <circle cx="13.5" cy="9.5" r="0.8" fill="#18110c" />
          <circle cx="12" cy="12.5" r="0.8" fill="#18110c" />
        </svg>
      );
    case 'boot':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M7 4.5h6v8.5l4.2 1.2c1.4.4 2.3 1.5 2.3 2.8V19H5.5v-2.5h1.5V4.5Z"
            fill={color}
            stroke="#18110c"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <path d="M5.5 17.5h14" stroke="#18110c" strokeWidth="1.4" />
        </svg>
      );
  }
}

export function MonopolyCrestLockup({ compact = false }: { compact?: boolean }) {
  return (
    <svg
      viewBox="0 0 420 104"
      className={compact ? 'h-9 w-auto' : 'h-16 sm:h-20 w-auto'}
      role="img"
      aria-label="Monopoly Grand Tabletop Edition"
    >
      <defs>
        <linearGradient id="brassGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f3dc98" />
          <stop offset="50%" stopColor="#cfa34b" />
          <stop offset="100%" stopColor="#8d6522" />
        </linearGradient>
        <linearGradient id="crimsonRibbon" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#a71f1f" />
          <stop offset="100%" stopColor="#651010" />
        </linearGradient>
      </defs>
      {/* Outer beveled brass crest */}
      <rect x="4" y="8" width="412" height="88" rx="6" fill="url(#crimsonRibbon)" stroke="url(#brassGold)" strokeWidth="3.5" />
      <rect x="12" y="16" width="396" height="72" rx="3" fill="none" stroke="#f0d78f" strokeOpacity="0.65" strokeWidth="1.2" />
      {/* Corner Art-Deco diamonds */}
      <polygon points="22,26 27,21 32,26 27,31" fill="#e6c46e" />
      <polygon points="388,26 393,21 398,26 393,31" fill="#e6c46e" />
      <polygon points="22,78 27,73 32,78 27,83" fill="#e6c46e" />
      <polygon points="388,78 393,73 398,78 393,83" fill="#e6c46e" />
      {/* Main serif logotype */}
      <text
        x="210"
        y="57"
        textAnchor="middle"
        fill="#240505"
        fontFamily="Georgia, 'Palatino Linotype', serif"
        fontSize="44"
        fontWeight="700"
        letterSpacing="6"
      >
        MONOPOLY
      </text>
      <text
        x="210"
        y="55"
        textAnchor="middle"
        fill="#faf0d7"
        fontFamily="Georgia, 'Palatino Linotype', serif"
        fontSize="44"
        fontWeight="700"
        letterSpacing="6"
      >
        MONOPOLY
      </text>
      <text
        x="210"
        y="79"
        textAnchor="middle"
        fill="#e7c676"
        fontFamily="Georgia, serif"
        fontSize="11.5"
        fontWeight="600"
        letterSpacing="4.2"
      >
        GRAND TABLETOP EDITION
      </text>
    </svg>
  );
}
