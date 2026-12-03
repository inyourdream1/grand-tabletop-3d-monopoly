import type { AvatarId, Player, TokenId } from './types';

export interface AvatarSpec {
  id: AvatarId;
  title: string;
  role: string;
  monogram: string;
}

export const AVATAR_ORDER: AvatarId[] = [
  'socialite',
  'tycoon',
  'countess',
  'pilot',
  'investor',
  'architect',
];

export const AVATAR_SPECS: Record<AvatarId, AvatarSpec> = {
  socialite: {
    id: 'socialite',
    title: 'Socialite',
    role: 'Gilded Heiress',
    monogram: 'S',
  },
  tycoon: {
    id: 'tycoon',
    title: 'Tycoon',
    role: 'Railroad Magnate',
    monogram: 'T',
  },
  countess: {
    id: 'countess',
    title: 'Countess',
    role: 'High-Stakes Patron',
    monogram: 'C',
  },
  pilot: {
    id: 'pilot',
    title: 'Aviator',
    role: 'Charter Captain',
    monogram: 'A',
  },
  investor: {
    id: 'investor',
    title: 'Investor',
    role: 'Wall Street Broker',
    monogram: 'I',
  },
  architect: {
    id: 'architect',
    title: 'Architect',
    role: 'Landmark Builder',
    monogram: 'M',
  },
};

const SLOT_DEFAULT_AVATARS: Record<string, AvatarId> = {
  p1: 'socialite',
  p2: 'tycoon',
  p3: 'countess',
  p4: 'pilot',
};

const TOKEN_DEFAULT_AVATARS: Record<TokenId, AvatarId> = {
  tophat: 'tycoon',
  dog: 'countess',
  racecar: 'investor',
  battleship: 'pilot',
  thimble: 'socialite',
  boot: 'architect',
};

export function getDefaultAvatarForPlayer(
  playerId: string,
  token?: TokenId,
  index = 0,
): AvatarId {
  if (playerId in SLOT_DEFAULT_AVATARS) {
    return SLOT_DEFAULT_AVATARS[playerId];
  }
  if (token && token in TOKEN_DEFAULT_AVATARS) {
    return TOKEN_DEFAULT_AVATARS[token];
  }
  return AVATAR_ORDER[Math.abs(index) % AVATAR_ORDER.length];
}

export type PortraitMood =
  | 'active'
  | 'celebrating'
  | 'stressed'
  | 'jailed'
  | 'bankrupt'
  | 'idle';

export interface PortraitMoodResult {
  mood: PortraitMood;
  label: string | null;
}

export function computePortraitMood({
  player,
  isCurrent,
  cashDelta,
  isWinner,
  inDebt,
  ownsLandmark,
}: {
  player: Player;
  isCurrent: boolean;
  cashDelta?: number;
  isWinner?: boolean;
  inDebt?: boolean;
  ownsLandmark?: boolean;
}): PortraitMoodResult {
  if (player.bankrupt) {
    return { mood: 'bankrupt', label: 'Out' };
  }
  if (isWinner) {
    return { mood: 'celebrating', label: 'Champion' };
  }
  if (player.inJail) {
    return { mood: 'jailed', label: 'Jailed' };
  }
  if (typeof cashDelta === 'number' && cashDelta > 0) {
    return { mood: 'celebrating', label: 'Windfall' };
  }
  if (inDebt || (typeof cashDelta === 'number' && cashDelta < 0) || player.cash < 180) {
    return {
      mood: 'stressed',
      label: inDebt || player.cash < 180 ? 'Low Cash' : 'Paid',
    };
  }
  if (isCurrent) {
    return { mood: 'active', label: 'Active' };
  }
  return { mood: 'idle', label: ownsLandmark ? 'Landmark' : null };
}
