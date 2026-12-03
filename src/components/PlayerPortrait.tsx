import { useState } from 'react';
import { Crown, Lock, Sparkles } from 'lucide-react';
import architectImg from '../assets/images/avatar_architect_1796192725414.jpg';
import countessImg from '../assets/images/avatar_countess_1796192725547.jpg';
import investorImg from '../assets/images/avatar_investor_1796192724586.jpg';
import pilotImg from '../assets/images/avatar_pilot_1796192725318.jpg';
import socialiteImg from '../assets/images/avatar_socialite_1796192723626.jpg';
import tycoonImg from '../assets/images/avatar_tycoon_1796192723589.jpg';
import {
  AVATAR_SPECS,
  computePortraitMood,
  getDefaultAvatarForPlayer,
  type PortraitMood,
} from '../game/portraits';
import type { AvatarId, Player, TokenId } from '../game/types';
import { TokenIcon } from './TokenIcons';

export const AVATAR_IMAGES: Record<AvatarId, string> = {
  socialite: socialiteImg,
  tycoon: tycoonImg,
  countess: countessImg,
  pilot: pilotImg,
  investor: investorImg,
  architect: architectImg,
};

export type PortraitSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<PortraitSize, string> = {
  xs: 'w-7 h-7 rounded-md',
  sm: 'w-9 h-9 rounded-lg',
  md: 'w-11 h-11 rounded-lg',
  lg: 'w-14 h-14 rounded-xl',
  xl: 'w-20 h-20 rounded-xl',
};

const ICON_BADGE_SIZES: Record<PortraitSize, string> = {
  xs: 'w-2.5 h-2.5',
  sm: 'w-3 h-3',
  md: 'w-3.5 h-3.5',
  lg: 'w-4 h-4',
  xl: 'w-5 h-5',
};

interface PlayerPortraitProps {
  player?: Player;
  avatarId?: AvatarId;
  name?: string;
  color?: string;
  token?: TokenId;
  size?: PortraitSize;
  mood?: PortraitMood;
  isCurrent?: boolean;
  cashDelta?: number;
  isWinner?: boolean;
  inDebt?: boolean;
  ownsLandmark?: boolean;
  hasFestival?: boolean;
  className?: string;
}

export function PlayerPortrait({
  player,
  avatarId,
  name,
  color,
  token,
  size = 'md',
  mood: explicitMood,
  isCurrent = false,
  cashDelta,
  isWinner = false,
  inDebt = false,
  ownsLandmark = false,
  hasFestival = false,
  className = '',
}: PlayerPortraitProps) {
  const resolvedAvatar: AvatarId =
    avatarId ??
    player?.avatar ??
    getDefaultAvatarForPlayer(player?.id ?? 'p1', token ?? player?.token);
  const spec = AVATAR_SPECS[resolvedAvatar];
  const displayName = name ?? player?.name ?? spec.title;
  const accentColor = color ?? player?.color ?? '#d4af5a';
  const resolvedToken: TokenId = token ?? player?.token ?? 'tophat';
  const imgSrc = AVATAR_IMAGES[resolvedAvatar];

  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const imageBroken = failedSrc === imgSrc;

  const resolvedMood: PortraitMood =
    explicitMood ??
    (player
      ? computePortraitMood({
          player,
          isCurrent,
          cashDelta,
          isWinner,
          inDebt,
          ownsLandmark,
        }).mood
      : isWinner
        ? 'celebrating'
        : isCurrent
          ? 'active'
          : 'idle');

  const frameClass = (() => {
    switch (resolvedMood) {
      case 'bankrupt':
        return 'border-white/15 opacity-55 grayscale contrast-75';
      case 'jailed':
        return 'border-amber-400/85 ring-1 ring-amber-400/45 shadow-[0_0_12px_rgba(245,158,11,0.35)]';
      case 'celebrating':
        return 'border-emerald-300 ring-2 ring-emerald-400/70 shadow-[0_0_18px_rgba(52,211,153,0.48)] scale-[1.04] -translate-y-0.5';
      case 'stressed':
        return 'border-rose-400 ring-2 ring-rose-400/65 shadow-[0_0_16px_rgba(248,113,113,0.42)]';
      case 'active':
        return 'border-[#f0cc75] ring-2 ring-[#e6c169]/65 shadow-[0_0_14px_rgba(230,193,105,0.42)] scale-[1.02]';
      default:
        return 'border-[#d4af5a]/40';
    }
  })();

  const imgToneClass =
    resolvedMood === 'jailed'
      ? 'brightness-75 sepia-[0.28]'
      : resolvedMood === 'stressed'
        ? 'contrast-110 saturate-75'
        : resolvedMood === 'celebrating'
          ? 'brightness-110 saturate-110'
          : resolvedMood === 'active'
            ? 'brightness-105'
            : '';

  const showCrown = (ownsLandmark || isWinner) && resolvedMood !== 'bankrupt';
  const showFestival = hasFestival && resolvedMood !== 'bankrupt' && resolvedMood !== 'jailed';

  return (
    <div
      data-testid={player ? `player-portrait-${player.id}` : undefined}
      data-avatar={resolvedAvatar}
      data-portrait-mood={resolvedMood}
      title={`${displayName} · ${spec.title} (${spec.role})`}
      className={`relative shrink-0 overflow-hidden border bg-[#120c08] transition-all duration-200 ${SIZE_CLASSES[size]} ${frameClass} ${className}`}
      style={{
        boxShadow:
          resolvedMood === 'idle' ? `inset 0 0 0 1px ${accentColor}44` : undefined,
      }}
    >
      {!imageBroken ? (
        <img
          src={imgSrc}
          alt={`${displayName} (${spec.title})`}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailedSrc(imgSrc)}
          className={`w-full h-full object-cover object-top select-none transition-[filter] duration-200 ${imgToneClass}`}
        />
      ) : (
        <div
          className="w-full h-full flex flex-col items-center justify-center relative"
          style={{
            background: `radial-gradient(circle at 35% 30%, ${accentColor}55, #18100a 80%)`,
          }}
        >
          <span className="font-display font-bold text-[#f7e7be] text-xs leading-none">
            {spec.monogram}
          </span>
          <TokenIcon token={resolvedToken} color={accentColor} className="w-3 h-3 mt-0.5 opacity-85" />
        </div>
      )}

      {/* Subtle player color bottom accent hairline */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 h-[2.5px] pointer-events-none"
        style={{ backgroundColor: accentColor }}
      />

      {/* Dynamic mood overlays */}
      {resolvedMood === 'stressed' && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-gradient-to-t from-rose-950/55 via-transparent to-rose-500/15"
        />
      )}

      {resolvedMood === 'celebrating' && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none bg-gradient-to-tr from-emerald-500/10 via-transparent to-amber-300/25"
        />
      )}

      {resolvedMood === 'jailed' && (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 40 40"
            className="absolute inset-0 w-full h-full pointer-events-none opacity-75"
          >
            <line x1="9" y1="0" x2="9" y2="40" stroke="#18120c" strokeWidth="3.2" />
            <line x1="20" y1="0" x2="20" y2="40" stroke="#18120c" strokeWidth="3.2" />
            <line x1="31" y1="0" x2="31" y2="40" stroke="#18120c" strokeWidth="3.2" />
            <line x1="9" y1="0" x2="9" y2="40" stroke="#d4af5a" strokeWidth="0.9" strokeOpacity="0.65" />
            <line x1="20" y1="0" x2="20" y2="40" stroke="#d4af5a" strokeWidth="0.9" strokeOpacity="0.65" />
            <line x1="31" y1="0" x2="31" y2="40" stroke="#d4af5a" strokeWidth="0.9" strokeOpacity="0.65" />
          </svg>
          <span
            aria-label="In Jail"
            className="absolute bottom-0.5 right-0.5 rounded bg-[#18100a]/90 border border-amber-400/60 p-0.5 text-amber-300"
          >
            <Lock className={ICON_BADGE_SIZES[size === 'xl' ? 'md' : 'xs']} />
          </span>
        </>
      )}

      {showCrown && (
        <span
          aria-label={isWinner ? 'Champion' : 'Landmark Owner'}
          className="absolute top-0.5 right-0.5 rounded bg-[#18100a]/88 border border-[#f2cf70]/70 p-0.5 text-[#f4cf6d] shadow"
        >
          <Crown className={ICON_BADGE_SIZES[size === 'xl' ? 'md' : 'xs']} />
        </span>
      )}

      {showFestival && (
        <span
          aria-label="Festival Host"
          className="absolute top-0.5 left-0.5 rounded bg-[#18100a]/88 border border-amber-300/65 p-0.5 text-amber-300 shadow"
        >
          <Sparkles className={ICON_BADGE_SIZES[size === 'xl' ? 'md' : 'xs']} />
        </span>
      )}
    </div>
  );
}
