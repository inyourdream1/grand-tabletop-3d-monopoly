export type TokenId =
  | 'tophat'
  | 'dog'
  | 'racecar'
  | 'battleship'
  | 'thimble'
  | 'boot';

export type AvatarId =
  | 'socialite'
  | 'tycoon'
  | 'countess'
  | 'pilot'
  | 'investor'
  | 'architect';

export type ColorGroup =
  | 'brown'
  | 'light_blue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'dark_blue'
  | 'railroad'
  | 'utility';

export type SpaceKind =
  | 'go'
  | 'street'
  | 'railroad'
  | 'utility'
  | 'chance'
  | 'community_chest'
  | 'tax'
  | 'jail'
  | 'free_parking'
  | 'go_to_jail';

export interface BoardSpace {
  index: number;
  name: string;
  shortName: string;
  kind: SpaceKind;
  colorGroup?: ColorGroup;
  colorHex?: string;
  price?: number;
  mortgageValue?: number;
  houseCost?: number;
  /** [base, 1H, 2H, 3H, 4H, Hotel] for streets */
  rents?: [number, number, number, number, number, number];
  taxAmount?: number;
}

export type GameMode = 'classic' | 'tycoon_rush';

export type DiceParityBoost = 'odd' | 'even';

export type CardDeckType = 'chance' | 'community_chest';

export type CardEffect =
  | { type: 'advance_to'; spaceIndex: number; collectGoIfPassed?: boolean }
  | { type: 'advance_nearest'; kind: 'railroad' | 'utility'; rentMultiplier?: number }
  | { type: 'move_relative'; delta: number }
  | { type: 'bank_delta'; amount: number }
  | { type: 'each_player_delta'; amountPerPlayer: number }
  | { type: 'repairs'; perHouse: number; perHotel: number }
  | { type: 'go_to_jail' }
  | { type: 'get_out_of_jail_free' }
  | { type: 'grant_angel_card' }
  | { type: 'host_festival' }
  | { type: 'world_travel' }
  | { type: 'mini_game'; stake: number }
  | { type: 'free_upgrade' };

export interface DeckCard {
  id: string;
  deck: CardDeckType;
  title: string;
  description: string;
  effect: CardEffect;
}

export type PlayerControlMode = 'human' | 'ai' | 'off';

export interface LobbyPlayerSlot {
  id: string;
  name: string;
  mode: PlayerControlMode;
  token: TokenId;
  color: string;
  avatar?: AvatarId;
}

export interface Player {
  id: string;
  name: string;
  isAI: boolean;
  token: TokenId;
  color: string;
  avatar?: AvatarId;
  cash: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  getOutOfJailCards: number;
  bankrupt: boolean;
  /** Tycoon Rush: remaining Odd/Even dice control charges */
  oddEvenCharges: number;
  /** Tycoon Rush: Angel Cards that waive a single opponent rent payment */
  angelCards: number;
  /** Tycoon Rush: Whether the one-time $1,000 emergency Bank Loan has been drawn */
  bankLoanUsed?: boolean;
}

export interface PropertyOwnership {
  ownerId: string;
  houses: number; // Classic: 0..4, 5 = hotel | Tycoon Rush: 0..3 (Villa/Estate/Hotel)
  mortgaged: boolean;
  /** Tycoon Rush: Untouchable Landmark monument built upon revisiting a Tier-3 street */
  isLandmark?: boolean;
}

export type TurnPhase = 'ROLL' | 'MOVING' | 'ACTION' | 'END_TURN' | 'GAME_OVER';

export interface AuctionState {
  spaceIndex: number;
  currentBid: number;
  highestBidderId: string | null;
  activeBidderIds: string[];
  currentTurnBidderId: string;
  passedPlayerIds: string[];
  statusMessage: string;
}

export interface TradeOffer {
  fromPlayerId: string;
  toPlayerId: string;
  offerCash: number;
  requestCash: number;
  offerProperties: number[];
  requestProperties: number[];
  offerJailCards: number;
  requestJailCards: number;
}

export interface PendingDebt {
  debtorId: string;
  creditorId: string | null; // null = Bank
  amount: number;
  reason: string;
}

export interface DrawnCardPrompt {
  card: DeckCard;
  playerId: string;
  applied: boolean;
}

export interface MiniGameState {
  playerId: string;
  round: number; // 1..3
  currentPot: number;
  status: 'ready' | 'won_round' | 'lost' | 'cashed_out';
  lastChoice: 'heads' | 'tails' | null;
  lastFlip: 'heads' | 'tails' | null;
}

export type PendingPrompt =
  | { type: 'BUY_OR_AUCTION'; spaceIndex: number; playerId: string }
  | { type: 'AUCTION'; auction: AuctionState }
  | { type: 'CARD'; drawn: DrawnCardPrompt }
  | { type: 'DEBT'; debt: PendingDebt }
  | { type: 'TRADE_RESPONSE'; offer: TradeOffer }
  | {
      type: 'TYCOON_BUILD';
      spaceIndex: number;
      playerId: string;
      isUpgrade: boolean;
    }
  | {
      type: 'TAKEOVER';
      spaceIndex: number;
      playerId: string;
      fromOwnerId: string;
      cost: number;
      landmarkUpgradeCost: number | null;
    }
  | {
      type: 'ANGEL_DEFENSE';
      spaceIndex: number;
      debtorId: string;
      creditorId: string;
      rentAmount: number;
    }
  | {
      type: 'WORLD_TRAVEL';
      playerId: string;
    }
  | {
      type: 'FESTIVAL_PICK';
      playerId: string;
    }
  | {
      type: 'MINI_GAME';
      miniGame: MiniGameState;
    };

export interface LogEntry {
  id: number;
  turn: number;
  text: string;
  accent?: string;
}

export interface DiceResult {
  d1: number;
  d2: number;
  total: number;
  isDoubles: boolean;
}

export interface GameState {
  gameMode: GameMode;
  phase: TurnPhase;
  turnNumber: number;
  players: Player[];
  currentPlayerIndex: number;
  ownership: Record<number, PropertyOwnership>;
  chanceDeck: string[];
  communityDeck: string[];
  consecutiveDoubles: number;
  lastDice: DiceResult | null;
  extraRollEarned: boolean;
  pendingPrompt: PendingPrompt | null;
  winnerId: string | null;
  victoryReason?: string;
  logs: LogEntry[];
  nextLogId: number;
  /** Used when utility rent was boosted to 10x by Chance card */
  pendingSpecialRentMultiplier: number | null;
  /** Turn threshold before an AI can initiate another trade proposal */
  aiTradeCooldownUntilTurn?: Record<string, number>;
  /** Tycoon Rush: active Festival property index and multiplier (2x..4x) */
  festivalSpaceIndex: number | null;
  festivalMultiplier: number;
  /** Tycoon Rush: armed Odd or Even boost for the next human/AI roll */
  armedParityBoost: DiceParityBoost | null;
}

export interface TokenVisualSpec {
  id: TokenId;
  label: string;
  finishName: string;
  metalHex: number;
  roughness: number;
  metalness: number;
}
