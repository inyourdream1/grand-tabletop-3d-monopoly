import {
  ALL_CARDS_BY_ID,
  BOARD_LINES,
  BOARD_SPACES,
  CHANCE_CARDS,
  COLOR_GROUP_SPACES,
  COMMUNITY_CHEST_CARDS,
  getSpaceDisplayName,
  STREET_COLOR_GROUPS,
  TYCOON_CHANCE_CARDS,
  TYCOON_COMMUNITY_CARDS,
} from './boardData';
import { getDefaultAvatarForPlayer } from './portraits';
import type {
  AuctionState,
  BoardSpace,
  ColorGroup,
  DeckCard,
  DiceParityBoost,
  DiceResult,
  GameMode,
  GameState,
  LobbyPlayerSlot,
  MiniGameState,
  PendingDebt,
  Player,
  PropertyOwnership,
  TradeOffer,
} from './types';

export const STARTING_CASH = 1500;
export const TYCOON_STARTING_CASH = 4000;
export const GO_SALARY = 200;
export const TYCOON_GO_SALARY = 450;
export const TYCOON_BANK_LOAN_AMOUNT = 1000;
export const JAIL_SPACE_INDEX = 10;
export const JAIL_FINE = 50;

export function getGoSalary(state: GameState): number {
  return state.gameMode === 'tycoon_rush' ? TYCOON_GO_SALARY : GO_SALARY;
}

export function shuffleIds(ids: string[], rng: () => number = Math.random): string[] {
  const arr = [...ids];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createInitialGameState(
  slots: LobbyPlayerSlot[],
  rng: () => number = Math.random,
  gameMode: GameMode = 'classic',
): GameState {
  const isTycoon = gameMode === 'tycoon_rush';
  const activeSlots = slots.filter((s) => s.mode !== 'off');
  const players: Player[] = activeSlots.map((slot, index) => ({
    id: slot.id,
    name: slot.name.trim() || 'Player',
    isAI: slot.mode === 'ai',
    token: slot.token,
    color: slot.color,
    avatar: slot.avatar ?? getDefaultAvatarForPlayer(slot.id, slot.token, index),
    cash: isTycoon ? TYCOON_STARTING_CASH : STARTING_CASH,
    position: 0,
    inJail: false,
    jailTurns: 0,
    getOutOfJailCards: 0,
    bankrupt: false,
    oddEvenCharges: isTycoon ? 3 : 0,
    angelCards: isTycoon ? 1 : 0,
    bankLoanUsed: false,
  }));

  const chanceSource = isTycoon ? TYCOON_CHANCE_CARDS : CHANCE_CARDS;
  const communitySource = isTycoon ? TYCOON_COMMUNITY_CARDS : COMMUNITY_CHEST_CARDS;

  return {
    gameMode,
    phase: 'ROLL',
    turnNumber: 1,
    players,
    currentPlayerIndex: 0,
    ownership: {},
    chanceDeck: shuffleIds(
      chanceSource.map((c) => c.id),
      rng,
    ),
    communityDeck: shuffleIds(
      communitySource.map((c) => c.id),
      rng,
    ),
    consecutiveDoubles: 0,
    lastDice: null,
    extraRollEarned: false,
    pendingPrompt: null,
    winnerId: null,
    victoryReason: undefined,
    logs: [
      {
        id: 1,
        turn: 1,
        text: isTycoon
          ? `Tycoon Rush begun with ${players.map((p) => p.name).join(', ')}! Instant builds, Landmarks, Takeovers & Monopoly Wins active.`
          : `Match begun with ${players.map((p) => p.name).join(', ')}. ${players[0]?.name ?? 'Player'} rolls first.`,
      },
    ],
    nextLogId: 2,
    pendingSpecialRentMultiplier: null,
    aiTradeCooldownUntilTurn: {},
    festivalSpaceIndex: null,
    festivalMultiplier: 1,
    armedParityBoost: null,
  };
}

export function appendLog(state: GameState, text: string, accent?: string): GameState {
  const entry = {
    id: state.nextLogId,
    turn: state.turnNumber,
    text,
    accent,
  };
  return {
    ...state,
    logs: [entry, ...state.logs].slice(0, 60),
    nextLogId: state.nextLogId + 1,
  };
}

export function getPlayerById(state: GameState, playerId: string): Player | undefined {
  return state.players.find((p) => p.id === playerId);
}

export function getCurrentPlayer(state: GameState): Player {
  return state.players[state.currentPlayerIndex];
}

export function getPlayerOwnedSpaces(state: GameState, playerId: string): number[] {
  return Object.entries(state.ownership)
    .filter(([, own]) => own.ownerId === playerId)
    .map(([idx]) => Number(idx))
    .sort((a, b) => a - b);
}

export function ownsFullColorGroup(
  ownership: Record<number, PropertyOwnership>,
  playerId: string,
  group: ColorGroup,
): boolean {
  const groupSpaces = COLOR_GROUP_SPACES[group];
  return groupSpaces.every((idx) => ownership[idx]?.ownerId === playerId);
}

export function groupHasAnyBuildings(
  ownership: Record<number, PropertyOwnership>,
  group: ColorGroup,
): boolean {
  return COLOR_GROUP_SPACES[group].some((idx) => (ownership[idx]?.houses ?? 0) > 0);
}

export function getUnmortgageCost(space: BoardSpace): number {
  const mortgage = space.mortgageValue ?? 0;
  return Math.ceil((mortgage * 11) / 10);
}

export function isTycoonTakeoverEligible(
  space: BoardSpace,
  own: PropertyOwnership | undefined,
): boolean {
  if (!own || own.isLandmark) return false;
  // Railroads (Tourism Resorts) & Utilities cannot become Landmarks, so they are protected from Takeover.
  return space.kind === 'street';
}

export function getTycoonTakeoverCost(space: BoardSpace, own: PropertyOwnership): number {
  if (!isTycoonTakeoverEligible(space, own)) return Infinity;
  const basePrice = space.price ?? 0;
  const buildInvestment = own.houses * (space.houseCost ?? 0);
  const raw = (basePrice + buildInvestment) * 2;
  return Math.max(100, Math.round(raw / 10) * 10);
}

export function getTycoonLandmarkCost(space: BoardSpace): number {
  const houseCost = space.houseCost ?? 100;
  return Math.round((houseCost * 1.5) / 10) * 10;
}

export function getTycoonTierLabel(houses: number, isLandmark?: boolean): string {
  if (isLandmark) return 'Landmark';
  if (houses === 3) return 'Grand Hotel';
  if (houses === 2) return 'Estate';
  if (houses === 1) return 'Villa';
  return 'Land';
}

export function calculateRent(
  state: GameState,
  spaceIndex: number,
  diceTotal: number,
  specialMultiplier: number | null = null,
): number {
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  if (!space || !own || own.mortgaged) return 0;

  let rent = 0;

  if (space.kind === 'street' && space.rents && space.colorGroup) {
    if (state.gameMode === 'tycoon_rush') {
      if (own.isLandmark) {
        rent = Math.round(space.rents[5] * 1.5);
      } else if (own.houses >= 3) {
        rent = space.rents[5];
      } else if (own.houses === 2) {
        rent = space.rents[3];
      } else if (own.houses === 1) {
        rent = space.rents[1];
      } else {
        const hasMonopoly = ownsFullColorGroup(state.ownership, own.ownerId, space.colorGroup);
        rent = hasMonopoly ? space.rents[0] * 3 : Math.round(space.rents[0] * 1.5);
      }
    } else if (own.houses > 0) {
      rent = space.rents[Math.min(own.houses, 5)];
    } else {
      const base = space.rents[0];
      const hasMonopoly = ownsFullColorGroup(state.ownership, own.ownerId, space.colorGroup);
      rent = hasMonopoly ? base * 2 : base;
    }
  } else if (space.kind === 'railroad') {
    const ownedCount = COLOR_GROUP_SPACES.railroad.filter(
      (idx) => state.ownership[idx]?.ownerId === own.ownerId,
    ).length;
    const baseUnit = state.gameMode === 'tycoon_rush' ? 50 : 25;
    const baseRailRent = baseUnit * Math.pow(2, Math.max(0, ownedCount - 1));
    rent = specialMultiplier ? baseRailRent * specialMultiplier : baseRailRent;
  } else if (space.kind === 'utility') {
    if (specialMultiplier) {
      rent = diceTotal * specialMultiplier;
    } else {
      const ownedCount = COLOR_GROUP_SPACES.utility.filter(
        (idx) => state.ownership[idx]?.ownerId === own.ownerId,
      ).length;
      const mult =
        state.gameMode === 'tycoon_rush'
          ? ownedCount >= 2
            ? 15
            : 6
          : ownedCount >= 2
            ? 10
            : 4;
      rent = diceTotal * mult;
    }
  }

  if (
    state.gameMode === 'tycoon_rush' &&
    state.festivalSpaceIndex === spaceIndex &&
    state.festivalMultiplier > 1
  ) {
    rent = Math.round(rent * state.festivalMultiplier);
  }

  return rent;
}

export function canBuildOnSpace(
  state: GameState,
  playerId: string,
  spaceIndex: number,
): boolean {
  const player = getPlayerById(state, playerId);
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  if (!player || player.bankrupt || !space || !own) return false;
  if (space.kind !== 'street' || !space.colorGroup || !space.houseCost) return false;
  if (own.ownerId !== playerId || own.mortgaged) return false;

  if (state.gameMode === 'tycoon_rush') {
    // In Tycoon Rush, build up to Tier 3 (Grand Hotel) freely without a color set!
    // Landmarks require landing directly on the Tier-3 property.
    if (own.isLandmark || own.houses >= 3) return false;
    return player.cash >= space.houseCost;
  }

  if (own.houses >= 5) return false;
  if (player.cash < space.houseCost) return false;

  const groupSpaces = COLOR_GROUP_SPACES[space.colorGroup];
  if (!groupSpaces.every((idx) => {
    const gOwn = state.ownership[idx];
    return gOwn && gOwn.ownerId === playerId && !gOwn.mortgaged;
  })) {
    return false;
  }

  // Even-build rule: cannot build if any other space in the color group has fewer houses
  const minHouses = Math.min(...groupSpaces.map((idx) => state.ownership[idx]?.houses ?? 0));
  return own.houses === minHouses;
}

export function canSellOnSpace(
  state: GameState,
  playerId: string,
  spaceIndex: number,
): boolean {
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  if (!space || !own || space.kind !== 'street' || !space.colorGroup) return false;
  if (own.ownerId !== playerId || own.houses <= 0 || own.isLandmark) return false;

  if (state.gameMode === 'tycoon_rush') {
    return own.houses > 0;
  }

  const groupSpaces = COLOR_GROUP_SPACES[space.colorGroup];
  const maxHouses = Math.max(...groupSpaces.map((idx) => state.ownership[idx]?.houses ?? 0));
  return own.houses === maxHouses;
}

export function canMortgageSpace(
  state: GameState,
  playerId: string,
  spaceIndex: number,
): boolean {
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  if (!space || !own || own.ownerId !== playerId || own.mortgaged) return false;
  if (own.isLandmark) return false;
  if (state.gameMode === 'tycoon_rush') {
    return own.houses === 0;
  }
  if (space.colorGroup && space.kind === 'street') {
    if (groupHasAnyBuildings(state.ownership, space.colorGroup)) return false;
  }
  return true;
}

export function canUnmortgageSpace(
  state: GameState,
  playerId: string,
  spaceIndex: number,
): boolean {
  const player = getPlayerById(state, playerId);
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  if (!player || !space || !own || own.ownerId !== playerId || !own.mortgaged) return false;
  return player.cash >= getUnmortgageCost(space);
}

export function canTradeSpace(
  state: GameState,
  playerId: string,
  spaceIndex: number,
): boolean {
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  if (!space || !own || own.ownerId !== playerId) return false;
  if (own.isLandmark) return false;
  if (state.gameMode === 'tycoon_rush') {
    return own.houses === 0;
  }
  if (space.kind === 'street' && space.colorGroup) {
    if (groupHasAnyBuildings(state.ownership, space.colorGroup)) return false;
  }
  return true;
}

export function getPlayerPropertyValue(state: GameState, playerId: string): number {
  const player = getPlayerById(state, playerId);
  if (!player || player.bankrupt) return 0;
  let total = 0;
  for (const idx of getPlayerOwnedSpaces(state, playerId)) {
    const space = BOARD_SPACES[idx];
    const own = state.ownership[idx];
    if (!space || !own) continue;
    total += own.mortgaged ? (space.mortgageValue ?? 0) : (space.price ?? 0);
    if (own.houses > 0 && space.houseCost) {
      total += own.houses * space.houseCost;
    }
    if (own.isLandmark) {
      total += getTycoonLandmarkCost(space);
    }
  }
  return total;
}

export function getPlayerNetWorth(state: GameState, playerId: string): number {
  const player = getPlayerById(state, playerId);
  if (!player || player.bankrupt) return 0;
  return player.cash + getPlayerPropertyValue(state, playerId);
}

export interface PlayerLeaderboardEntry {
  rank: number;
  player: Player;
  cash: number;
  propertyValue: number;
  netWorth: number;
  propertyCount: number;
  monopolyCount: number;
  landmarkCount: number;
  sharePercent: number;
}

/**
 * Ranks all players in the match by total net worth (cash + property/building/landmark value).
 * Bankrupt players are always placed at the bottom with $0 net worth.
 */
export function getLeaderboardRankings(state: GameState): PlayerLeaderboardEntry[] {
  const raw = state.players.map((player, seatIndex) => {
    const cash = player.bankrupt ? 0 : player.cash;
    const propertyValue = getPlayerPropertyValue(state, player.id);
    const netWorth = player.bankrupt ? 0 : cash + propertyValue;
    const ownedSpaces = player.bankrupt ? [] : getPlayerOwnedSpaces(state, player.id);
    const monopolyCount = player.bankrupt
      ? 0
      : STREET_COLOR_GROUPS.filter((group) =>
          ownsFullColorGroup(state.ownership, player.id, group),
        ).length;
    const landmarkCount = player.bankrupt
      ? 0
      : ownedSpaces.filter((idx) => Boolean(state.ownership[idx]?.isLandmark)).length;

    return {
      seatIndex,
      player,
      cash,
      propertyValue,
      netWorth,
      propertyCount: ownedSpaces.length,
      monopolyCount,
      landmarkCount,
    };
  });

  raw.sort((a, b) => {
    if (a.player.bankrupt !== b.player.bankrupt) {
      return a.player.bankrupt ? 1 : -1;
    }
    if (b.netWorth !== a.netWorth) return b.netWorth - a.netWorth;
    if (b.propertyValue !== a.propertyValue) return b.propertyValue - a.propertyValue;
    if (b.cash !== a.cash) return b.cash - a.cash;
    return a.seatIndex - b.seatIndex;
  });

  const totalTableWealth = raw.reduce((sum, item) => sum + item.netWorth, 0);

  let currentRank = 1;
  return raw.map((item, idx) => {
    if (idx > 0) {
      const prev = raw[idx - 1];
      const sameStanding =
        item.player.bankrupt === prev.player.bankrupt && item.netWorth === prev.netWorth;
      if (!sameStanding) {
        currentRank = idx + 1;
      }
    }
    return {
      rank: currentRank,
      player: item.player,
      cash: item.cash,
      propertyValue: item.propertyValue,
      netWorth: item.netWorth,
      propertyCount: item.propertyCount,
      monopolyCount: item.monopolyCount,
      landmarkCount: item.landmarkCount,
      sharePercent:
        totalTableWealth > 0 ? Math.round((item.netWorth / totalTableWealth) * 100) : 0,
    };
  });
}

export function getMaxLiquidableCash(state: GameState, playerId: string): number {
  const player = getPlayerById(state, playerId);
  if (!player || player.bankrupt) return 0;
  let potential = player.cash;
  for (const idx of getPlayerOwnedSpaces(state, playerId)) {
    const space = BOARD_SPACES[idx];
    const own = state.ownership[idx];
    if (!space || !own) continue;
    if (!own.isLandmark && own.houses > 0 && space.houseCost) {
      potential += own.houses * Math.floor(space.houseCost / 2);
    }
    if (!own.isLandmark && !own.mortgaged && space.mortgageValue) {
      potential += space.mortgageValue;
    }
  }
  return potential;
}

export interface RollDiceOptions {
  gameMode?: GameMode;
  power?: number;
  parity?: DiceParityBoost | null;
}

export function rollDiceValues(
  rng: () => number = Math.random,
  options?: RollDiceOptions,
): DiceResult {
  if (options?.gameMode === 'tycoon_rush' && (options.parity || typeof options.power === 'number')) {
    const candidates: { d1: number; d2: number; weight: number }[] = [];
    const power = options.power;
    for (let d1 = 1; d1 <= 6; d1++) {
      for (let d2 = 1; d2 <= 6; d2++) {
        const total = d1 + d2;
        if (options.parity === 'odd' && total % 2 === 0) continue;
        if (options.parity === 'even' && total % 2 !== 0) continue;

        let weight = 1;
        if (typeof power === 'number') {
          if (power < 0.36 && total <= 6) weight = 4.2;
          else if (power >= 0.36 && power < 0.73 && total >= 6 && total <= 9) weight = 4.2;
          else if (power >= 0.73 && total >= 9) weight = 4.2;
        }
        candidates.push({ d1, d2, weight });
      }
    }
    if (candidates.length > 0) {
      const totalWeight = candidates.reduce((acc, c) => acc + c.weight, 0);
      let cursor = rng() * totalWeight;
      for (const c of candidates) {
        cursor -= c.weight;
        if (cursor <= 0) {
          return { d1: c.d1, d2: c.d2, total: c.d1 + c.d2, isDoubles: c.d1 === c.d2 };
        }
      }
      const last = candidates[candidates.length - 1];
      return { d1: last.d1, d2: last.d2, total: last.d1 + last.d2, isDoubles: last.d1 === last.d2 };
    }
  }

  const d1 = Math.floor(rng() * 6) + 1;
  const d2 = Math.floor(rng() * 6) + 1;
  return { d1, d2, total: d1 + d2, isDoubles: d1 === d2 };
}

export function setArmedParityBoost(state: GameState, parity: DiceParityBoost | null): GameState {
  if (state.gameMode !== 'tycoon_rush' || state.phase !== 'ROLL') return state;
  const player = getCurrentPlayer(state);
  if (!player || player.bankrupt) return state;
  if (parity !== null && player.oddEvenCharges <= 0) return state;
  return {
    ...state,
    armedParityBoost: state.armedParityBoost === parity ? null : parity,
  };
}

export interface MonopolyProgress {
  completedColorGroups: number;
  colorTarget: number;
  railroadsOwned: number;
  railroadTarget: number;
  bestLineOwned: number;
  bestLineTotal: number;
  bestLineLabel: string;
}

export function getPlayerMonopolyProgress(state: GameState, playerId: string): MonopolyProgress {
  const completedColorGroups = STREET_COLOR_GROUPS.filter((g) =>
    ownsFullColorGroup(state.ownership, playerId, g),
  ).length;
  const railroadsOwned = COLOR_GROUP_SPACES.railroad.filter(
    (idx) => state.ownership[idx]?.ownerId === playerId,
  ).length;

  let bestRatio = -1;
  let bestLineOwned = 0;
  let bestLineTotal = BOARD_LINES[0].spaces.length;
  let bestLineLabel = BOARD_LINES[0].label;

  for (const line of BOARD_LINES) {
    const owned = line.spaces.filter((idx) => state.ownership[idx]?.ownerId === playerId).length;
    const ratio = owned / line.spaces.length;
    if (ratio > bestRatio || (ratio === bestRatio && owned > bestLineOwned)) {
      bestRatio = ratio;
      bestLineOwned = owned;
      bestLineTotal = line.spaces.length;
      bestLineLabel = line.label;
    }
  }

  return {
    completedColorGroups,
    colorTarget: 3,
    railroadsOwned,
    railroadTarget: 4,
    bestLineOwned,
    bestLineTotal,
    bestLineLabel,
  };
}

export function checkTycoonVictory(state: GameState, priorityPlayerId?: string): GameState {
  if (state.gameMode !== 'tycoon_rush' || state.phase === 'GAME_OVER') return state;

  const activePlayers = state.players.filter((p) => !p.bankrupt);
  const ordered = priorityPlayerId
    ? [
        ...activePlayers.filter((p) => p.id === priorityPlayerId),
        ...activePlayers.filter((p) => p.id !== priorityPlayerId),
      ]
    : activePlayers;

  for (const player of ordered) {
    const completedSets = STREET_COLOR_GROUPS.filter((g) =>
      ownsFullColorGroup(state.ownership, player.id, g),
    );
    if (completedSets.length >= 3) {
      const reason = 'Triple Color Monopoly (3 Full Sets)';
      return appendLog(
        {
          ...state,
          phase: 'GAME_OVER',
          winnerId: player.id,
          victoryReason: reason,
          pendingPrompt: null,
          extraRollEarned: false,
        },
        `${player.name} wins instantly with a ${reason}!`,
        player.color,
      );
    }

    for (const line of BOARD_LINES) {
      if (line.spaces.every((idx) => state.ownership[idx]?.ownerId === player.id)) {
        const reason = `Line Monopoly (${line.label})`;
        return appendLog(
          {
            ...state,
            phase: 'GAME_OVER',
            winnerId: player.id,
            victoryReason: reason,
            pendingPrompt: null,
            extraRollEarned: false,
          },
          `${player.name} wins instantly with a ${reason}!`,
          player.color,
        );
      }
    }

    if (COLOR_GROUP_SPACES.railroad.every((idx) => state.ownership[idx]?.ownerId === player.id)) {
      const reason = 'Tourism Monopoly (All 4 Railroads)';
      return appendLog(
        {
          ...state,
          phase: 'GAME_OVER',
          winnerId: player.id,
          victoryReason: reason,
          pendingPrompt: null,
          extraRollEarned: false,
        },
        `${player.name} wins instantly with a ${reason}!`,
        player.color,
      );
    }
  }

  return state;
}

function updatePlayer(
  state: GameState,
  playerId: string,
  updater: (p: Player) => Player,
): GameState {
  return {
    ...state,
    players: state.players.map((p) => (p.id === playerId ? updater(p) : p)),
  };
}

export function payJailFine(state: GameState, playerId: string): GameState {
  const player = getPlayerById(state, playerId);
  if (!player || !player.inJail || player.cash < JAIL_FINE) return state;
  let next = updatePlayer(state, playerId, (p) => ({
    ...p,
    cash: p.cash - JAIL_FINE,
    inJail: false,
    jailTurns: 0,
  }));
  next = appendLog(next, `${player.name} paid $${JAIL_FINE} bail and left Jail.`, player.color);
  return next;
}

export function useGetOutOfJailCard(state: GameState, playerId: string): GameState {
  const player = getPlayerById(state, playerId);
  if (!player || !player.inJail || player.getOutOfJailCards <= 0) return state;
  let next = updatePlayer(state, playerId, (p) => ({
    ...p,
    getOutOfJailCards: p.getOutOfJailCards - 1,
    inJail: false,
    jailTurns: 0,
  }));
  next = appendLog(
    next,
    `${player.name} used a Get Out of Jail Free card.`,
    player.color,
  );
  return next;
}

export interface RollOutcome {
  state: GameState;
  shouldAnimateMove: boolean;
  fromPosition: number;
  toPosition: number;
  sentToJail: boolean;
  passedGo: boolean;
}

/**
 * Applies a dice roll during the ROLL phase.
 * If the player moves, state.phase becomes 'MOVING' until finishTokenMovement() is called.
 */
export function applyDiceRoll(state: GameState, dice: DiceResult): RollOutcome {
  const player = getCurrentPlayer(state);
  if (state.phase !== 'ROLL' || player.bankrupt) {
    return {
      state,
      shouldAnimateMove: false,
      fromPosition: player.position,
      toPosition: player.position,
      sentToJail: false,
      passedGo: false,
    };
  }

  const consumedParity =
    state.gameMode === 'tycoon_rush' &&
    state.armedParityBoost !== null &&
    player.oddEvenCharges > 0;

  let next: GameState = {
    ...state,
    lastDice: dice,
    extraRollEarned: false,
    pendingSpecialRentMultiplier: null,
    armedParityBoost: null,
  };

  if (consumedParity) {
    next = updatePlayer(next, player.id, (p) => ({
      ...p,
      oddEvenCharges: Math.max(0, p.oddEvenCharges - 1),
    }));
  }

  // Handling player currently in Jail
  if (player.inJail) {
    if (dice.isDoubles) {
      const fromPos = JAIL_SPACE_INDEX;
      const toPos = (fromPos + dice.total) % 40;
      next = updatePlayer(next, player.id, (p) => ({
        ...p,
        inJail: false,
        jailTurns: 0,
        position: toPos,
      }));
      next = {
        ...next,
        phase: 'MOVING',
        consecutiveDoubles: 0,
        extraRollEarned: false,
      };
      next = appendLog(
        next,
        `${player.name} rolled doubles (${dice.d1}+${dice.d2}) to escape Jail and moves to ${getSpaceDisplayName(toPos, state.gameMode)}.`,
        player.color,
      );
      return {
        state: next,
        shouldAnimateMove: true,
        fromPosition: fromPos,
        toPosition: toPos,
        sentToJail: false,
        passedGo: false,
      };
    }

    // Failed doubles in jail
    if (player.jailTurns >= 2) {
      // 3rd attempt: forced $50 fine and move
      const fromPos = JAIL_SPACE_INDEX;
      const toPos = (fromPos + dice.total) % 40;
      if (player.cash >= JAIL_FINE) {
        next = updatePlayer(next, player.id, (p) => ({
          ...p,
          cash: p.cash - JAIL_FINE,
          inJail: false,
          jailTurns: 0,
          position: toPos,
        }));
        next = {
          ...next,
          phase: 'MOVING',
          consecutiveDoubles: 0,
        };
        next = appendLog(
          next,
          `${player.name} rolled ${dice.d1}+${dice.d2} on turn 3 in Jail, paid $${JAIL_FINE} bail, and advances to ${getSpaceDisplayName(toPos, state.gameMode)}.`,
          player.color,
        );
        return {
          state: next,
          shouldAnimateMove: true,
          fromPosition: fromPos,
          toPosition: toPos,
          sentToJail: false,
          passedGo: false,
        };
      } else {
        // Needs to raise $50 bail first
        next = updatePlayer(next, player.id, (p) => ({
          ...p,
          inJail: false,
          jailTurns: 0,
          position: toPos,
        }));
        next = {
          ...next,
          phase: 'ACTION',
          pendingPrompt: {
            type: 'DEBT',
            debt: {
              debtorId: player.id,
              creditorId: null,
              amount: JAIL_FINE,
              reason: 'Mandatory $50 Jail bail (3rd turn)',
            },
          },
        };
        next = appendLog(
          next,
          `${player.name} must raise $${JAIL_FINE} for mandatory Jail bail.`,
          player.color,
        );
        return {
          state: next,
          shouldAnimateMove: false,
          fromPosition: fromPos,
          toPosition: toPos,
          sentToJail: false,
          passedGo: false,
        };
      }
    }

    // Still in jail, turn ends
    next = updatePlayer(next, player.id, (p) => ({
      ...p,
      jailTurns: p.jailTurns + 1,
    }));
    next = {
      ...next,
      phase: 'END_TURN',
      consecutiveDoubles: 0,
    };
    next = appendLog(
      next,
      `${player.name} rolled ${dice.d1}+${dice.d2} and remains in Jail (turn ${player.jailTurns + 1}/3).`,
      player.color,
    );
    return {
      state: next,
      shouldAnimateMove: false,
      fromPosition: JAIL_SPACE_INDEX,
      toPosition: JAIL_SPACE_INDEX,
      sentToJail: false,
      passedGo: false,
    };
  }

  // Normal roll outside jail
  const newDoubles = dice.isDoubles ? state.consecutiveDoubles + 1 : 0;
  if (newDoubles >= 3) {
    next = updatePlayer(next, player.id, (p) => ({
      ...p,
      position: JAIL_SPACE_INDEX,
      inJail: true,
      jailTurns: 0,
    }));
    next = {
      ...next,
      phase: 'END_TURN',
      consecutiveDoubles: 0,
      extraRollEarned: false,
    };
    next = appendLog(
      next,
      `${player.name} rolled three consecutive doubles (${dice.d1}+${dice.d2}) and was sent directly to Jail!`,
      player.color,
    );
    return {
      state: next,
      shouldAnimateMove: false,
      fromPosition: player.position,
      toPosition: JAIL_SPACE_INDEX,
      sentToJail: true,
      passedGo: false,
    };
  }

  const fromPos = player.position;
  const rawNext = fromPos + dice.total;
  const passedGo = rawNext >= 40;
  const toPos = rawNext % 40;
  const goSalary = getGoSalary(next);

  next = updatePlayer(next, player.id, (p) => ({
    ...p,
    position: toPos,
    cash: passedGo ? p.cash + goSalary : p.cash,
  }));
  next = {
    ...next,
    phase: 'MOVING',
    consecutiveDoubles: newDoubles,
    extraRollEarned: dice.isDoubles,
  };

  const doublesNote = dice.isDoubles ? ' (Doubles!)' : '';
  const goNote = passedGo ? ` Passed GO (+$${goSalary}).` : '';
  next = appendLog(
    next,
    `${player.name} rolled ${dice.d1}+${dice.d2}=${dice.total}${doublesNote}.${goNote}`,
    player.color,
  );

  return {
    state: next,
    shouldAnimateMove: true,
    fromPosition: fromPos,
    toPosition: toPos,
    sentToJail: false,
    passedGo,
  };
}

/**
 * Called after token finishes hopping to its landed space.
 */
export function resolveLandedSpace(state: GameState): GameState {
  const player = getCurrentPlayer(state);
  const space = BOARD_SPACES[player.position];
  if (!space || player.bankrupt) {
    return { ...state, phase: 'END_TURN' };
  }

  const nextPhaseAfterNoAction: GameState['phase'] = state.extraRollEarned ? 'ROLL' : 'END_TURN';
  const isTycoon = state.gameMode === 'tycoon_rush';

  switch (space.kind) {
    case 'go': {
      if (isTycoon && getPlayerOwnedSpaces(state, player.id).length > 0) {
        return appendLog(
          {
            ...state,
            phase: 'ACTION',
            pendingPrompt: { type: 'FESTIVAL_PICK', playerId: player.id },
          },
          `${player.name} landed on GO — choose a property to host a Festival!`,
          player.color,
        );
      }
      return { ...state, phase: nextPhaseAfterNoAction };
    }

    case 'jail': {
      return appendLog(
        { ...state, phase: nextPhaseAfterNoAction },
        `${player.name} is Just Visiting Jail.`,
        player.color,
      );
    }

    case 'free_parking': {
      if (isTycoon) {
        return appendLog(
          {
            ...state,
            phase: 'ACTION',
            pendingPrompt: { type: 'WORLD_TRAVEL', playerId: player.id },
          },
          `${player.name} boarded World Travel! Pick any board space to fly to.`,
          player.color,
        );
      }
      return appendLog(
        { ...state, phase: nextPhaseAfterNoAction },
        `${player.name} rests at Free Parking.`,
        player.color,
      );
    }

    case 'go_to_jail': {
      let next = updatePlayer(state, player.id, (p) => ({
        ...p,
        position: JAIL_SPACE_INDEX,
        inJail: true,
        jailTurns: 0,
      }));
      next = {
        ...next,
        phase: 'END_TURN',
        consecutiveDoubles: 0,
        extraRollEarned: false,
      };
      next = appendLog(next, `${player.name} landed on Go To Jail!`, player.color);
      return next;
    }

    case 'tax': {
      const amount = space.taxAmount ?? 100;
      return chargePlayer(state, player.id, null, amount, space.name);
    }

    case 'chance':
    case 'community_chest': {
      return drawDeckCard(state, space.kind);
    }

    case 'street':
    case 'railroad':
    case 'utility': {
      const own = state.ownership[space.index];
      if (!own) {
        if (isTycoon) {
          return {
            ...state,
            phase: 'ACTION',
            pendingPrompt: {
              type: 'TYCOON_BUILD',
              spaceIndex: space.index,
              playerId: player.id,
              isUpgrade: false,
            },
          };
        }
        return {
          ...state,
          phase: 'ACTION',
          pendingPrompt: {
            type: 'BUY_OR_AUCTION',
            spaceIndex: space.index,
            playerId: player.id,
          },
        };
      }
      if (own.ownerId === player.id) {
        if (isTycoon && space.kind === 'street' && !own.mortgaged) {
          if (!own.isLandmark) {
            return {
              ...state,
              phase: 'ACTION',
              pendingPrompt: {
                type: 'TYCOON_BUILD',
                spaceIndex: space.index,
                playerId: player.id,
                isUpgrade: true,
              },
            };
          }
          const bonus = 50;
          let rewarded = updatePlayer(state, player.id, (p) => ({
            ...p,
            cash: p.cash + bonus,
          }));
          rewarded = { ...rewarded, phase: nextPhaseAfterNoAction };
          return appendLog(
            rewarded,
            `${player.name} visited their ${space.name} Landmark (+$${bonus} patronage dividend).`,
            player.color,
          );
        }
        return appendLog(
          { ...state, phase: nextPhaseAfterNoAction },
          `${player.name} landed on their own ${space.name}.`,
          player.color,
        );
      }
      if (own.mortgaged) {
        return appendLog(
          { ...state, phase: nextPhaseAfterNoAction },
          `${space.name} is mortgaged — no rent owed.`,
          player.color,
        );
      }
      const owner = getPlayerById(state, own.ownerId);
      const diceTotal = state.lastDice?.total ?? 7;
      const rent = calculateRent(
        state,
        space.index,
        diceTotal,
        state.pendingSpecialRentMultiplier,
      );
      const cleared = { ...state, pendingSpecialRentMultiplier: null };

      if (isTycoon && player.angelCards > 0 && rent > 0) {
        return {
          ...cleared,
          phase: 'ACTION',
          pendingPrompt: {
            type: 'ANGEL_DEFENSE',
            spaceIndex: space.index,
            debtorId: player.id,
            creditorId: own.ownerId,
            rentAmount: rent,
          },
        };
      }

      const afterRent = chargePlayer(
        cleared,
        player.id,
        own.ownerId,
        rent,
        `Rent for ${space.name} (${owner?.name ?? 'Owner'})`,
      );

      if (isTycoon && afterRent.pendingPrompt === null && isTycoonTakeoverEligible(space, own)) {
        const takeoverCost = getTycoonTakeoverCost(space, own);
        const updatedPlayer = getPlayerById(afterRent, player.id);
        if (updatedPlayer && !updatedPlayer.bankrupt && updatedPlayer.cash >= takeoverCost) {
          const landmarkUpgradeCost =
            space.kind === 'street' && own.houses >= 3 ? getTycoonLandmarkCost(space) : null;
          return {
            ...afterRent,
            phase: 'ACTION',
            pendingPrompt: {
              type: 'TAKEOVER',
              spaceIndex: space.index,
              playerId: player.id,
              fromOwnerId: own.ownerId,
              cost: takeoverCost,
              landmarkUpgradeCost,
            },
          };
        }
      }

      return afterRent;
    }
  }
}

export function chargePlayer(
  state: GameState,
  debtorId: string,
  creditorId: string | null,
  amount: number,
  reason: string,
): GameState {
  const debtor = getPlayerById(state, debtorId);
  if (!debtor || debtor.bankrupt || amount <= 0) {
    return { ...state, phase: state.extraRollEarned ? 'ROLL' : 'END_TURN' };
  }

  if (debtor.cash >= amount) {
    let next = updatePlayer(state, debtorId, (p) => ({
      ...p,
      cash: p.cash - amount,
    }));
    if (creditorId) {
      next = updatePlayer(next, creditorId, (p) => ({
        ...p,
        cash: p.cash + amount,
      }));
    }
    const creditor = creditorId ? getPlayerById(next, creditorId) : null;
    next = {
      ...next,
      phase: next.extraRollEarned ? 'ROLL' : 'END_TURN',
      pendingPrompt: null,
    };
    next = appendLog(
      next,
      creditor
        ? `${debtor.name} paid $${amount} to ${creditor.name} (${reason}).`
        : `${debtor.name} paid $${amount} to the Bank (${reason}).`,
      debtor.color,
    );
    return next;
  }

  // Insufficient liquid cash -> enter DEBT prompt so player can mortgage/sell or declare bankruptcy
  const debt: PendingDebt = { debtorId, creditorId, amount, reason };
  let next: GameState = {
    ...state,
    phase: 'ACTION',
    pendingPrompt: { type: 'DEBT', debt },
  };
  next = appendLog(
    next,
    `${debtor.name} owes $${amount} (${reason}) and must raise funds or declare bankruptcy.`,
    debtor.color,
  );
  return next;
}

export function settlePendingDebt(state: GameState): GameState {
  if (state.pendingPrompt?.type !== 'DEBT') return state;
  const { debtorId, creditorId, amount, reason } = state.pendingPrompt.debt;
  const debtor = getPlayerById(state, debtorId);
  if (!debtor || debtor.cash < amount) return state;

  let next = updatePlayer(state, debtorId, (p) => ({
    ...p,
    cash: p.cash - amount,
  }));
  if (creditorId) {
    next = updatePlayer(next, creditorId, (p) => ({
      ...p,
      cash: p.cash + amount,
    }));
  }
  const creditor = creditorId ? getPlayerById(next, creditorId) : null;
  next = {
    ...next,
    pendingPrompt: null,
    phase: next.extraRollEarned ? 'ROLL' : 'END_TURN',
  };
  next = appendLog(
    next,
    creditor
      ? `${debtor.name} settled $${amount} debt to ${creditor.name} (${reason}).`
      : `${debtor.name} settled $${amount} debt to the Bank (${reason}).`,
    debtor.color,
  );
  return next;
}

export function canTakeTycoonBankLoan(state: GameState, playerId: string): boolean {
  if (state.gameMode !== 'tycoon_rush' || state.phase === 'GAME_OVER') return false;
  const player = getPlayerById(state, playerId);
  return Boolean(player && !player.bankrupt && !player.bankLoanUsed);
}

export function takeTycoonBankLoan(state: GameState, playerId: string): GameState {
  if (!canTakeTycoonBankLoan(state, playerId)) return state;
  const player = getPlayerById(state, playerId);
  if (!player) return state;

  let next = updatePlayer(state, playerId, (p) => ({
    ...p,
    cash: p.cash + TYCOON_BANK_LOAN_AMOUNT,
    bankLoanUsed: true,
  }));
  next = appendLog(
    next,
    `${player.name} drew an emergency $${TYCOON_BANK_LOAN_AMOUNT.toLocaleString()} Bank Loan!`,
    player.color,
  );
  return next;
}

export function declareBankruptcy(state: GameState, playerId: string, creditorId: string | null): GameState {
  const debtor = getPlayerById(state, playerId);
  if (!debtor || debtor.bankrupt) return state;

  const ownedSpaces = getPlayerOwnedSpaces(state, playerId);
  const nextOwnership = { ...state.ownership };
  let liquidatedCash = Math.max(0, debtor.cash);

  // Liquidate all buildings first
  for (const idx of ownedSpaces) {
    const own = nextOwnership[idx];
    const space = BOARD_SPACES[idx];
    if (own && own.houses > 0 && space.houseCost) {
      liquidatedCash += own.houses * Math.floor(space.houseCost / 2);
      nextOwnership[idx] = { ...own, houses: 0 };
    }
  }

  let nextFestivalSpace = state.festivalSpaceIndex;
  let nextFestivalMult = state.festivalMultiplier;

  if (creditorId) {
    for (const idx of ownedSpaces) {
      const own = nextOwnership[idx];
      if (own) {
        nextOwnership[idx] = { ...own, ownerId: creditorId, houses: 0, isLandmark: false };
      }
    }
  } else {
    for (const idx of ownedSpaces) {
      delete nextOwnership[idx];
      if (nextFestivalSpace === idx) {
        nextFestivalSpace = null;
        nextFestivalMult = 1;
      }
    }
  }

  let next: GameState = {
    ...state,
    ownership: nextOwnership,
    pendingPrompt: null,
    extraRollEarned: false,
    consecutiveDoubles: 0,
    festivalSpaceIndex: nextFestivalSpace,
    festivalMultiplier: nextFestivalMult,
  };

  next = updatePlayer(next, playerId, (p) => ({
    ...p,
    cash: 0,
    getOutOfJailCards: 0,
    angelCards: 0,
    oddEvenCharges: 0,
    bankrupt: true,
    inJail: false,
  }));

  if (creditorId) {
    next = updatePlayer(next, creditorId, (p) => ({
      ...p,
      cash: p.cash + liquidatedCash,
      getOutOfJailCards: p.getOutOfJailCards + debtor.getOutOfJailCards,
    }));
  }

  const creditor = creditorId ? getPlayerById(next, creditorId) : null;
  next = appendLog(
    next,
    creditor
      ? `${debtor.name} declared bankruptcy! Assets transferred to ${creditor.name}.`
      : `${debtor.name} declared bankruptcy! All properties returned to the Bank.`,
    debtor.color,
  );

  // Check win condition
  const remaining = next.players.filter((p) => !p.bankrupt);
  if (remaining.length <= 1) {
    const winner = remaining[0] ?? null;
    next = {
      ...next,
      phase: 'GAME_OVER',
      winnerId: winner?.id ?? null,
      victoryReason: 'Last Tycoon Standing',
    };
    if (winner) {
      next = appendLog(next, `${winner.name} wins the championship!`, winner.color);
    }
    return next;
  }

  if (creditorId) {
    next = checkTycoonVictory(next, creditorId);
    if (next.phase === 'GAME_OVER') return next;
  }

  return endTurn(next);
}

export function drawDeckCard(state: GameState, deck: 'chance' | 'community_chest'): GameState {
  const player = getCurrentPlayer(state);
  const deckList = deck === 'chance' ? [...state.chanceDeck] : [...state.communityDeck];
  const cardId = deckList.shift();
  if (!cardId) return { ...state, phase: state.extraRollEarned ? 'ROLL' : 'END_TURN' };
  const card: DeckCard | undefined = ALL_CARDS_BY_ID[cardId];
  if (!card) return { ...state, phase: state.extraRollEarned ? 'ROLL' : 'END_TURN' };

  // Re-insert card at bottom of deck (unless GOOJF, which still cycles safely when returned)
  deckList.push(cardId);

  const next: GameState = {
    ...state,
    chanceDeck: deck === 'chance' ? deckList : state.chanceDeck,
    communityDeck: deck === 'community_chest' ? deckList : state.communityDeck,
    phase: 'ACTION',
    pendingPrompt: {
      type: 'CARD',
      drawn: {
        card,
        playerId: player.id,
        applied: false,
      },
    },
  };

  return appendLog(
    next,
    `${player.name} drew ${deck === 'chance' ? 'Chance' : 'Community Chest'}: "${card.title}"`,
    player.color,
  );
}

export interface CardApplyOutcome {
  state: GameState;
  moved: boolean;
  fromPosition: number;
  toPosition: number;
  sentToJail: boolean;
}

export function applyDrawnCard(state: GameState): CardApplyOutcome {
  const player = getCurrentPlayer(state);
  if (state.pendingPrompt?.type !== 'CARD') {
    return {
      state,
      moved: false,
      fromPosition: player.position,
      toPosition: player.position,
      sentToJail: false,
    };
  }

  const { card } = state.pendingPrompt.drawn;
  const cleared: GameState = { ...state, pendingPrompt: null };
  const fromPos = player.position;
  const finishPhase = cleared.extraRollEarned ? 'ROLL' : 'END_TURN';

  switch (card.effect.type) {
    case 'bank_delta': {
      const amt = card.effect.amount;
      if (amt >= 0) {
        let next = updatePlayer(cleared, player.id, (p) => ({ ...p, cash: p.cash + amt }));
        next = { ...next, phase: finishPhase };
        next = appendLog(next, `${player.name} collected $${amt} from the Bank.`, player.color);
        return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
      }
      const next = chargePlayer(cleared, player.id, null, Math.abs(amt), card.title);
      return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
    }

    case 'each_player_delta': {
      const delta = card.effect.amountPerPlayer;
      const others = cleared.players.filter((p) => !p.bankrupt && p.id !== player.id);
      if (delta > 0) {
        let totalCollected = 0;
        let next = cleared;
        for (const other of others) {
          const paid = Math.min(other.cash, delta);
          totalCollected += paid;
          next = updatePlayer(next, other.id, (p) => ({ ...p, cash: p.cash - paid }));
        }
        next = updatePlayer(next, player.id, (p) => ({ ...p, cash: p.cash + totalCollected }));
        next = { ...next, phase: finishPhase };
        next = appendLog(
          next,
          `${player.name} collected $${totalCollected} from other players.`,
          player.color,
        );
        return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
      } else {
        const perPlayer = Math.abs(delta);
        const totalOwed = perPlayer * others.length;
        if (player.cash >= totalOwed) {
          let next = updatePlayer(cleared, player.id, (p) => ({ ...p, cash: p.cash - totalOwed }));
          for (const other of others) {
            next = updatePlayer(next, other.id, (p) => ({ ...p, cash: p.cash + perPlayer }));
          }
          next = { ...next, phase: finishPhase };
          next = appendLog(
            next,
            `${player.name} paid $${perPlayer} to each opponent ($${totalOwed} total).`,
            player.color,
          );
          return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
        }
        const next = chargePlayer(cleared, player.id, null, totalOwed, card.title);
        return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
      }
    }

    case 'repairs': {
      let housesCount = 0;
      let hotelsCount = 0;
      for (const idx of getPlayerOwnedSpaces(cleared, player.id)) {
        const own = cleared.ownership[idx];
        if (!own) continue;
        if (
          own.houses === 5 ||
          (cleared.gameMode === 'tycoon_rush' && (own.houses >= 3 || own.isLandmark))
        ) {
          hotelsCount += 1;
        } else {
          housesCount += own.houses;
        }
      }
      const totalCost =
        housesCount * card.effect.perHouse + hotelsCount * card.effect.perHotel;
      if (totalCost === 0) {
        const next = appendLog(
          { ...cleared, phase: finishPhase },
          `${player.name} owns no buildings — $0 repair assessment.`,
          player.color,
        );
        return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
      }
      const next = chargePlayer(
        cleared,
        player.id,
        null,
        totalCost,
        `${card.title} (${housesCount}H, ${hotelsCount} Hotels)`,
      );
      return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
    }

    case 'get_out_of_jail_free': {
      let next = updatePlayer(cleared, player.id, (p) => ({
        ...p,
        getOutOfJailCards: p.getOutOfJailCards + 1,
      }));
      next = { ...next, phase: finishPhase };
      next = appendLog(next, `${player.name} kept a Get Out of Jail Free card.`, player.color);
      return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
    }

    case 'grant_angel_card': {
      let next = updatePlayer(cleared, player.id, (p) => ({
        ...p,
        angelCards: p.angelCards + 1,
      }));
      next = { ...next, phase: finishPhase };
      next = appendLog(next, `${player.name} received an Angel Card (waive any 1 rent)!`, player.color);
      return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
    }

    case 'host_festival': {
      const owned = getPlayerOwnedSpaces(cleared, player.id);
      if (owned.length > 0) {
        const next: GameState = {
          ...cleared,
          phase: 'ACTION',
          pendingPrompt: { type: 'FESTIVAL_PICK', playerId: player.id },
        };
        return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
      }
      let next = updatePlayer(cleared, player.id, (p) => ({ ...p, cash: p.cash + 150 }));
      next = { ...next, phase: finishPhase };
      next = appendLog(next, `${player.name} owned no deeds yet and received a $150 festival grant.`, player.color);
      return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
    }

    case 'world_travel': {
      const next: GameState = {
        ...cleared,
        phase: 'ACTION',
        pendingPrompt: { type: 'WORLD_TRAVEL', playerId: player.id },
      };
      return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
    }

    case 'mini_game': {
      const miniGame: MiniGameState = {
        playerId: player.id,
        currentPot: 0,
        round: 1,
        status: 'ready',
        lastFlip: null,
        lastChoice: null,
      };
      const next: GameState = {
        ...cleared,
        phase: 'ACTION',
        pendingPrompt: { type: 'MINI_GAME', miniGame },
      };
      return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
    }

    case 'free_upgrade': {
      const maxTier = cleared.gameMode === 'tycoon_rush' ? 3 : 5;
      const eligible = getPlayerOwnedSpaces(cleared, player.id)
        .filter((idx) => {
          const sp = BOARD_SPACES[idx];
          const own = cleared.ownership[idx];
          return sp?.kind === 'street' && own && !own.mortgaged && !own.isLandmark && own.houses < maxTier;
        })
        .sort((a, b) => (BOARD_SPACES[b].price ?? 0) - (BOARD_SPACES[a].price ?? 0));

      if (eligible.length > 0) {
        const targetIdx = eligible[0];
        const own = cleared.ownership[targetIdx];
        const newHouses = own.houses + 1;
        let next: GameState = {
          ...cleared,
          ownership: {
            ...cleared.ownership,
            [targetIdx]: { ...own, houses: newHouses },
          },
          phase: finishPhase,
        };
        const label =
          cleared.gameMode === 'tycoon_rush'
            ? getTycoonTierLabel(newHouses)
            : newHouses === 5
              ? 'Hotel'
              : `House #${newHouses}`;
        next = appendLog(
          next,
          `${player.name} received a free upgrade on ${BOARD_SPACES[targetIdx].name} (${label})!`,
          player.color,
        );
        return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
      }

      let next = updatePlayer(cleared, player.id, (p) => ({ ...p, cash: p.cash + 150 }));
      next = { ...next, phase: finishPhase };
      next = appendLog(next, `${player.name} received a $150 renovation grant.`, player.color);
      return { state: next, moved: false, fromPosition: fromPos, toPosition: fromPos, sentToJail: false };
    }

    case 'go_to_jail': {
      let next = updatePlayer(cleared, player.id, (p) => ({
        ...p,
        position: JAIL_SPACE_INDEX,
        inJail: true,
        jailTurns: 0,
      }));
      next = {
        ...next,
        phase: 'END_TURN',
        consecutiveDoubles: 0,
        extraRollEarned: false,
      };
      next = appendLog(next, `${player.name} was sent directly to Jail!`, player.color);
      return {
        state: next,
        moved: false,
        fromPosition: fromPos,
        toPosition: JAIL_SPACE_INDEX,
        sentToJail: true,
      };
    }

    case 'advance_to': {
      const target = card.effect.spaceIndex;
      const passedGo =
        (card.effect.collectGoIfPassed ?? true) && (target <= fromPos || target === 0);
      const goSalary = getGoSalary(cleared);
      let next = updatePlayer(cleared, player.id, (p) => ({
        ...p,
        position: target,
        cash: passedGo ? p.cash + goSalary : p.cash,
      }));
      next = { ...next, phase: 'MOVING' };
      if (passedGo) {
        next = appendLog(next, `${player.name} passed GO and collected $${goSalary}.`, player.color);
      }
      return {
        state: next,
        moved: true,
        fromPosition: fromPos,
        toPosition: target,
        sentToJail: false,
      };
    }

    case 'advance_nearest': {
      const targets =
        card.effect.kind === 'railroad'
          ? COLOR_GROUP_SPACES.railroad
          : COLOR_GROUP_SPACES.utility;
      let target = targets.find((t) => t > fromPos);
      let passedGo = false;
      if (target === undefined) {
        target = targets[0];
        passedGo = true;
      }
      const goSalary = getGoSalary(cleared);
      let next = updatePlayer(cleared, player.id, (p) => ({
        ...p,
        position: target!,
        cash: passedGo ? p.cash + goSalary : p.cash,
      }));
      next = {
        ...next,
        phase: 'MOVING',
        pendingSpecialRentMultiplier: card.effect.rentMultiplier ?? null,
      };
      if (passedGo) {
        next = appendLog(next, `${player.name} passed GO and collected $${goSalary}.`, player.color);
      }
      return {
        state: next,
        moved: true,
        fromPosition: fromPos,
        toPosition: target,
        sentToJail: false,
      };
    }

    case 'move_relative': {
      const target = (fromPos + card.effect.delta + 40) % 40;
      const next = {
        ...updatePlayer(cleared, player.id, (p) => ({ ...p, position: target })),
        phase: 'MOVING' as const,
      };
      return {
        state: next,
        moved: true,
        fromPosition: fromPos,
        toPosition: target,
        sentToJail: false,
      };
    }
  }
}

export function buyPromptProperty(state: GameState): GameState {
  if (state.pendingPrompt?.type !== 'BUY_OR_AUCTION') return state;
  const { spaceIndex, playerId } = state.pendingPrompt;
  const player = getPlayerById(state, playerId);
  const space = BOARD_SPACES[spaceIndex];
  if (!player || !space || !space.price || player.cash < space.price) return state;
  if (state.ownership[spaceIndex]) return state;

  let next = updatePlayer(state, playerId, (p) => ({
    ...p,
    cash: p.cash - space.price!,
  }));
  next = {
    ...next,
    ownership: {
      ...next.ownership,
      [spaceIndex]: { ownerId: playerId, houses: 0, mortgaged: false },
    },
    pendingPrompt: null,
    phase: next.extraRollEarned ? 'ROLL' : 'END_TURN',
  };
  next = appendLog(
    next,
    `${player.name} purchased ${space.name} for $${space.price}.`,
    player.color,
  );
  return next;
}

export function startAuctionFromPrompt(state: GameState): GameState {
  if (state.pendingPrompt?.type !== 'BUY_OR_AUCTION') return state;
  const { spaceIndex } = state.pendingPrompt;
  const space = BOARD_SPACES[spaceIndex];
  const activeBidders = state.players.filter((p) => !p.bankrupt).map((p) => p.id);
  if (activeBidders.length === 0) {
    return {
      ...state,
      pendingPrompt: null,
      phase: state.extraRollEarned ? 'ROLL' : 'END_TURN',
    };
  }

  const auction: AuctionState = {
    spaceIndex,
    currentBid: 0,
    highestBidderId: null,
    activeBidderIds: activeBidders,
    currentTurnBidderId: activeBidders[0],
    passedPlayerIds: [],
    statusMessage: `Auction opened for ${space.name} (List $${space.price ?? 0}).`,
  };

  let next: GameState = {
    ...state,
    phase: 'ACTION',
    pendingPrompt: { type: 'AUCTION', auction },
  };
  next = appendLog(next, `Auction started for ${space.name}.`);
  return next;
}

export function placeAuctionBid(
  state: GameState,
  bidderId: string,
  amount: number,
): GameState {
  if (state.pendingPrompt?.type !== 'AUCTION') return state;
  const auction = state.pendingPrompt.auction;
  if (auction.currentTurnBidderId !== bidderId) return state;

  const bidder = getPlayerById(state, bidderId);
  const minBid = auction.currentBid === 0 ? 10 : auction.currentBid + 10;
  if (!bidder || amount < minBid || amount > bidder.cash) return state;

  const remaining = auction.activeBidderIds.filter(
    (id) => !auction.passedPlayerIds.includes(id),
  );
  const currentIdx = remaining.indexOf(bidderId);
  const nextBidderId = remaining[(currentIdx + 1) % remaining.length];

  // If only one active bidder remains, they win immediately
  if (remaining.length === 1) {
    return finalizeAuction(state, bidderId, amount);
  }

  const nextAuction: AuctionState = {
    ...auction,
    currentBid: amount,
    highestBidderId: bidderId,
    currentTurnBidderId: nextBidderId,
    statusMessage: `${bidder.name} bid $${amount}.`,
  };

  return {
    ...state,
    pendingPrompt: { type: 'AUCTION', auction: nextAuction },
  };
}

export function passAuctionTurn(state: GameState, bidderId: string): GameState {
  if (state.pendingPrompt?.type !== 'AUCTION') return state;
  const auction = state.pendingPrompt.auction;
  if (auction.currentTurnBidderId !== bidderId) return state;

  const bidder = getPlayerById(state, bidderId);
  const passed = [...auction.passedPlayerIds, bidderId];
  const remaining = auction.activeBidderIds.filter((id) => !passed.includes(id));

  // Everyone passed with no bids
  if (remaining.length === 0) {
    const space = BOARD_SPACES[auction.spaceIndex];
    let next: GameState = {
      ...state,
      pendingPrompt: null,
      phase: state.extraRollEarned ? 'ROLL' : 'END_TURN',
    };
    next = appendLog(next, `Auction ended with no bids. ${space.name} remains unowned.`);
    return next;
  }

  // Only 1 remaining and they already hold the highest bid -> sold!
  if (remaining.length === 1 && auction.highestBidderId === remaining[0]) {
    return finalizeAuction(state, remaining[0], auction.currentBid);
  }

  const oldRemaining = auction.activeBidderIds.filter(
    (id) => !auction.passedPlayerIds.includes(id),
  );
  const oldIdx = oldRemaining.indexOf(bidderId);
  const nextBidderId = remaining[oldIdx % remaining.length];

  const nextAuction: AuctionState = {
    ...auction,
    passedPlayerIds: passed,
    currentTurnBidderId: nextBidderId,
    statusMessage: `${bidder?.name ?? 'Player'} passed.`,
  };

  return {
    ...state,
    pendingPrompt: { type: 'AUCTION', auction: nextAuction },
  };
}

function finalizeAuction(
  state: GameState,
  winnerId: string,
  winningBid: number,
): GameState {
  if (state.pendingPrompt?.type !== 'AUCTION') return state;
  const { spaceIndex } = state.pendingPrompt.auction;
  const winner = getPlayerById(state, winnerId);
  const space = BOARD_SPACES[spaceIndex];
  if (!winner || !space) return state;

  let next = updatePlayer(state, winnerId, (p) => ({
    ...p,
    cash: p.cash - winningBid,
  }));
  next = {
    ...next,
    ownership: {
      ...next.ownership,
      [spaceIndex]: { ownerId: winnerId, houses: 0, mortgaged: false },
    },
    pendingPrompt: null,
    phase: next.extraRollEarned ? 'ROLL' : 'END_TURN',
  };
  next = appendLog(
    next,
    `Sold! ${winner.name} won ${space.name} at auction for $${winningBid}.`,
    winner.color,
  );
  return next;
}

export function buildHouseOnSpace(
  state: GameState,
  playerId: string,
  spaceIndex: number,
): GameState {
  if (!canBuildOnSpace(state, playerId, spaceIndex)) return state;
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  const player = getPlayerById(state, playerId);
  if (!player || !space.houseCost || !own) return state;

  const newHouses = own.houses + 1;
  let next = updatePlayer(state, playerId, (p) => ({
    ...p,
    cash: p.cash - space.houseCost!,
  }));
  next = {
    ...next,
    ownership: {
      ...next.ownership,
      [spaceIndex]: { ...own, houses: newHouses },
    },
  };
  const label =
    state.gameMode === 'tycoon_rush'
      ? `a ${getTycoonTierLabel(newHouses)}`
      : newHouses === 5
        ? 'a Hotel'
        : `House #${newHouses}`;
  next = appendLog(
    next,
    `${player.name} built ${label} on ${space.name} ($${space.houseCost}).`,
    player.color,
  );
  return next;
}

export function sellHouseOnSpace(
  state: GameState,
  playerId: string,
  spaceIndex: number,
): GameState {
  if (!canSellOnSpace(state, playerId, spaceIndex)) return state;
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  const player = getPlayerById(state, playerId);
  if (!player || !space.houseCost || !own) return state;

  const refund = Math.floor(space.houseCost / 2);
  const soldLabel =
    state.gameMode === 'tycoon_rush'
      ? getTycoonTierLabel(own.houses)
      : own.houses === 5
        ? 'Hotel'
        : 'House';
  let next = updatePlayer(state, playerId, (p) => ({
    ...p,
    cash: p.cash + refund,
  }));
  next = {
    ...next,
    ownership: {
      ...next.ownership,
      [spaceIndex]: { ...own, houses: own.houses - 1 },
    },
  };
  next = appendLog(
    next,
    `${player.name} sold a ${soldLabel} on ${space.name} (+$${refund}).`,
    player.color,
  );
  return next;
}

export function mortgageSpace(
  state: GameState,
  playerId: string,
  spaceIndex: number,
): GameState {
  if (!canMortgageSpace(state, playerId, spaceIndex)) return state;
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  const player = getPlayerById(state, playerId);
  if (!player || !space.mortgageValue || !own) return state;

  let next = updatePlayer(state, playerId, (p) => ({
    ...p,
    cash: p.cash + space.mortgageValue!,
  }));
  next = {
    ...next,
    ownership: {
      ...next.ownership,
      [spaceIndex]: { ...own, mortgaged: true },
    },
  };
  next = appendLog(
    next,
    `${player.name} mortgaged ${space.name} for $${space.mortgageValue}.`,
    player.color,
  );
  return next;
}

export function unmortgageSpace(
  state: GameState,
  playerId: string,
  spaceIndex: number,
): GameState {
  if (!canUnmortgageSpace(state, playerId, spaceIndex)) return state;
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  const player = getPlayerById(state, playerId);
  if (!player || !own) return state;

  const cost = getUnmortgageCost(space);
  let next = updatePlayer(state, playerId, (p) => ({
    ...p,
    cash: p.cash - cost,
  }));
  next = {
    ...next,
    ownership: {
      ...next.ownership,
      [spaceIndex]: { ...own, mortgaged: false },
    },
  };
  next = appendLog(
    next,
    `${player.name} unmortgaged ${space.name} for $${cost}.`,
    player.color,
  );
  return next;
}

export function executeTradeOffer(state: GameState, offer: TradeOffer): GameState {
  const from = getPlayerById(state, offer.fromPlayerId);
  const to = getPlayerById(state, offer.toPlayerId);
  if (!from || !to || from.id === to.id || from.bankrupt || to.bankrupt) return state;
  if (
    !Number.isFinite(offer.offerCash) ||
    !Number.isFinite(offer.requestCash) ||
    !Number.isInteger(offer.offerJailCards) ||
    !Number.isInteger(offer.requestJailCards)
  ) {
    return state;
  }
  const offerCash = Math.floor(offer.offerCash);
  const requestCash = Math.floor(offer.requestCash);
  if (offerCash < 0 || requestCash < 0 || offer.offerJailCards < 0 || offer.requestJailCards < 0) {
    return state;
  }
  if (from.cash < offerCash || to.cash < requestCash) return state;
  if (
    from.getOutOfJailCards < offer.offerJailCards ||
    to.getOutOfJailCards < offer.requestJailCards
  ) {
    return state;
  }

  const offerProps = Array.from(new Set(offer.offerProperties));
  const requestProps = Array.from(new Set(offer.requestProperties));

  const hasOfferSide = offerCash > 0 || offerProps.length > 0 || offer.offerJailCards > 0;
  const hasRequestSide = requestCash > 0 || requestProps.length > 0 || offer.requestJailCards > 0;
  if (!hasOfferSide || !hasRequestSide) {
    return state;
  }

  for (const idx of offerProps) {
    if (!canTradeSpace(state, from.id, idx)) return state;
  }
  for (const idx of requestProps) {
    if (!canTradeSpace(state, to.id, idx)) return state;
  }

  const nextOwnership = { ...state.ownership };
  for (const idx of offerProps) {
    nextOwnership[idx] = { ...nextOwnership[idx], ownerId: to.id };
  }
  for (const idx of requestProps) {
    nextOwnership[idx] = { ...nextOwnership[idx], ownerId: from.id };
  }

  let next: GameState = {
    ...state,
    ownership: nextOwnership,
    pendingPrompt:
      state.pendingPrompt?.type === 'TRADE_RESPONSE' ? null : state.pendingPrompt,
  };

  next = updatePlayer(next, from.id, (p) => ({
    ...p,
    cash: p.cash - offerCash + requestCash,
    getOutOfJailCards: p.getOutOfJailCards - offer.offerJailCards + offer.requestJailCards,
  }));
  next = updatePlayer(next, to.id, (p) => ({
    ...p,
    cash: p.cash - requestCash + offerCash,
    getOutOfJailCards: p.getOutOfJailCards - offer.requestJailCards + offer.offerJailCards,
  }));

  const gainedNames = requestProps.map((idx) => BOARD_SPACES[idx]?.shortName ?? `#${idx}`);
  const gaveNames = offerProps.map((idx) => BOARD_SPACES[idx]?.shortName ?? `#${idx}`);
  const summaryParts: string[] = [];
  if (gainedNames.length > 0) {
    summaryParts.push(`${from.name} received ${gainedNames.join(', ')}`);
  }
  if (gaveNames.length > 0) {
    summaryParts.push(`${to.name} received ${gaveNames.join(', ')}`);
  }
  const detail = summaryParts.length > 0 ? ` (${summaryParts.join('; ')})` : '';

  next = appendLog(
    next,
    `Trade completed between ${from.name} and ${to.name}${detail}.`,
    from.color,
  );
  next = checkTycoonVictory(next, from.id);
  if (next.phase !== 'GAME_OVER') {
    next = checkTycoonVictory(next, to.id);
  }
  return next;
}

export function endTurn(state: GameState): GameState {
  if (state.phase === 'GAME_OVER') return state;
  const totalPlayers = state.players.length;
  let nextIndex = state.currentPlayerIndex;
  for (let i = 1; i <= totalPlayers; i++) {
    const candidate = (state.currentPlayerIndex + i) % totalPlayers;
    if (!state.players[candidate].bankrupt) {
      nextIndex = candidate;
      break;
    }
  }
  const wrapped = nextIndex <= state.currentPlayerIndex;
  return {
    ...state,
    currentPlayerIndex: nextIndex,
    turnNumber: wrapped ? state.turnNumber + 1 : state.turnNumber,
    phase: 'ROLL',
    consecutiveDoubles: 0,
    extraRollEarned: false,
    pendingPrompt: null,
    pendingSpecialRentMultiplier: null,
    armedParityBoost: null,
  };
}

// ================================
// Tycoon Rush Prompt Resolvers
// ================================

export function confirmTycoonBuild(
  state: GameState,
  targetTier: number,
  buildLandmark = false,
): GameState {
  if (state.pendingPrompt?.type !== 'TYCOON_BUILD') return state;
  const { spaceIndex, playerId, isUpgrade } = state.pendingPrompt;
  const player = getPlayerById(state, playerId);
  const space = BOARD_SPACES[spaceIndex];
  if (!player || !space) return state;

  const finishPhase: GameState['phase'] = state.extraRollEarned ? 'ROLL' : 'END_TURN';

  if (!isUpgrade) {
    if (state.ownership[spaceIndex] || !space.price) return state;
    const clampedTier = space.kind === 'street' ? Math.max(0, Math.min(3, Math.floor(targetTier))) : 0;
    const buildCost = clampedTier * (space.houseCost ?? 0);
    const totalCost = space.price + buildCost;
    if (player.cash < totalCost) return state;

    let next = updatePlayer(state, playerId, (p) => ({
      ...p,
      cash: p.cash - totalCost,
    }));
    next = {
      ...next,
      ownership: {
        ...next.ownership,
        [spaceIndex]: {
          ownerId: playerId,
          houses: clampedTier,
          mortgaged: false,
          isLandmark: false,
        },
      },
      pendingPrompt: null,
      phase: finishPhase,
    };
    const tierNote = clampedTier > 0 ? ` + ${getTycoonTierLabel(clampedTier)}` : '';
    next = appendLog(
      next,
      `${player.name} acquired ${space.name}${tierNote} for $${totalCost}.`,
      player.color,
    );
    return checkTycoonVictory(next, playerId);
  }

  // Upgrade existing own street
  const own = state.ownership[spaceIndex];
  if (!own || own.ownerId !== playerId || own.mortgaged || space.kind !== 'street') {
    return { ...state, pendingPrompt: null, phase: finishPhase };
  }

  if (buildLandmark && own.houses >= 3 && !own.isLandmark) {
    const landmarkCost = getTycoonLandmarkCost(space);
    if (player.cash < landmarkCost) return state;
    let next = updatePlayer(state, playerId, (p) => ({
      ...p,
      cash: p.cash - landmarkCost,
    }));
    next = {
      ...next,
      ownership: {
        ...next.ownership,
        [spaceIndex]: { ...own, houses: 3, isLandmark: true },
      },
      pendingPrompt: null,
      phase: finishPhase,
    };
    next = appendLog(
      next,
      `${player.name} crowned ${space.name} into an untouchable Landmark ($${landmarkCost})!`,
      player.color,
    );
    return next;
  }

  const clampedTier = Math.max(own.houses, Math.min(3, Math.floor(targetTier)));
  if (clampedTier <= own.houses || !space.houseCost) return state;
  const upgradeCost = (clampedTier - own.houses) * space.houseCost;
  if (player.cash < upgradeCost) return state;

  let next = updatePlayer(state, playerId, (p) => ({
    ...p,
    cash: p.cash - upgradeCost,
  }));
  next = {
    ...next,
    ownership: {
      ...next.ownership,
      [spaceIndex]: { ...own, houses: clampedTier },
    },
    pendingPrompt: null,
    phase: finishPhase,
  };
  next = appendLog(
    next,
    `${player.name} upgraded ${space.name} to ${getTycoonTierLabel(clampedTier)} ($${upgradeCost}).`,
    player.color,
  );
  return next;
}

export function skipTycoonBuild(state: GameState): GameState {
  if (state.pendingPrompt?.type !== 'TYCOON_BUILD') return state;
  const { spaceIndex, playerId, isUpgrade } = state.pendingPrompt;
  const player = getPlayerById(state, playerId);
  const space = BOARD_SPACES[spaceIndex];
  const next: GameState = {
    ...state,
    pendingPrompt: null,
    phase: state.extraRollEarned ? 'ROLL' : 'END_TURN',
  };
  return appendLog(
    next,
    isUpgrade
      ? `${player?.name ?? 'Player'} kept ${space?.name ?? 'property'} as is.`
      : `${player?.name ?? 'Player'} passed on buying ${space?.name ?? 'property'}.`,
    player?.color,
  );
}

export function resolveAngelDefense(state: GameState, useAngelCard: boolean): GameState {
  if (state.pendingPrompt?.type !== 'ANGEL_DEFENSE') return state;
  const { spaceIndex, debtorId: playerId, creditorId: ownerId, rentAmount: rent } = state.pendingPrompt;
  const player = getPlayerById(state, playerId);
  const owner = getPlayerById(state, ownerId);
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  if (!player || !space || !own) {
    return { ...state, pendingPrompt: null, phase: state.extraRollEarned ? 'ROLL' : 'END_TURN' };
  }

  let next: GameState = { ...state, pendingPrompt: null };
  if (useAngelCard && player.angelCards > 0) {
    next = updatePlayer(next, playerId, (p) => ({
      ...p,
      angelCards: Math.max(0, p.angelCards - 1),
    }));
    next = {
      ...next,
      phase: next.extraRollEarned ? 'ROLL' : 'END_TURN',
    };
    next = appendLog(
      next,
      `${player.name} played an Angel Card to waive $${rent} rent on ${space.name}!`,
      player.color,
    );
  } else {
    next = chargePlayer(
      next,
      playerId,
      ownerId,
      rent,
      `Rent for ${space.name} (${owner?.name ?? 'Owner'})`,
    );
  }

  // After paying or waiving rent, offer Hostile Takeover if eligible & affordable
  if (next.pendingPrompt === null && isTycoonTakeoverEligible(space, own)) {
    const takeoverCost = getTycoonTakeoverCost(space, own);
    const updatedPlayer = getPlayerById(next, playerId);
    if (updatedPlayer && !updatedPlayer.bankrupt && updatedPlayer.cash >= takeoverCost) {
      const landmarkUpgradeCost =
        space.kind === 'street' && own.houses >= 3 ? getTycoonLandmarkCost(space) : null;
      return {
        ...next,
        phase: 'ACTION',
        pendingPrompt: {
          type: 'TAKEOVER',
          spaceIndex,
          playerId,
          fromOwnerId: ownerId,
          cost: takeoverCost,
          landmarkUpgradeCost,
        },
      };
    }
  }

  return next;
}

export function executeTycoonTakeover(state: GameState, alsoBuildLandmark = false): GameState {
  if (state.pendingPrompt?.type !== 'TAKEOVER') return state;
  const { spaceIndex, playerId, fromOwnerId: ownerId, cost, landmarkUpgradeCost } = state.pendingPrompt;
  const buyer = getPlayerById(state, playerId);
  const previousOwner = getPlayerById(state, ownerId);
  const space = BOARD_SPACES[spaceIndex];
  const own = state.ownership[spaceIndex];
  if (!buyer || !space || !own || !isTycoonTakeoverEligible(space, own)) {
    return { ...state, pendingPrompt: null, phase: state.extraRollEarned ? 'ROLL' : 'END_TURN' };
  }

  const doLandmark = Boolean(alsoBuildLandmark && landmarkUpgradeCost !== null && space.kind === 'street');
  const landmarkCost = doLandmark ? (landmarkUpgradeCost ?? getTycoonLandmarkCost(space)) : 0;
  const totalCost = cost + landmarkCost;
  if (buyer.cash < totalCost) return state;

  const ownerPayout = cost;
  let next = updatePlayer(state, playerId, (p) => ({
    ...p,
    cash: p.cash - totalCost,
  }));
  if (previousOwner && !previousOwner.bankrupt) {
    next = updatePlayer(next, ownerId, (p) => ({
      ...p,
      cash: p.cash + ownerPayout,
    }));
  }

  next = {
    ...next,
    ownership: {
      ...next.ownership,
      [spaceIndex]: {
        ...own,
        ownerId: playerId,
        mortgaged: false,
        isLandmark: doLandmark,
      },
    },
    pendingPrompt: null,
    phase: next.extraRollEarned ? 'ROLL' : 'END_TURN',
  };

  next = appendLog(
    next,
    doLandmark
      ? `${buyer.name} executed a Hostile Takeover on ${space.name} (paid $${ownerPayout} to ${previousOwner?.name ?? 'rival'} + $${landmarkCost} Landmark)!`
      : `${buyer.name} bought out ${space.name} from ${previousOwner?.name ?? 'rival'} for $${cost}!`,
    buyer.color,
  );
  return checkTycoonVictory(next, playerId);
}

export function skipTycoonTakeover(state: GameState): GameState {
  if (state.pendingPrompt?.type !== 'TAKEOVER') return state;
  return {
    ...state,
    pendingPrompt: null,
    phase: state.extraRollEarned ? 'ROLL' : 'END_TURN',
  };
}

export interface WorldTravelOutcome {
  state: GameState;
  moved: boolean;
  fromPosition: number;
  toPosition: number;
  passedGo: boolean;
}

export function executeWorldTravel(state: GameState, targetSpaceIndex: number): WorldTravelOutcome {
  const player = getCurrentPlayer(state);
  if (
    state.pendingPrompt?.type !== 'WORLD_TRAVEL' ||
    targetSpaceIndex < 0 ||
    targetSpaceIndex > 39 ||
    targetSpaceIndex === player.position
  ) {
    return {
      state,
      moved: false,
      fromPosition: player.position,
      toPosition: player.position,
      passedGo: false,
    };
  }

  const fromPos = player.position;
  const passedGo = targetSpaceIndex < fromPos || targetSpaceIndex === 0;
  const goSalary = getGoSalary(state);

  let next = updatePlayer(state, player.id, (p) => ({
    ...p,
    position: targetSpaceIndex,
    cash: passedGo ? p.cash + goSalary : p.cash,
  }));
  next = {
    ...next,
    pendingPrompt: null,
    phase: 'MOVING',
  };
  const dest = BOARD_SPACES[targetSpaceIndex];
  const goNote = passedGo ? ` (+$${goSalary} GO bonus)` : '';
  next = appendLog(
    next,
    `${player.name} flew via World Travel to ${dest?.name ?? `#${targetSpaceIndex}`}${goNote}!`,
    player.color,
  );

  return {
    state: next,
    moved: true,
    fromPosition: fromPos,
    toPosition: targetSpaceIndex,
    passedGo,
  };
}

export function hostFestivalOnSpace(state: GameState, spaceIndex: number): GameState {
  if (state.pendingPrompt?.type !== 'FESTIVAL_PICK') return state;
  const { playerId } = state.pendingPrompt;
  const player = getPlayerById(state, playerId);
  const own = state.ownership[spaceIndex];
  const space = BOARD_SPACES[spaceIndex];
  if (!player || !own || own.ownerId !== playerId || !space) return state;

  const isStack = state.festivalSpaceIndex === spaceIndex;
  const nextMult = isStack ? Math.min(4, state.festivalMultiplier + 1) : 2;

  let next: GameState = {
    ...state,
    festivalSpaceIndex: spaceIndex,
    festivalMultiplier: nextMult,
    pendingPrompt: null,
    phase: state.extraRollEarned ? 'ROLL' : 'END_TURN',
  };
  next = appendLog(
    next,
    `${player.name} hosted a Grand Festival at ${space.name} — rent is now ${nextMult}×!`,
    player.color,
  );
  return next;
}

export function skipFestivalPick(state: GameState): GameState {
  if (state.pendingPrompt?.type !== 'FESTIVAL_PICK') return state;
  return {
    ...state,
    pendingPrompt: null,
    phase: state.extraRollEarned ? 'ROLL' : 'END_TURN',
  };
}

export function playMiniGameFlip(
  state: GameState,
  choice: 'heads' | 'tails',
  rng: () => number = Math.random,
): GameState {
  if (state.pendingPrompt?.type !== 'MINI_GAME') return state;
  const mg = state.pendingPrompt.miniGame;
  if (mg.status === 'lost' || mg.status === 'cashed_out') return state;
  if (mg.status === 'won_round' && mg.round >= 3 && mg.currentPot >= 800) return state;

  const flip: 'heads' | 'tails' = rng() < 0.5 ? 'heads' : 'tails';
  const won = flip === choice;

  if (won) {
    const nextPot = mg.currentPot === 0 ? 200 : mg.currentPot * 2;
    const isFinalRound = mg.round >= 3;
    const nextMg: MiniGameState = {
      ...mg,
      currentPot: nextPot,
      round: isFinalRound ? mg.round : mg.round + 1,
      lastFlip: flip,
      lastChoice: choice,
      status: 'won_round',
    };
    return {
      ...state,
      pendingPrompt: { type: 'MINI_GAME', miniGame: nextMg },
    };
  }

  const lostMg: MiniGameState = {
    ...mg,
    currentPot: 0,
    lastFlip: flip,
    lastChoice: choice,
    status: 'lost',
  };
  return {
    ...state,
    pendingPrompt: { type: 'MINI_GAME', miniGame: lostMg },
  };
}

export function cashOutMiniGame(state: GameState): GameState {
  if (state.pendingPrompt?.type !== 'MINI_GAME') return state;
  const mg = state.pendingPrompt.miniGame;
  const player = getPlayerById(state, mg.playerId);
  let next: GameState = {
    ...state,
    pendingPrompt: null,
    phase: state.extraRollEarned ? 'ROLL' : 'END_TURN',
  };
  if (player && mg.currentPot > 0) {
    next = updatePlayer(next, player.id, (p) => ({
      ...p,
      cash: p.cash + mg.currentPot,
    }));
    next = appendLog(
      next,
      `${player.name} cashed out $${mg.currentPot} from Double-or-Nothing!`,
      player.color,
    );
  } else if (player) {
    next = appendLog(
      next,
      `${player.name} walked away empty-handed from Double-or-Nothing.`,
      player.color,
    );
  }
  return next;
}

// ================================
// Smart AI Decision Heuristics
// ================================

export function evaluatePropertyStrategicValue(
  state: GameState,
  playerId: string,
  spaceIndex: number,
): number {
  const space = BOARD_SPACES[spaceIndex];
  if (!space || !space.price) return 0;
  let value = space.price;

  if (space.colorGroup) {
    const groupSpaces = COLOR_GROUP_SPACES[space.colorGroup];
    const ownedByMe = groupSpaces.filter(
      (idx) => state.ownership[idx]?.ownerId === playerId,
    ).length;
    const ownedByOthers = groupSpaces.filter((idx) => {
      const o = state.ownership[idx];
      return o && o.ownerId !== playerId;
    }).length;

    // Completing a monopoly is extremely valuable
    if (ownedByMe === groupSpaces.length - 1 && ownedByOthers === 0) {
      value *= 1.85;
    } else if (ownedByMe > 0 && ownedByOthers === 0) {
      value *= 1.3;
    } else if (ownedByOthers === groupSpaces.length - 1) {
      // Blocking an opponent's monopoly is valuable
      value *= 1.4;
    }
  }

  // Orange & Red groups statistically have the highest ROI
  if (space.colorGroup === 'orange' || space.colorGroup === 'red') {
    value *= 1.15;
  }

  return Math.round(value);
}

export function decideAiPropertyPurchase(
  state: GameState,
  playerId: string,
  spaceIndex: number,
): boolean {
  const player = getPlayerById(state, playerId);
  const space = BOARD_SPACES[spaceIndex];
  if (!player || !space || !space.price) return false;
  if (player.cash < space.price) return false;

  const strategic = evaluatePropertyStrategicValue(state, playerId, spaceIndex);
  const cashAfter = player.cash - space.price;
  // Keep a small safety buffer unless completing/blocking a monopoly
  if (cashAfter >= 150) return true;
  return strategic >= space.price * 1.25 && cashAfter >= 40;
}

export function decideAiAuctionBid(
  state: GameState,
  playerId: string,
  auction: AuctionState,
): number | null {
  const player = getPlayerById(state, playerId);
  if (!player || player.bankrupt) return null;

  const minBid = auction.currentBid === 0 ? 10 : auction.currentBid + 10;
  if (player.cash < minBid) return null;

  const maxWilling = Math.min(
    player.cash - 80,
    Math.floor(evaluatePropertyStrategicValue(state, playerId, auction.spaceIndex) * 1.05),
  );
  if (minBid > maxWilling) return null;

  // Bid cleanly in increments of 10 or 20
  const bump = maxWilling - minBid > 60 ? 20 : 10;
  const bid = Math.min(maxWilling, Math.max(minBid, auction.currentBid + bump));
  return bid <= player.cash ? bid : minBid;
}

export function decideAiJailAction(
  state: GameState,
  playerId: string,
): 'use_card' | 'pay_fine' | 'roll' {
  const player = getPlayerById(state, playerId);
  if (!player || !player.inJail) return 'roll';

  // Count unowned properties remaining to decide if early game (want to get out fast)
  const ownedCount = Object.keys(state.ownership).length;
  const earlyGame = ownedCount < 18;

  if (player.getOutOfJailCards > 0 && earlyGame) {
    return 'use_card';
  }
  if (earlyGame && player.cash >= 350) {
    return 'pay_fine';
  }
  return 'roll';
}

export function runAiPortfolioManagement(state: GameState, playerId: string): GameState {
  let next = state;
  const player = () => getPlayerById(next, playerId);

  // 1. Unmortgage properties if cash is healthy
  for (const idx of getPlayerOwnedSpaces(next, playerId)) {
    const p = player();
    if (!p) break;
    const space = BOARD_SPACES[idx];
    const own = next.ownership[idx];
    if (own?.mortgaged && p.cash - getUnmortgageCost(space) >= 260) {
      next = unmortgageSpace(next, playerId, idx);
    }
  }

  // 2. Build houses evenly on completed monopolies while keeping >= $260 reserve
  let builtSomething = true;
  let guard = 0;
  while (builtSomething && guard < 12) {
    builtSomething = false;
    guard++;
    const p = player();
    if (!p || p.cash < 300) break;

    const candidates = getPlayerOwnedSpaces(next, playerId)
      .filter((idx) => canBuildOnSpace(next, playerId, idx))
      .sort((a, b) => (BOARD_SPACES[b].price ?? 0) - (BOARD_SPACES[a].price ?? 0));

    for (const idx of candidates) {
      const space = BOARD_SPACES[idx];
      const currentP = player();
      if (currentP && space.houseCost && currentP.cash - space.houseCost >= 220) {
        next = buildHouseOnSpace(next, playerId, idx);
        builtSomething = true;
        break;
      }
    }
  }

  return next;
}

export function runAiDebtLiquidation(state: GameState, playerId: string, targetAmount: number): GameState {
  let next = state;
  const initialDebtor = getPlayerById(next, playerId);
  if (initialDebtor && initialDebtor.cash < targetAmount && canTakeTycoonBankLoan(next, playerId)) {
    next = takeTycoonBankLoan(next, playerId);
  }

  let guard = 0;

  // First mortgage non-monopoly properties, then sell houses, then mortgage remaining
  while (guard < 40) {
    guard++;
    const p = getPlayerById(next, playerId);
    if (!p || p.cash >= targetAmount) break;

    const owned = getPlayerOwnedSpaces(next, playerId);
    // Try mortgaging cheapest unmortgaged property without buildings
    const mortgageable = owned
      .filter((idx) => canMortgageSpace(next, playerId, idx))
      .sort((a, b) => (BOARD_SPACES[a].price ?? 0) - (BOARD_SPACES[b].price ?? 0));

    if (mortgageable.length > 0) {
      next = mortgageSpace(next, playerId, mortgageable[0]);
      continue;
    }

    // Otherwise sell houses from cheapest buildable group
    const sellable = owned
      .filter((idx) => canSellOnSpace(next, playerId, idx))
      .sort((a, b) => (BOARD_SPACES[a].houseCost ?? 0) - (BOARD_SPACES[b].houseCost ?? 0));

    if (sellable.length > 0) {
      next = sellHouseOnSpace(next, playerId, sellable[0]);
      continue;
    }

    break;
  }

  return next;
}

export function evaluateAiTradeOffer(
  state: GameState,
  offer: TradeOffer,
): { accepted: boolean; reason: string } {
  const ai = getPlayerById(state, offer.toPlayerId);
  const proposer = getPlayerById(state, offer.fromPlayerId);
  if (!ai || !proposer || ai.id === proposer.id || ai.bankrupt || proposer.bankrupt) {
    return { accepted: false, reason: 'Invalid players.' };
  }

  if (
    !Number.isFinite(offer.offerCash) ||
    !Number.isFinite(offer.requestCash) ||
    !Number.isInteger(offer.offerJailCards) ||
    !Number.isInteger(offer.requestJailCards)
  ) {
    return { accepted: false, reason: 'Invalid trade numbers.' };
  }

  const offerCash = Math.floor(offer.offerCash);
  const requestCash = Math.floor(offer.requestCash);
  if (offerCash < 0 || requestCash < 0 || offer.offerJailCards < 0 || offer.requestJailCards < 0) {
    return { accepted: false, reason: 'Trade amounts cannot be negative.' };
  }
  if (proposer.cash < offerCash) {
    return { accepted: false, reason: `${proposer.name} does not have enough cash for this offer.` };
  }
  if (ai.cash < requestCash) {
    return { accepted: false, reason: `${ai.name} does not have $${requestCash} cash.` };
  }
  if (
    proposer.getOutOfJailCards < offer.offerJailCards ||
    ai.getOutOfJailCards < offer.requestJailCards
  ) {
    return { accepted: false, reason: 'Insufficient Get Out of Jail Free cards.' };
  }

  const offerProps = Array.from(new Set(offer.offerProperties));
  const requestProps = Array.from(new Set(offer.requestProperties));

  const hasOfferSide = offerCash > 0 || offerProps.length > 0 || offer.offerJailCards > 0;
  const hasRequestSide = requestCash > 0 || requestProps.length > 0 || offer.requestJailCards > 0;
  if (!hasOfferSide || !hasRequestSide) {
    return { accepted: false, reason: `${ai.name} declines a one-sided trade.` };
  }

  for (const idx of offerProps) {
    if (!canTradeSpace(state, proposer.id, idx)) {
      return { accepted: false, reason: 'One of your selected properties cannot be traded right now.' };
    }
  }
  for (const idx of requestProps) {
    if (!canTradeSpace(state, ai.id, idx)) {
      return { accepted: false, reason: `${ai.name} cannot trade one of the requested properties.` };
    }
  }

  // Value AI receives
  let incomingValue = offerCash + offer.offerJailCards * 50;
  for (const idx of offerProps) {
    incomingValue += evaluatePropertyStrategicValue(state, ai.id, idx);
  }

  // Value AI gives up
  let outgoingValue = requestCash + offer.requestJailCards * 50;
  for (const idx of requestProps) {
    const space = BOARD_SPACES[idx];
    const baseVal = evaluatePropertyStrategicValue(state, ai.id, idx);
    // Extra caution if giving proposer a monopoly
    let proposerBonus = 1;
    if (space.colorGroup) {
      const groupSpaces = COLOR_GROUP_SPACES[space.colorGroup];
      const proposerCount = groupSpaces.filter(
        (gIdx) =>
          state.ownership[gIdx]?.ownerId === proposer.id ||
          requestProps.includes(gIdx),
      ).length;
      if (proposerCount === groupSpaces.length) {
        const alreadyBlockingBoost =
          groupSpaces.filter((gIdx) => state.ownership[gIdx]?.ownerId === proposer.id).length ===
          groupSpaces.length - 1;
        proposerBonus = alreadyBlockingBoost ? 1.15 : 1.45;
      }
    }
    outgoingValue += Math.round(baseVal * proposerBonus);
  }

  // Check if AI completes a monopoly from this trade
  let aiCompletesMonopoly = false;
  for (const idx of offerProps) {
    const group = BOARD_SPACES[idx]?.colorGroup;
    if (!group) continue;
    const groupSpaces = COLOR_GROUP_SPACES[group];
    const willOwnAll = groupSpaces.every(
      (gIdx) =>
        (state.ownership[gIdx]?.ownerId === ai.id && !requestProps.includes(gIdx)) ||
        offerProps.includes(gIdx),
    );
    if (willOwnAll) aiCompletesMonopoly = true;
  }

  const threshold = aiCompletesMonopoly ? outgoingValue * 0.92 : outgoingValue * 1.05;
  if (incomingValue >= threshold) {
    return {
      accepted: true,
      reason: aiCompletesMonopoly
        ? `${ai.name} eagerly accepted to complete a color set!`
        : `${ai.name} found the valuation fair and accepted the trade.`,
    };
  }

  return {
    accepted: false,
    reason: `${ai.name} declined — they value their assets higher than the offer.`,
  };
}

export function submitTradeOffer(
  state: GameState,
  offer: TradeOffer,
): { accepted: boolean; message: string; nextState: GameState } {
  const partner = getPlayerById(state, offer.toPlayerId);
  if (!partner) {
    return { accepted: false, message: 'Partner not found.', nextState: state };
  }

  let message = `Trade completed with ${partner.name}!`;
  if (partner.isAI) {
    const evalRes = evaluateAiTradeOffer(state, offer);
    if (!evalRes.accepted) {
      return { accepted: false, message: evalRes.reason, nextState: state };
    }
    message = evalRes.reason;
  }

  const nextState = executeTradeOffer(state, offer);
  if (nextState === state) {
    return {
      accepted: false,
      message: 'Trade could not be completed — verify cash and selected properties on both sides.',
      nextState: state,
    };
  }

  return { accepted: true, message, nextState };
}

const TRADE_PRIORITY_GROUPS: ColorGroup[] = [
  'orange',
  'red',
  'light_blue',
  'pink',
  'yellow',
  'green',
  'dark_blue',
  'brown',
  'railroad',
];

function roundToTen(amount: number): number {
  return Math.max(0, Math.round(amount / 10) * 10);
}

/**
 * Finds a strategic, fair trade proposal for an AI player trying to complete
 * a color set (or acquire a 3rd/4th railroad). Respects cash reserves and cooldowns.
 */
export function generateAiTradeOffer(state: GameState, aiPlayerId: string): TradeOffer | null {
  const ai = getPlayerById(state, aiPlayerId);
  if (!ai || !ai.isAI || ai.bankrupt) return null;
  if (state.turnNumber < 2) return null;
  const cooldownUntil = state.aiTradeCooldownUntilTurn?.[aiPlayerId] ?? 0;
  if (state.turnNumber < cooldownUntil) return null;

  const cashReserve = 220;
  const spendableCash = Math.max(0, ai.cash - cashReserve);

  // Gather surplus tradable deeds owned by the AI (not in sets where AI holds >= 2 or full set)
  const surplusProps = getPlayerOwnedSpaces(state, aiPlayerId)
    .filter((idx) => {
      if (!canTradeSpace(state, aiPlayerId, idx)) return false;
      const space = BOARD_SPACES[idx];
      if (!space?.colorGroup) return false;
      const groupSpaces = COLOR_GROUP_SPACES[space.colorGroup];
      const aiCount = groupSpaces.filter((g) => state.ownership[g]?.ownerId === aiPlayerId).length;
      if (aiCount === groupSpaces.length) return false;
      if (space.kind === 'street' && groupSpaces.length === 3 && aiCount >= 2) return false;
      if (space.kind === 'railroad' && aiCount >= 2) return false;
      return true;
    })
    .sort(
      (a, b) =>
        evaluatePropertyStrategicValue(state, aiPlayerId, a) -
        evaluatePropertyStrategicValue(state, aiPlayerId, b),
    );

  const candidates: { offer: TradeOffer; score: number }[] = [];

  for (const group of TRADE_PRIORITY_GROUPS) {
    const groupSpaces = COLOR_GROUP_SPACES[group];
    const ownedByAi = groupSpaces.filter((idx) => state.ownership[idx]?.ownerId === aiPlayerId);
    const missing = groupSpaces.filter((idx) => state.ownership[idx]?.ownerId !== aiPlayerId);

    const isStreetReady = group !== 'railroad' && ownedByAi.length >= 1 && missing.length === 1;
    const isRailReady = group === 'railroad' && ownedByAi.length >= 2 && missing.length >= 1;
    if (!isStreetReady && !isRailReady) continue;

    for (const targetIdx of missing) {
      const own = state.ownership[targetIdx];
      if (!own || own.ownerId === aiPlayerId) continue;
      const partner = getPlayerById(state, own.ownerId);
      if (!partner || partner.bankrupt) continue;
      if (!canTradeSpace(state, partner.id, targetIdx)) continue;

      const listPrice = BOARD_SPACES[targetIdx]?.price ?? 100;
      const partnerVal = evaluatePropertyStrategicValue(state, partner.id, targetIdx);
      const aiVal = evaluatePropertyStrategicValue(state, aiPlayerId, targetIdx);
      // Offer a fair/tempting premium when asking for a set-completing property
      const premiumFactor = partner.isAI ? 1.25 : 1.35;
      const monopolyCap = Math.max(Math.round(aiVal * 1.5), roundToTen(listPrice * 1.85));
      const desiredOfferValue = Math.min(
        monopolyCap,
        Math.max(listPrice + 40, roundToTen(Math.max(listPrice, partnerVal) * premiumFactor)),
      );

      // Option A: Clean cash-for-property purchase
      if (spendableCash >= desiredOfferValue && desiredOfferValue > 0) {
        const cashOffer: TradeOffer = {
          fromPlayerId: aiPlayerId,
          toPlayerId: partner.id,
          offerCash: desiredOfferValue,
          requestCash: 0,
          offerProperties: [],
          requestProperties: [targetIdx],
          offerJailCards: 0,
          requestJailCards: 0,
        };
        if (
          executeTradeOffer(state, cashOffer) !== state &&
          (!partner.isAI || evaluateAiTradeOffer(state, cashOffer).accepted)
        ) {
          candidates.push({
            offer: cashOffer,
            score: (partner.isAI ? 10 : 25) + aiVal - desiredOfferValue * 0.5,
          });
        }
      }

      // Option B: Property swap (+ cash balancer if needed) using a surplus deed
      for (const giveIdx of surplusProps) {
        if (BOARD_SPACES[giveIdx]?.colorGroup === group) continue;
        const givePartnerVal = evaluatePropertyStrategicValue(state, partner.id, giveIdx);
        const cashDiff = desiredOfferValue - givePartnerVal;
        const offerCash = cashDiff > 0 ? roundToTen(cashDiff) : 0;
        const requestCash = cashDiff < -40 ? Math.min(partner.cash, roundToTen(-cashDiff * 0.7)) : 0;

        if (offerCash > spendableCash) continue;

        const swapOffer: TradeOffer = {
          fromPlayerId: aiPlayerId,
          toPlayerId: partner.id,
          offerCash,
          requestCash,
          offerProperties: [giveIdx],
          requestProperties: [targetIdx],
          offerJailCards: 0,
          requestJailCards: 0,
        };
        if (
          executeTradeOffer(state, swapOffer) !== state &&
          (!partner.isAI || evaluateAiTradeOffer(state, swapOffer).accepted)
        ) {
          // Prefer swaps where the partner also gains a set piece or cash is preserved
          const partnerGroup = BOARD_SPACES[giveIdx]?.colorGroup;
          const partnerHelpsSet =
            partnerGroup &&
            COLOR_GROUP_SPACES[partnerGroup].some((g) => state.ownership[g]?.ownerId === partner.id)
              ? 30
              : 0;
          candidates.push({
            offer: swapOffer,
            score: (partner.isAI ? 12 : 28) + partnerHelpsSet + aiVal - offerCash * 0.5,
          });
          break;
        }
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].offer;
}

/**
 * Called at the end of an AI turn. If a good trade exists:
 * - Against another AI: executes immediately if accepted.
 * - Against a Human: opens a TRADE_RESPONSE prompt for the user to Accept or Decline.
 */
export function attemptAiTradeOnEndTurn(state: GameState, aiPlayerId: string): GameState {
  if (state.pendingPrompt !== null || state.phase === 'GAME_OVER') return state;
  const offer = generateAiTradeOffer(state, aiPlayerId);
  if (!offer) return state;

  const partner = getPlayerById(state, offer.toPlayerId);
  if (!partner || partner.bankrupt) return state;

  const nextCooldowns = {
    ...(state.aiTradeCooldownUntilTurn ?? {}),
    [aiPlayerId]: state.turnNumber + 4,
  };
  const withCooldown: GameState = {
    ...state,
    aiTradeCooldownUntilTurn: nextCooldowns,
  };

  if (partner.isAI) {
    const evalRes = evaluateAiTradeOffer(withCooldown, offer);
    if (!evalRes.accepted) return withCooldown;
    return executeTradeOffer(withCooldown, offer);
  }

  return {
    ...withCooldown,
    pendingPrompt: { type: 'TRADE_RESPONSE', offer },
  };
}

/**
 * Resolves an incoming TRADE_RESPONSE prompt when the human accepts or declines.
 */
export function respondToTradePrompt(state: GameState, accept: boolean): GameState {
  if (state.pendingPrompt?.type !== 'TRADE_RESPONSE') return state;
  const { offer } = state.pendingPrompt;
  const from = getPlayerById(state, offer.fromPlayerId);
  const to = getPlayerById(state, offer.toPlayerId);

  const nextCooldowns = {
    ...(state.aiTradeCooldownUntilTurn ?? {}),
    [offer.fromPlayerId]: state.turnNumber + 4,
  };

  if (accept) {
    const executed = executeTradeOffer(state, offer);
    if (executed !== state) {
      return {
        ...executed,
        pendingPrompt: null,
        aiTradeCooldownUntilTurn: nextCooldowns,
      };
    }
  }

  let next: GameState = {
    ...state,
    pendingPrompt: null,
    aiTradeCooldownUntilTurn: nextCooldowns,
  };
  next = appendLog(
    next,
    `${to?.name ?? 'Player'} declined ${from?.name ?? 'AI'}'s trade offer.`,
    from?.color,
  );
  return next;
}

// ================================
// Tycoon Rush Smart AI Decisions
// ================================

export function decideAiTycoonBuild(
  state: GameState,
  playerId: string,
  spaceIndex: number,
  isUpgrade: boolean,
): { action: 'build'; targetTier: number; buildLandmark: boolean } | { action: 'skip' } {
  const player = getPlayerById(state, playerId);
  const space = BOARD_SPACES[spaceIndex];
  if (!player || !space) return { action: 'skip' };

  if (!isUpgrade) {
    const price = space.price ?? 0;
    if (price <= 0 || player.cash < price) return { action: 'skip' };
    if (space.kind !== 'street') {
      return player.cash - price >= 100 || space.kind === 'railroad'
        ? { action: 'build', targetTier: 0, buildLandmark: false }
        : { action: 'skip' };
    }
    const houseCost = space.houseCost ?? 100;
    // Choose highest tier keeping >= $240 safety reserve
    let bestTier = 0;
    for (let t = 3; t >= 1; t--) {
      if (player.cash - (price + t * houseCost) >= 240) {
        bestTier = t;
        break;
      }
    }
    if (bestTier === 0 && player.cash - price < 80) {
      // Only buy on tight cash if it helps a color set
      const strategic = evaluatePropertyStrategicValue(state, playerId, spaceIndex);
      if (strategic < price * 1.25) return { action: 'skip' };
    }
    return { action: 'build', targetTier: bestTier, buildLandmark: false };
  }

  const own = state.ownership[spaceIndex];
  if (!own || own.ownerId !== playerId || space.kind !== 'street') return { action: 'skip' };

  if (own.houses >= 3 && !own.isLandmark) {
    const lmCost = getTycoonLandmarkCost(space);
    if (player.cash - lmCost >= 120) {
      return { action: 'build', targetTier: 3, buildLandmark: true };
    }
    return { action: 'skip' };
  }

  const houseCost = space.houseCost ?? 100;
  let targetTier = own.houses;
  for (let t = 3; t > own.houses; t--) {
    if (player.cash - (t - own.houses) * houseCost >= 220) {
      targetTier = t;
      break;
    }
  }
  if (targetTier > own.houses) {
    return { action: 'build', targetTier, buildLandmark: false };
  }
  return { action: 'skip' };
}

export function decideAiAngelDefense(state: GameState, playerId: string, rent: number): boolean {
  const player = getPlayerById(state, playerId);
  if (!player || player.angelCards <= 0) return false;
  return rent >= 180 || rent >= player.cash * 0.35;
}

export function decideAiTakeover(
  state: GameState,
  playerId: string,
  spaceIndex: number,
  cost: number,
  canAlsoBuildLandmark: boolean,
): { buy: boolean; alsoBuildLandmark: boolean } {
  const player = getPlayerById(state, playerId);
  const space = BOARD_SPACES[spaceIndex];
  if (!player || !space || player.cash < cost) {
    return { buy: false, alsoBuildLandmark: false };
  }

  // Check if taking over this space wins immediately!
  const simulated: GameState = {
    ...state,
    ownership: {
      ...state.ownership,
      [spaceIndex]: { ...(state.ownership[spaceIndex] ?? { houses: 0, mortgaged: false }), ownerId: playerId },
    },
  };
  const wouldWin = checkTycoonVictory(simulated, playerId).phase === 'GAME_OVER';
  if (wouldWin) {
    return { buy: true, alsoBuildLandmark: false };
  }

  const reserveAfter = player.cash - cost;
  if (reserveAfter < 200) {
    return { buy: false, alsoBuildLandmark: false };
  }

  const lmCost = canAlsoBuildLandmark ? getTycoonLandmarkCost(space) : Infinity;
  const doLandmark = canAlsoBuildLandmark && reserveAfter - lmCost >= 180;
  return { buy: true, alsoBuildLandmark: doLandmark };
}

export function decideAiWorldTravelTarget(state: GameState, playerId: string): number {
  const player = getPlayerById(state, playerId);
  if (!player) return 0;

  // 1. Any unowned or takeover-eligible property that wins the match immediately
  for (let idx = 1; idx < 40; idx++) {
    if (idx === player.position) continue;
    const sp = BOARD_SPACES[idx];
    if (!sp.price) continue;
    const own = state.ownership[idx];
    if (own?.ownerId === playerId) continue;
    if (own && !isTycoonTakeoverEligible(sp, own)) continue;
    const neededCash = own ? getTycoonTakeoverCost(sp, own) : sp.price;
    if (player.cash < neededCash) continue;
    const sim: GameState = {
      ...state,
      ownership: {
        ...state.ownership,
        [idx]: { ownerId: playerId, houses: own?.houses ?? 0, mortgaged: false },
      },
    };
    if (checkTycoonVictory(sim, playerId).phase === 'GAME_OVER') {
      return idx;
    }
  }

  // 2. Own Tier-3 street ready to crown into a Landmark
  const landmarkReady = getPlayerOwnedSpaces(state, playerId)
    .filter((idx) => {
      if (idx === player.position) return false;
      const sp = BOARD_SPACES[idx];
      const own = state.ownership[idx];
      return (
        sp.kind === 'street' &&
        own &&
        !own.mortgaged &&
        !own.isLandmark &&
        own.houses >= 3 &&
        player.cash >= getTycoonLandmarkCost(sp) + 120
      );
    })
    .sort((a, b) => (BOARD_SPACES[b].price ?? 0) - (BOARD_SPACES[a].price ?? 0));
  if (landmarkReady.length > 0) return landmarkReady[0];

  // 3. Best unowned property
  const unowned = BOARD_SPACES.filter(
    (sp) =>
      sp.index !== player.position &&
      sp.price &&
      !state.ownership[sp.index] &&
      player.cash >= sp.price + 100,
  ).sort(
    (a, b) =>
      evaluatePropertyStrategicValue(state, playerId, b.index) -
      evaluatePropertyStrategicValue(state, playerId, a.index),
  );
  if (unowned.length > 0) return unowned[0].index;

  // 4. GO (collect GO salary + host Festival!)
  return player.position === 0 ? 5 : 0;
}

export function decideAiFestivalSpace(state: GameState, playerId: string): number | null {
  const owned = getPlayerOwnedSpaces(state, playerId).filter((idx) => !state.ownership[idx]?.mortgaged);
  if (owned.length === 0) return null;
  owned.sort((a, b) => {
    const rentA = calculateRent(state, a, 7);
    const rentB = calculateRent(state, b, 7);
    const lmBonusA = state.ownership[a]?.isLandmark ? 300 : 0;
    const lmBonusB = state.ownership[b]?.isLandmark ? 300 : 0;
    return rentB + lmBonusB - (rentA + lmBonusA);
  });
  return owned[0];
}

export function decideAiMiniGameAction(
  state: GameState,
  miniGame: MiniGameState,
  rng: () => number = Math.random,
): { action: 'flip'; choice: 'heads' | 'tails' } | { action: 'cashout' } {
  if (
    miniGame.status === 'lost' ||
    miniGame.status === 'cashed_out' ||
    (miniGame.status === 'won_round' && miniGame.currentPot >= 800)
  ) {
    return { action: 'cashout' };
  }
  const player = getPlayerById(state, miniGame.playerId);
  if (miniGame.round === 1) {
    return { action: 'flip', choice: rng() < 0.5 ? 'heads' : 'tails' };
  }
  if (miniGame.round === 2 && player && player.cash >= 500) {
    return { action: 'flip', choice: rng() < 0.5 ? 'heads' : 'tails' };
  }
  return { action: 'cashout' };
}



