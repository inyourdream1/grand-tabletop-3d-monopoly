import { useEffect, useState } from 'react';
import {
  X,
  Gavel,
  Home,
  Building2,
  ArrowLeftRight,
  ShieldAlert,
  Trophy,
  BookOpen,
  Crown,
  Plane,
  Sparkles,
  Shield,
  Coins,
  Swords,
} from 'lucide-react';
import { resolveMatchAudioOutcome } from '../game/announcerCues';
import {
  BOARD_SPACES,
  COLOR_GROUP_LABELS,
  COLOR_GROUP_SPACES,
  getSpaceDisplayName,
} from '../game/boardData';
import {
  calculateRent,
  canBuildOnSpace,
  canMortgageSpace,
  canSellOnSpace,
  canTakeTycoonBankLoan,
  canTradeSpace,
  canUnmortgageSpace,
  getCurrentPlayer,
  getLeaderboardRankings,
  getMaxLiquidableCash,
  getPlayerById,
  getPlayerNetWorth,
  getPlayerOwnedSpaces,
  getTycoonLandmarkCost,
  getTycoonTakeoverCost,
  getTycoonTierLabel,
  getUnmortgageCost,
  isTycoonTakeoverEligible,
  ownsFullColorGroup,
  TYCOON_BANK_LOAN_AMOUNT,
  TYCOON_GO_SALARY,
  TYCOON_STARTING_CASH,
} from '../game/engine';
import type {
  AuctionState,
  DrawnCardPrompt,
  GameMode,
  GameState,
  MiniGameState,
  PendingDebt,
  TradeOffer,
} from '../game/types';
import { PlayerPortrait } from './PlayerPortrait';
import { TitleDeedCard } from './TitleDeedCard';
import { TokenIcon } from './TokenIcons';

function BottomSheetHandle() {
  return (
    <div className="sm:hidden flex justify-center pb-1.5 shrink-0" aria-hidden="true">
      <div className="w-10 h-1 rounded-full bg-[#d4af5a]/40" />
    </div>
  );
}

// 1. Buy or Auction Modal
export function BuyOrAuctionModal({
  state,
  spaceIndex,
  playerId,
  onBuy,
  onAuction,
}: {
  state: GameState;
  spaceIndex: number;
  playerId: string;
  onBuy: () => void;
  onAuction: () => void;
}) {
  const space = BOARD_SPACES[spaceIndex];
  const player = getPlayerById(state, playerId);
  if (!space || !player) return null;
  const price = space.price ?? 0;
  const canAfford = player.cash >= price;

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label={`Purchase ${space.name}`}
    >
      <div className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-xl border-t sm:border border-[#d4af5a]/50 bg-[#17100c]/96 px-5 pt-3 pb-6 sm:p-5 shadow-2xl flex flex-col items-center gap-3.5 sm:gap-4 max-h-[88dvh] overflow-y-auto luxury-scroll">
        <BottomSheetHandle />
        <div className="text-center">
          <div className="text-xs text-[#cbb893] tracking-wide">
            {player.name} landed on unowned property
          </div>
          <div className="text-xs text-[#e3c67c] font-tabular mt-0.5">
            Available Cash: ${player.cash.toLocaleString()}
          </div>
        </div>

        <TitleDeedCard space={space} />

        <div className="w-full grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            disabled={!canAfford}
            onClick={onBuy}
            className="py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] disabled:opacity-40 text-[#18100a] font-semibold text-sm transition-colors whitespace-nowrap"
          >
            Buy for ${price}
          </button>
          <button
            type="button"
            onClick={onAuction}
            className="py-2.5 px-4 rounded-lg border border-[#d4af5a]/45 bg-[#241a13] hover:bg-[#312319] text-[#f4ead5] font-semibold text-sm transition-colors whitespace-nowrap"
          >
            Auction
          </button>
        </div>
      </div>
    </div>
  );
}

// 2. Interactive Auction Modal
export function AuctionModal({
  state,
  auction,
  onBid,
  onPass,
}: {
  state: GameState;
  auction: AuctionState;
  onBid: (bidderId: string, amount: number) => void;
  onPass: (bidderId: string) => void;
}) {
  const space = BOARD_SPACES[auction.spaceIndex];
  const currentBidder = getPlayerById(state, auction.currentTurnBidderId);
  const highestBidder = auction.highestBidderId
    ? getPlayerById(state, auction.highestBidderId)
    : null;
  const minBid = auction.currentBid === 0 ? 10 : auction.currentBid + 10;
  const [customBid, setCustomBid] = useState(minBid);

  useEffect(() => {
    setCustomBid(minBid);
  }, [minBid]);

  if (!space || !currentBidder) return null;
  const isHumanTurn = !currentBidder.isAI;

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label={`Auction for ${space.name}`}
    >
      <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl border-t sm:border border-[#d4af5a]/55 bg-[#17100c]/96 px-5 pt-3 pb-6 sm:p-5 shadow-2xl space-y-4 max-h-[88dvh] overflow-y-auto luxury-scroll">
        <BottomSheetHandle />
        <div className="flex items-center justify-between border-b border-[#d4af5a]/25 pb-3">
          <div className="flex items-center gap-2.5">
            <Gavel className="w-5 h-5 text-[#dfb862]" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#faf0da]">Property Auction</h2>
              <p className="text-xs text-[#cbb893]">
                {space.name} · List Price ${space.price}
              </p>
            </div>
          </div>
          {space.colorHex && (
            <span
              className="w-7 h-7 rounded border border-white/20 shrink-0"
              style={{ backgroundColor: space.colorHex }}
            />
          )}
        </div>

        {/* High bid readout */}
        <div className="rounded-lg bg-[#231912] border border-[#d4af5a]/25 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[#bda984]">Highest Bid</div>
            <div className="font-display text-2xl font-bold text-[#e7c46e] font-tabular">
              ${auction.currentBid.toLocaleString()}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-[#bda984]">Leader</div>
            <div className="text-sm font-semibold text-[#f5ebda]">
              {highestBidder ? highestBidder.name : 'No bids yet'}
            </div>
          </div>
        </div>

        <p className="text-xs text-[#d6c5a3]">{auction.statusMessage}</p>

        {/* Bidders Roster */}
        <div className="grid grid-cols-2 gap-2">
          {auction.activeBidderIds.map((id) => {
            const p = getPlayerById(state, id);
            if (!p) return null;
            const passed = auction.passedPlayerIds.includes(id);
            const active = auction.currentTurnBidderId === id;
            return (
              <div
                key={id}
                className={`rounded-lg px-3 py-2 border text-xs flex items-center justify-between ${
                  passed
                    ? 'border-white/5 bg-[#140e0a] text-[#756654] line-through'
                    : active
                      ? 'border-[#e2bd68] bg-[#2c2015] text-[#faf1df]'
                      : 'border-[#d4af5a]/20 bg-[#1c140f] text-[#cbb998]'
                }`}
              >
                <span className="truncate font-medium">{p.name}</span>
                <span className="font-tabular shrink-0">${p.cash}</span>
              </div>
            );
          })}
        </div>

        {/* Controls */}
        {isHumanTurn ? (
          <div className="space-y-2.5 pt-1">
            <div className="text-xs font-medium text-[#e5c471]">
              {currentBidder.name}&apos;s bid (Min ${minBid})
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[minBid, minBid + 15, minBid + 40].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={currentBidder.cash < amt}
                  onClick={() => onBid(currentBidder.id, amt)}
                  className="py-2 px-3 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] disabled:opacity-35 text-[#18100a] font-semibold text-xs font-tabular whitespace-nowrap"
                >
                  Bid ${amt}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                aria-label="Custom bid amount"
                min={minBid}
                max={currentBidder.cash}
                step={5}
                value={customBid}
                onChange={(e) => setCustomBid(Number(e.target.value))}
                className="w-28 rounded-lg border border-[#d4af5a]/35 bg-[#120d09] px-3 py-2 text-sm text-[#f7eedc] font-tabular focus:outline-none focus:border-[#e2bd68]"
              />
              <button
                type="button"
                disabled={customBid < minBid || customBid > currentBidder.cash}
                onClick={() => onBid(currentBidder.id, customBid)}
                className="flex-1 py-2 px-3 rounded-lg border border-[#d4af5a]/50 bg-[#2a1e15] hover:bg-[#38281c] disabled:opacity-35 text-[#f7eedc] text-xs font-semibold whitespace-nowrap"
              >
                Place Custom Bid
              </button>
              <button
                type="button"
                onClick={() => onPass(currentBidder.id)}
                className="py-2 px-4 rounded-lg border border-red-400/35 bg-[#2a1414] hover:bg-[#3a1a1a] text-red-200 text-xs font-semibold whitespace-nowrap"
              >
                Pass
              </button>
            </div>
          </div>
        ) : (
          <div className="text-center text-xs text-[#d6c5a3] py-2">
            {currentBidder.name} (Smart AI) is considering a bid…
          </div>
        )}
      </div>
    </div>
  );
}

// 3. Chance / Community Chest 3D Flip Card Modal
export function DeckCardModal({
  state,
  drawn,
  autoConfirmDurationMs,
  onConfirm,
}: {
  state: GameState;
  drawn: DrawnCardPrompt;
  autoConfirmDurationMs?: number;
  onConfirm: () => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const [progress, setProgress] = useState(0);
  const player = getPlayerById(state, drawn.playerId);
  const isChance = drawn.card.deck === 'chance';
  const isAiCard = Boolean(player?.isAI && autoConfirmDurationMs && autoConfirmDurationMs > 0);

  useEffect(() => {
    const id = window.setTimeout(() => setFlipped(true), 120);
    return () => clearTimeout(id);
  }, [drawn.card.id]);

  useEffect(() => {
    if (!isAiCard || !autoConfirmDurationMs) {
      setProgress(0);
      return;
    }
    const start = performance.now();
    let rafId = 0;
    const tick = (now: number) => {
      const pct = Math.min(1, (now - start) / autoConfirmDurationMs);
      setProgress(pct);
      if (pct < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isAiCard, autoConfirmDurationMs, drawn.card.id]);

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-3 sm:p-4 bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label={`${isChance ? 'Chance' : 'Community Chest'} card`}
    >
      <div className="w-full max-w-sm flex flex-col items-center gap-4 pb-2 sm:pb-0">
        <div className="card-flip-scene w-full h-64 sm:h-72">
          <div className={`card-flip-inner relative w-full h-full ${flipped ? 'is-flipped' : ''}`}>
            {/* Card Back */}
            <div
              className={`card-flip-face absolute inset-0 rounded-xl border-2 border-[#ebd08a] shadow-2xl flex flex-col items-center justify-center p-6 ${
                isChance ? 'bg-[#b44b15]' : 'bg-[#1c4386]'
              }`}
            >
              <div className="font-display text-6xl font-bold text-[#f8ecd0]">
                {isChance ? '?' : '❖'}
              </div>
              <div className="font-display text-lg tracking-widest uppercase text-[#f3d997] mt-2">
                {isChance ? 'Chance' : 'Community Chest'}
              </div>
            </div>

            {/* Card Front */}
            <div className="card-flip-face card-flip-back absolute inset-0 rounded-xl border-2 border-[#c8a253] bg-[#f7efdd] text-[#1f1711] shadow-2xl p-6 flex flex-col justify-between text-center">
              <div
                className={`text-xs font-bold tracking-[0.2em] uppercase ${
                  isChance ? 'text-[#b44b15]' : 'text-[#1c4386]'
                }`}
              >
                {isChance ? 'Chance' : 'Community Chest'} · {player?.name}
              </div>
              <div>
                <h3 className="font-display text-xl font-bold text-[#1e150e]">
                  {drawn.card.title}
                </h3>
                <p className="mt-2.5 text-sm text-[#3d3023] leading-relaxed">
                  {drawn.card.description}
                </p>
              </div>
              <div className="space-y-2">
                {isAiCard && (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full rounded-full bg-[#dfd1b5] overflow-hidden">
                      <div
                        data-testid="ai-card-countdown"
                        className={`h-full rounded-full transition-[width] duration-75 ${
                          isChance ? 'bg-[#b44b15]' : 'bg-[#1c4386]'
                        }`}
                        style={{ width: `${Math.round((1 - progress) * 100)}%` }}
                      />
                    </div>
                    <div className="text-[10px] font-medium text-[#6b5842]">
                      AI reading card…
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={onConfirm}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#1e150e] hover:bg-[#312317] text-[#f7efdd] font-semibold text-sm transition-colors"
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// 4. Debt / Bankruptcy Prompt Modal
export function DebtPromptModal({
  state,
  debt,
  onPayDebt,
  onOpenManage,
  onTakeBankLoan,
  onDeclareBankruptcy,
}: {
  state: GameState;
  debt: PendingDebt;
  onPayDebt: () => void;
  onOpenManage: () => void;
  onTakeBankLoan?: () => void;
  onDeclareBankruptcy: () => void;
}) {
  const debtor = getPlayerById(state, debt.debtorId);
  const creditor = debt.creditorId ? getPlayerById(state, debt.creditorId) : null;
  if (!debtor) return null;

  const canPayNow = debtor.cash >= debt.amount;
  const maxLiquidable = getMaxLiquidableCash(state, debtor.id);
  const canTakeLoan = canTakeTycoonBankLoan(state, debtor.id);
  const maxTotalRescue = maxLiquidable + (canTakeLoan ? TYCOON_BANK_LOAN_AMOUNT : 0);
  const canPotentiallyPay = maxLiquidable >= debt.amount;

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Payment Required"
    >
      <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl border-t sm:border border-red-400/45 bg-[#19100e]/96 px-5 pt-3 pb-6 sm:p-5 shadow-2xl space-y-4 max-h-[88dvh] overflow-y-auto luxury-scroll">
        <BottomSheetHandle />
        <div className="flex items-center gap-2.5 text-red-300">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <h2 className="font-display text-lg font-bold">Payment Required</h2>
        </div>

        <p className="text-sm text-[#e8d9be]">
          <strong>{debtor.name}</strong> owes{' '}
          <strong className="font-tabular text-red-300">${debt.amount.toLocaleString()}</strong> to{' '}
          <strong>{creditor ? creditor.name : 'the Bank'}</strong> for {debt.reason}.
        </p>

        <div className="rounded-lg bg-[#251815] border border-white/10 p-3.5 text-xs space-y-1.5">
          <div className="flex justify-between">
            <span className="text-[#bda984]">Current Cash</span>
            <span className="font-tabular font-semibold">${debtor.cash.toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#bda984]">Max Funds if Liquidated</span>
            <span className="font-tabular font-semibold">${maxLiquidable.toLocaleString()}</span>
          </div>
          {state.gameMode === 'tycoon_rush' && (
            <div className="flex justify-between">
              <span className="text-[#bda984]">Emergency Bank Loan</span>
              <span className="font-tabular font-semibold text-[#e7c46e]">
                {canTakeLoan ? `+$${TYCOON_BANK_LOAN_AMOUNT.toLocaleString()} Available` : 'Used'}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {canPayNow ? (
            <button
              type="button"
              onClick={onPayDebt}
              className="w-full py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] text-[#18100a] font-semibold text-sm"
            >
              Pay ${debt.amount.toLocaleString()} Now
            </button>
          ) : (
            <>
              {canTakeLoan && onTakeBankLoan && (
                <button
                  type="button"
                  data-testid="debt-bank-loan-btn"
                  onClick={onTakeBankLoan}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2"
                >
                  <Coins className="w-4 h-4 shrink-0" />
                  Borrow ${TYCOON_BANK_LOAN_AMOUNT.toLocaleString()} Emergency Bank Loan
                </button>
              )}
              {canPotentiallyPay ? (
                <button
                  type="button"
                  onClick={onOpenManage}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] text-[#18100a] font-semibold text-sm"
                >
                  Mortgage / Sell Buildings to Raise Cash
                </button>
              ) : !canTakeLoan && maxTotalRescue < debt.amount ? (
                <div className="text-xs text-red-200/90">
                  Even after liquidating all assets, you cannot cover this debt.
                </div>
              ) : maxLiquidable > debtor.cash ? (
                <button
                  type="button"
                  onClick={onOpenManage}
                  className="w-full py-2.5 px-4 rounded-lg border border-[#d4af5a]/45 bg-[#251a12] hover:bg-[#312217] text-[#f3dfb0] font-semibold text-sm"
                >
                  Mortgage / Sell Buildings (${maxLiquidable.toLocaleString()} Max)
                </button>
              ) : null}
            </>
          )}

          <button
            type="button"
            onClick={onDeclareBankruptcy}
            className="w-full py-2 px-4 rounded-lg border border-red-400/40 bg-[#2d1414] hover:bg-[#3f1c1c] text-red-200 text-xs font-semibold"
          >
            Declare Bankruptcy
          </button>
        </div>
      </div>
    </div>
  );
}

// 5. Manage Properties Drawer (Even-Build Houses/Hotels & Mortgages)
export function ManagePropertiesDrawer({
  state,
  playerId,
  onClose,
  onBuild,
  onSell,
  onMortgage,
  onUnmortgage,
  onFocusSpace,
  onTakeBankLoan,
}: {
  state: GameState;
  playerId: string;
  onClose: () => void;
  onBuild: (spaceIndex: number) => void;
  onSell: (spaceIndex: number) => void;
  onMortgage: (spaceIndex: number) => void;
  onUnmortgage: (spaceIndex: number) => void;
  onFocusSpace: (spaceIndex: number) => void;
  onTakeBankLoan?: () => void;
}) {
  const player = getPlayerById(state, playerId);
  if (!player) return null;

  const ownedIndices = getPlayerOwnedSpaces(state, playerId);
  const canTakeLoan = canTakeTycoonBankLoan(state, playerId);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-stretch sm:justify-end bg-black/50 sm:bg-transparent"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md h-[82dvh] sm:h-full rounded-t-2xl sm:rounded-none border-t sm:border-t-0 sm:border-l border-[#d4af5a]/45 bg-[#16100c]/96 shadow-2xl flex flex-col"
        role="dialog"
        aria-modal="true"
        aria-label="Manage Properties"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-2.5 sm:pt-0">
          <BottomSheetHandle />
        </div>
        <div className="px-5 py-3 sm:py-4 border-b border-[#d4af5a]/25 flex items-center justify-between shrink-0">
          <div>
            <h2 className="font-display text-lg font-bold text-[#faf0da]">Manage Properties</h2>
            <p className="text-xs text-[#cbb893] font-tabular">
              {player.name} · Cash ${player.cash.toLocaleString()} · {ownedIndices.length} Deeds
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Manage Properties"
            onClick={onClose}
            className="p-2 rounded-lg text-[#cbb893] hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {state.gameMode === 'tycoon_rush' && (
          <div className="px-4 py-2.5 border-b border-[#d4af5a]/20 bg-[#1e150f] flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#f2dba4]">Emergency Bank Loan</div>
              <div className="text-[11px] text-[#b4a07e]">
                {canTakeLoan
                  ? `One-time bailout (+$${TYCOON_BANK_LOAN_AMOUNT.toLocaleString()} cash)`
                  : 'Already claimed for this match'}
              </div>
            </div>
            {canTakeLoan && onTakeBankLoan ? (
              <button
                type="button"
                data-testid="manage-bank-loan-btn"
                onClick={onTakeBankLoan}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] text-[#18100a] text-xs font-bold font-tabular flex items-center gap-1.5"
              >
                <Coins className="w-3.5 h-3.5" />
                +${TYCOON_BANK_LOAN_AMOUNT.toLocaleString()} Bank Loan
              </button>
            ) : (
              <span
                data-testid="manage-bank-loan-used"
                className="shrink-0 px-2.5 py-1 rounded border border-[#d4af5a]/20 bg-[#241a12] text-[11px] font-semibold text-[#8f7e60]"
              >
                Loan Used
              </span>
            )}
          </div>
        )}

      <div className="flex-1 overflow-y-auto luxury-scroll p-4 space-y-2.5">
        {ownedIndices.length === 0 ? (
          <div className="text-center py-12 text-sm text-[#9c8b70]">
            You do not own any properties yet. Land on unowned streets to purchase Title Deeds.
          </div>
        ) : (
          ownedIndices.map((idx) => {
            const space = BOARD_SPACES[idx];
            const own = state.ownership[idx];
            if (!space || !own) return null;

            const hasMonopoly =
              space.colorGroup && space.kind === 'street'
                ? ownsFullColorGroup(state.ownership, playerId, space.colorGroup)
                : false;
            const buildable = canBuildOnSpace(state, playerId, idx);
            const sellable = canSellOnSpace(state, playerId, idx);
            const mortgageable = canMortgageSpace(state, playerId, idx);
            const unmortgageable = canUnmortgageSpace(state, playerId, idx);
            const unmortCost = getUnmortgageCost(space);

            return (
              <div
                key={idx}
                className="rounded-lg border border-[#d4af5a]/25 bg-[#201711] p-3 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onFocusSpace(idx)}
                    className="flex items-center gap-2.5 text-left group min-w-0"
                  >
                    <span
                      className="w-3.5 h-8 rounded-sm shrink-0 border border-black/30"
                      style={{ backgroundColor: space.colorHex ?? '#555' }}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#faf0da] group-hover:text-[#e6c36d] truncate">
                        {space.name}
                      </div>
                      <div className="text-[11px] text-[#bda984]">
                        {space.colorGroup ? COLOR_GROUP_LABELS[space.colorGroup] : ''}
                        {hasMonopoly ? ' · Full Set' : ''}
                        {own.mortgaged ? ' · Mortgaged' : ''}
                      </div>
                    </div>
                  </button>

                  {/* Houses / Hotel / Landmark indicator */}
                  {space.kind === 'street' && (
                    <div className="flex items-center gap-1 text-xs shrink-0">
                      {own.isLandmark ? (
                        <span className="flex items-center gap-1 text-[#f3cf72] font-bold">
                          <Crown className="w-3.5 h-3.5" /> Landmark
                        </span>
                      ) : state.gameMode === 'tycoon_rush' ? (
                        own.houses >= 3 ? (
                          <span className="flex items-center gap-1 text-red-300 font-semibold">
                            <Building2 className="w-3.5 h-3.5" /> Grand Hotel
                          </span>
                        ) : own.houses > 0 ? (
                          <span className="flex items-center gap-1 text-emerald-300 font-semibold">
                            <Home className="w-3.5 h-3.5" /> {getTycoonTierLabel(own.houses)}
                          </span>
                        ) : (
                          <span className="text-[#8a7962]">Land</span>
                        )
                      ) : own.houses === 5 ? (
                        <span className="flex items-center gap-1 text-red-300 font-semibold">
                          <Building2 className="w-3.5 h-3.5" /> Hotel
                        </span>
                      ) : own.houses > 0 ? (
                        <span className="flex items-center gap-1 text-emerald-300 font-semibold font-tabular">
                          <Home className="w-3.5 h-3.5" /> {own.houses}
                        </span>
                      ) : (
                        <span className="text-[#8a7962]">0 Houses</span>
                      )}
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {space.kind === 'street' && !own.isLandmark && (
                    <>
                      {state.gameMode === 'tycoon_rush' && own.houses >= 3 ? (
                        <span
                          data-testid={`landmark-hint-${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#e6c169]/35 bg-[#2a1d11] text-[#f3cf72] text-[11px] font-semibold"
                        >
                          <Crown className="w-3.5 h-3.5 shrink-0" />
                          Land on tile again to Crown Landmark (${getTycoonLandmarkCost(space)})
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!buildable}
                          onClick={() => onBuild(idx)}
                          className="px-2.5 py-1.5 rounded bg-emerald-800/80 hover:bg-emerald-700 disabled:opacity-30 text-emerald-50 text-xs font-medium whitespace-nowrap"
                        >
                          {state.gameMode === 'tycoon_rush'
                            ? `Upgrade to ${getTycoonTierLabel(own.houses + 1)} ($${space.houseCost})`
                            : own.houses === 4
                              ? `Build Hotel ($${space.houseCost})`
                              : `+ House ($${space.houseCost})`}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!sellable}
                        onClick={() => onSell(idx)}
                        className="px-2.5 py-1.5 rounded bg-[#36261a] hover:bg-[#493424] disabled:opacity-30 text-[#f1e4cb] text-xs font-medium whitespace-nowrap"
                      >
                        Sell (+${Math.floor((space.houseCost ?? 0) / 2)})
                      </button>
                    </>
                  )}
                  {own.isLandmark && (
                    <span className="text-[11px] font-semibold text-[#e8c66e]">
                      Protected Monument · Revisit tile to collect +$50 dividend
                    </span>
                  )}
                  {state.gameMode === 'tycoon_rush' &&
                    (space.kind === 'railroad' || space.kind === 'utility') && (
                      <span
                        data-testid={`immune-hint-${idx}`}
                        className="text-[11px] font-semibold text-[#e8c66e]"
                      >
                        {space.kind === 'railroad' ? 'Protected Resort' : 'Protected Utility'} ·
                        Immune to Hostile Takeover
                      </span>
                    )}

                  {!own.mortgaged ? (
                    <button
                      type="button"
                      disabled={!mortgageable}
                      onClick={() => onMortgage(idx)}
                      className="ml-auto px-2.5 py-1.5 rounded border border-[#d4af5a]/35 bg-[#18110c] hover:bg-[#2a1e16] disabled:opacity-30 text-[#dfca9c] text-xs font-medium whitespace-nowrap"
                    >
                      Mortgage (+${space.mortgageValue})
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!unmortgageable}
                      onClick={() => onUnmortgage(idx)}
                      className="ml-auto px-2.5 py-1.5 rounded bg-[#c89d47] hover:bg-[#d8ae58] disabled:opacity-35 text-[#18100a] text-xs font-semibold whitespace-nowrap"
                    >
                      Unmortgage (-${unmortCost})
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
      </div>
    </div>
  );
}

// 6. Player & AI Trade Modal
export function TradeModal({
  state,
  fromPlayerId,
  onClose,
  onSubmitOffer,
}: {
  state: GameState;
  fromPlayerId: string;
  onClose: () => void;
  onSubmitOffer: (offer: TradeOffer) => { accepted: boolean; message: string };
}) {
  const fromPlayer = getPlayerById(state, fromPlayerId);
  const partners = state.players.filter((p) => !p.bankrupt && p.id !== fromPlayerId);
  const [partnerId, setPartnerId] = useState(partners[0]?.id ?? '');
  const [offerCashInput, setOfferCashInput] = useState('0');
  const [requestCashInput, setRequestCashInput] = useState('0');
  const [offerProps, setOfferProps] = useState<number[]>([]);
  const [requestProps, setRequestProps] = useState<number[]>([]);
  const [offerJail, setOfferJail] = useState(0);
  const [requestJail, setRequestJail] = useState(0);
  const [feedback, setFeedback] = useState<{ accepted: boolean; text: string } | null>(null);
  const [tradeCompleted, setTradeCompleted] = useState(false);

  useEffect(() => {
    if (!tradeCompleted) return;
    const timer = window.setTimeout(onClose, 900);
    return () => window.clearTimeout(timer);
  }, [tradeCompleted, onClose]);

  const partner = getPlayerById(state, partnerId);
  if (!fromPlayer || !partner) return null;

  const parseCash = (raw: string, maxCash: number): number => {
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    const parsed = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.min(maxCash, parsed);
  };

  const offerCash = parseCash(offerCashInput, fromPlayer.cash);
  const requestCash = parseCash(requestCashInput, partner.cash);

  const myTradable = getPlayerOwnedSpaces(state, fromPlayerId).filter((idx) =>
    canTradeSpace(state, fromPlayerId, idx),
  );
  const partnerTradable = getPlayerOwnedSpaces(state, partnerId).filter((idx) =>
    canTradeSpace(state, partnerId, idx),
  );

  // Filter selections against currently tradable spaces
  const validOfferProps = offerProps.filter((idx) => myTradable.includes(idx));
  const validRequestProps = requestProps.filter((idx) => partnerTradable.includes(idx));

  const toggleItem = (list: number[], setList: (v: number[]) => void, idx: number) => {
    if (tradeCompleted) return;
    setFeedback(null);
    setList(list.includes(idx) ? list.filter((x) => x !== idx) : [...list, idx]);
  };

  const hasOfferSide = offerCash > 0 || validOfferProps.length > 0 || offerJail > 0;
  const hasRequestSide = requestCash > 0 || validRequestProps.length > 0 || requestJail > 0;
  const canSubmit = !tradeCompleted && hasOfferSide && hasRequestSide;

  const formatSideSummary = (cash: number, propIds: number[], jailCards: number): string => {
    const parts: string[] = [];
    if (cash > 0) parts.push(`$${cash.toLocaleString()}`);
    for (const idx of propIds) {
      parts.push(BOARD_SPACES[idx]?.shortName ?? `Tile #${idx}`);
    }
    if (jailCards > 0) parts.push(`${jailCards} Jail Card`);
    return parts.length > 0 ? parts.join(' + ') : 'Nothing selected';
  };

  const handlePropose = () => {
    if (!canSubmit) {
      setFeedback({
        accepted: false,
        text: !hasOfferSide
          ? 'Select cash, a property, or a Jail card to offer.'
          : 'Select at least one property, cash, or card you want to receive.',
      });
      return;
    }

    const result = onSubmitOffer({
      fromPlayerId,
      toPlayerId: partnerId,
      offerCash,
      requestCash,
      offerProperties: validOfferProps,
      requestProperties: validRequestProps,
      offerJailCards: offerJail,
      requestJailCards: requestJail,
    });
    setFeedback({ accepted: result.accepted, text: result.message });
    if (result.accepted) {
      setTradeCompleted(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Trade Negotiation"
    >
      <div className="w-full sm:max-w-2xl rounded-t-2xl sm:rounded-xl border-t sm:border border-[#d4af5a]/50 bg-[#17100c]/96 shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]">
        <div className="pt-2.5 sm:pt-0">
          <BottomSheetHandle />
        </div>
        <div className="px-5 py-3 sm:py-4 border-b border-[#d4af5a]/25 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <ArrowLeftRight className="w-5 h-5 text-[#dfb862]" />
            <h2 className="font-display text-lg font-bold text-[#faf0da]">Trade Negotiation</h2>
          </div>
          <button
            type="button"
            aria-label="Close Trade Modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#cbb893] hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto luxury-scroll space-y-4">
          {/* Partner selector */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#cbb893]">Trade With:</span>
            {partners.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={tradeCompleted}
                onClick={() => {
                  setPartnerId(p.id);
                  setRequestProps([]);
                  setRequestCashInput('0');
                  setRequestJail(0);
                  setFeedback(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  p.id === partnerId
                    ? 'bg-[#c89d47] text-[#18100a] border-[#e2bd68] font-semibold'
                    : 'bg-[#221811] text-[#d9c8a9] border-[#d4af5a]/25 hover:border-[#d4af5a]/55'
                }`}
              >
                {p.name} {p.isAI ? '(AI)' : ''} · ${p.cash}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Your Offer */}
            <div className="rounded-lg border border-[#d4af5a]/25 bg-[#201610] p-4 space-y-3">
              <div className="text-xs font-semibold text-[#e5c471]">
                You Give ({fromPlayer.name})
              </div>
              <div>
                <label htmlFor="offer-cash" className="text-xs text-[#bda984] block mb-1">
                  Cash (max ${fromPlayer.cash})
                </label>
                <input
                  id="offer-cash"
                  type="number"
                  min={0}
                  max={fromPlayer.cash}
                  step={10}
                  disabled={tradeCompleted}
                  value={offerCashInput}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    setFeedback(null);
                    const raw = e.target.value;
                    if (raw === '') {
                      setOfferCashInput('');
                      return;
                    }
                    const clamped = parseCash(raw, fromPlayer.cash);
                    setOfferCashInput(String(clamped));
                  }}
                  onBlur={() => setOfferCashInput(String(offerCash))}
                  className="w-full rounded border border-[#d4af5a]/30 bg-[#120d09] px-3 py-1.5 text-sm font-tabular text-[#faf0da]"
                />
              </div>

              {fromPlayer.getOutOfJailCards > 0 && (
                <label className="flex items-center gap-2 text-xs text-[#e8d9be]">
                  <input
                    type="checkbox"
                    disabled={tradeCompleted}
                    checked={offerJail > 0}
                    onChange={(e) => {
                      setFeedback(null);
                      setOfferJail(e.target.checked ? 1 : 0);
                    }}
                  />
                  Include Get Out of Jail Free Card
                </label>
              )}

              <div className="space-y-1.5 max-h-40 overflow-y-auto luxury-scroll">
                <div className="text-xs text-[#bda984]">Your Properties</div>
                {myTradable.length === 0 ? (
                  <div className="text-xs text-[#7d6c56]">No unimproved properties to offer</div>
                ) : (
                  myTradable.map((idx) => {
                    const space = BOARD_SPACES[idx];
                    const own = state.ownership[idx];
                    const selected = validOfferProps.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={tradeCompleted}
                        onClick={() => toggleItem(validOfferProps, setOfferProps, idx)}
                        className={`w-full px-2.5 py-1.5 rounded text-left text-xs flex items-center justify-between gap-2 border ${
                          selected
                            ? 'bg-[#3b2a19] border-[#e2bd68] text-[#fff4dc]'
                            : 'bg-[#16100c] border-white/10 text-[#cbb998]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: space.colorHex ?? '#666' }}
                          />
                          <span className="truncate">{space.name}</span>
                        </span>
                        <span className="text-[10px] text-[#9b896a] shrink-0 font-tabular">
                          {own?.mortgaged ? 'Mortgaged' : `$${space.price ?? 0}`}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* You Request */}
            <div className="rounded-lg border border-[#d4af5a]/25 bg-[#201610] p-4 space-y-3">
              <div className="text-xs font-semibold text-[#e5c471]">
                You Receive ({partner.name})
              </div>
              <div>
                <label htmlFor="request-cash" className="text-xs text-[#bda984] block mb-1">
                  Cash (max ${partner.cash})
                </label>
                <input
                  id="request-cash"
                  type="number"
                  min={0}
                  max={partner.cash}
                  step={10}
                  disabled={tradeCompleted}
                  value={requestCashInput}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => {
                    setFeedback(null);
                    const raw = e.target.value;
                    if (raw === '') {
                      setRequestCashInput('');
                      return;
                    }
                    const clamped = parseCash(raw, partner.cash);
                    setRequestCashInput(String(clamped));
                  }}
                  onBlur={() => setRequestCashInput(String(requestCash))}
                  className="w-full rounded border border-[#d4af5a]/30 bg-[#120d09] px-3 py-1.5 text-sm font-tabular text-[#faf0da]"
                />
              </div>

              {partner.getOutOfJailCards > 0 && (
                <label className="flex items-center gap-2 text-xs text-[#e8d9be]">
                  <input
                    type="checkbox"
                    disabled={tradeCompleted}
                    checked={requestJail > 0}
                    onChange={(e) => {
                      setFeedback(null);
                      setRequestJail(e.target.checked ? 1 : 0);
                    }}
                  />
                  Request Get Out of Jail Free Card
                </label>
              )}

              <div className="space-y-1.5 max-h-40 overflow-y-auto luxury-scroll">
                <div className="text-xs text-[#bda984]">{partner.name}&apos;s Properties</div>
                {partnerTradable.length === 0 ? (
                  <div className="text-xs text-[#7d6c56]">No unimproved properties available</div>
                ) : (
                  partnerTradable.map((idx) => {
                    const space = BOARD_SPACES[idx];
                    const own = state.ownership[idx];
                    const selected = validRequestProps.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={tradeCompleted}
                        onClick={() => toggleItem(validRequestProps, setRequestProps, idx)}
                        className={`w-full px-2.5 py-1.5 rounded text-left text-xs flex items-center justify-between gap-2 border ${
                          selected
                            ? 'bg-[#3b2a19] border-[#e2bd68] text-[#fff4dc]'
                            : 'bg-[#16100c] border-white/10 text-[#cbb998]'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: space.colorHex ?? '#666' }}
                          />
                          <span className="truncate">{space.name}</span>
                        </span>
                        <span className="text-[10px] text-[#9b896a] shrink-0 font-tabular">
                          {own?.mortgaged ? 'Mortgaged' : `$${space.price ?? 0}`}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>

          {/* Live Deal Summary */}
          <div
            data-testid="trade-summary"
            className="rounded-lg border border-[#d4af5a]/30 bg-[#130d09] px-3.5 py-2.5 text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
          >
            <span className="text-[#d9c7a4]">
              <strong className="text-rose-300">Give:</strong>{' '}
              {formatSideSummary(offerCash, validOfferProps, offerJail)}
            </span>
            <span className="text-[#d9c7a4]">
              <strong className="text-emerald-300">Receive:</strong>{' '}
              {formatSideSummary(requestCash, validRequestProps, requestJail)}
            </span>
          </div>

          {feedback && (
            <div
              data-testid="trade-feedback"
              className={`rounded-lg border px-4 py-2.5 text-xs ${
                feedback.accepted
                  ? 'border-emerald-400/50 bg-[#12261b] text-emerald-200'
                  : 'border-[#d4af5a]/40 bg-[#271c12] text-[#f6e6c3]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#d4af5a]/30 text-xs font-medium text-[#d6c5a3] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="trade-submit-btn"
              disabled={!canSubmit}
              onClick={handlePropose}
              className="px-5 py-2 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] disabled:opacity-40 disabled:cursor-not-allowed text-[#18100a] text-xs font-bold"
            >
              {tradeCompleted
                ? 'Trade Completed!'
                : partner.isAI
                  ? `Propose Trade to ${partner.name}`
                  : `Execute Trade with ${partner.name}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 6b. Incoming AI Trade Proposal Modal
export function IncomingTradeModal({
  state,
  offer,
  onAccept,
  onDecline,
}: {
  state: GameState;
  offer: TradeOffer;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const from = getPlayerById(state, offer.fromPlayerId);
  const to = getPlayerById(state, offer.toPlayerId);
  if (!from || !to) return null;

  const completesProposerSet = offer.requestProperties.some((idx) => {
    const group = BOARD_SPACES[idx]?.colorGroup;
    if (!group || group === 'railroad' || group === 'utility') return false;
    const groupSpaces = COLOR_GROUP_SPACES[group];
    return groupSpaces.every(
      (gIdx) =>
        (state.ownership[gIdx]?.ownerId === from.id && !offer.offerProperties.includes(gIdx)) ||
        offer.requestProperties.includes(gIdx),
    );
  });

  const renderAssetSide = (
    cash: number,
    propIds: number[],
    jailCards: number,
    emptyLabel: string,
  ) => {
    const hasNothing = cash === 0 && propIds.length === 0 && jailCards === 0;
    if (hasNothing) {
      return <div className="text-xs text-[#8d7c63]">{emptyLabel}</div>;
    }
    return (
      <div className="space-y-2">
        {cash > 0 && (
          <div className="rounded-lg border border-[#d4af5a]/25 bg-[#16100c] px-3 py-2 flex items-center justify-between">
            <span className="text-xs text-[#cbb998]">Cash</span>
            <span className="font-display text-base font-bold text-[#f2d079] font-tabular">
              ${cash.toLocaleString()}
            </span>
          </div>
        )}
        {propIds.map((idx) => {
          const space = BOARD_SPACES[idx];
          const own = state.ownership[idx];
          if (!space) return null;
          return (
            <div
              key={idx}
              className="rounded-lg border border-[#d4af5a]/25 bg-[#16100c] px-3 py-2 flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: space.colorHex ?? '#666' }}
                />
                <span className="text-xs font-medium text-[#faf0da] truncate">{space.name}</span>
              </span>
              <span className="text-[11px] text-[#a79575] font-tabular shrink-0">
                {own?.mortgaged ? 'Mortgaged' : `$${space.price ?? 0}`}
              </span>
            </div>
          );
        })}
        {jailCards > 0 && (
          <div className="rounded-lg border border-[#d4af5a]/25 bg-[#16100c] px-3 py-2 text-xs text-[#e8d9be]">
            {jailCards} × Get Out of Jail Free Card
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Incoming Trade Proposal"
    >
      <div className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-xl border-t sm:border border-[#d4af5a]/55 bg-[#17100c]/96 shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]">
        <div className="pt-2.5 sm:pt-0">
          <BottomSheetHandle />
        </div>
        <div className="px-5 py-3.5 border-b border-[#d4af5a]/25 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <PlayerPortrait player={from} size="sm" />
            <div>
              <h2 className="font-display text-lg font-bold text-[#faf0da] leading-tight">
                Incoming Trade Offer
              </h2>
              <p className="text-xs text-[#cbb893] flex items-center gap-1.5 mt-0.5">
                <TokenIcon token={from.token} color={from.color} className="w-3.5 h-3.5" />
                <span>{from.name} wants to make a deal with you</span>
              </p>
            </div>
          </div>
        </div>

        <div className="p-5 overflow-y-auto luxury-scroll space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="rounded-lg border border-emerald-400/30 bg-[#182019] p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-emerald-300">
                You Receive ({from.name} offers)
              </div>
              {renderAssetSide(
                offer.offerCash,
                offer.offerProperties,
                offer.offerJailCards,
                'Nothing offered',
              )}
            </div>

            <div className="rounded-lg border border-rose-400/30 bg-[#221614] p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-rose-300">
                You Give ({to.name})
              </div>
              {renderAssetSide(
                offer.requestCash,
                offer.requestProperties,
                offer.requestJailCards,
                'Nothing requested',
              )}
            </div>
          </div>

          {completesProposerSet && (
            <div className="rounded-lg border border-[#d4af5a]/35 bg-[#251b11] px-3.5 py-2 text-xs text-[#edd8a7]">
              Heads up: accepting this trade gives {from.name} a complete color set so they can build houses.
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              data-testid="incoming-trade-decline"
              onClick={onDecline}
              className="flex-1 py-2.5 px-4 rounded-lg border border-[#d4af5a]/35 bg-[#241a13] hover:bg-[#312319] text-xs font-semibold text-[#e2d2b5]"
            >
              Decline
            </button>
            <button
              type="button"
              data-testid="incoming-trade-accept"
              onClick={onAccept}
              className="flex-1 py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] text-xs font-bold text-[#18100a]"
            >
              Accept Trade
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 7. Title Deed Inspector Modal
export function TileInspectorModal({
  state,
  spaceIndex,
  onClose,
  onFocusSpace,
}: {
  state: GameState;
  spaceIndex: number;
  onClose: () => void;
  onFocusSpace: (idx: number) => void;
}) {
  const space = BOARD_SPACES[spaceIndex];
  if (!space) return null;
  const own = state.ownership[spaceIndex];
  const owner = own ? getPlayerById(state, own.ownerId) : undefined;

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${getSpaceDisplayName(spaceIndex, state.gameMode)}`}
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-xl border-t sm:border border-[#d4af5a]/50 bg-[#17100c]/96 px-4 pt-3 pb-6 sm:p-4 shadow-2xl space-y-3 max-h-[88dvh] overflow-y-auto luxury-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <BottomSheetHandle />
        <div className="flex items-center justify-between">
          <span className="text-xs text-[#cbb893]">Tile #{spaceIndex} · Title Deed Inspector</span>
          <button
            type="button"
            aria-label="Close Inspector"
            onClick={onClose}
            className="p-1 rounded text-[#cbb893] hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <TitleDeedCard
          space={space}
          ownership={own}
          owner={owner}
          gameMode={state.gameMode}
          festivalMultiplier={
            state.festivalSpaceIndex === spaceIndex ? state.festivalMultiplier : 1
          }
        />

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              onFocusSpace(spaceIndex);
              onClose();
            }}
            className="flex-1 py-2 px-3 rounded-lg border border-[#d4af5a]/40 bg-[#251b13] hover:bg-[#33251a] text-xs font-medium text-[#f5ebda]"
          >
            Focus Camera Here
          </button>
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] text-xs font-semibold text-[#18100a]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// 8. Rules Reference Modal
export function RulesModal({
  onClose,
  initialMode = 'tycoon_rush',
}: {
  onClose: () => void;
  initialMode?: GameMode;
}) {
  const [tab, setTab] = useState<GameMode>(initialMode);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Rules Reference"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-xl border-t sm:border border-[#d4af5a]/50 bg-[#17100c]/96 px-5 pt-3 pb-6 sm:p-5 shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto luxury-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <BottomSheetHandle />
        <div className="flex items-center justify-between border-b border-[#d4af5a]/25 pb-3">
          <div className="flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-[#dfb862]" />
            <h2 className="font-display text-lg font-bold text-[#faf0da]">Rules Reference</h2>
          </div>
          <button
            type="button"
            aria-label="Close Rules"
            onClick={onClose}
            className="p-1.5 rounded text-[#cbb893] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab('tycoon_rush')}
            className={`py-1.5 px-3 rounded-lg text-xs font-bold border transition-colors ${
              tab === 'tycoon_rush'
                ? 'bg-[#c89d47] text-[#18100a] border-[#e6c169]'
                : 'bg-[#221811] text-[#d9c8a9] border-[#d4af5a]/25'
            }`}
          >
            Tycoon Rush
          </button>
          <button
            type="button"
            onClick={() => setTab('classic')}
            className={`py-1.5 px-3 rounded-lg text-xs font-bold border transition-colors ${
              tab === 'classic'
                ? 'bg-[#c89d47] text-[#18100a] border-[#e6c169]'
                : 'bg-[#221811] text-[#d9c8a9] border-[#d4af5a]/25'
            }`}
          >
            Classic Tabletop
          </button>
        </div>

        {tab === 'tycoon_rush' ? (
          <div className="space-y-3 text-xs text-[#dfd1b5] leading-relaxed">
            <div>
              <h3 className="font-display text-sm font-bold text-[#e7c46e]">Instant Builds &amp; Landmarks</h3>
              <p className="mt-1">
                No waiting for a full color set! Build Land, Villa, Estate, or Grand Hotel immediately when you buy a street. Revisit your own Grand Hotel to crown an untouchable Golden Landmark (1.5× Hotel rent, immune to Takeover).
              </p>
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[#e7c46e]">Hostile Takeovers &amp; Angel Cards</h3>
              <p className="mt-1">
                Landing on an opponent&apos;s non-Landmark street lets you pay rent (or waive 100% with an Angel Card) and buy it out at 2× investment paid directly to the owner, inheriting its buildings! Railroads and Utilities are immune to Takeovers.
              </p>
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[#e7c46e]">Instant Full-Set Victory</h3>
              <p className="mt-1">
                Win immediately without waiting for bankruptcies by claiming 3 full Color Sets, all deeds along 1 full Board Side, or all 4 Railroads!
              </p>
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[#e7c46e]">High-Roller Bankroll &amp; World Travel</h3>
              <p className="mt-1">
                Start with ${TYCOON_STARTING_CASH.toLocaleString()} cash, earn +${TYCOON_GO_SALARY} passing GO, and claim a one-time +${TYCOON_BANK_LOAN_AMOUNT.toLocaleString()} Emergency Bank Loan in Manage Properties or when facing debt. Free Parking becomes World Travel (fly to any tile, +${TYCOON_GO_SALARY} passing GO), and GO hosts a 2×–4× Festival!
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-xs text-[#dfd1b5] leading-relaxed">
            <div>
              <h3 className="font-display text-sm font-bold text-[#e7c46e]">Doubles &amp; Jail</h3>
              <p className="mt-1">
                Rolling doubles grants an extra turn. Rolling 3 consecutive doubles sends you straight to Jail. In Jail, escape by rolling doubles within 3 turns, paying $50 bail, or using a Get Out of Jail Free card.
              </p>
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[#e7c46e]">Buying &amp; Auctions</h3>
              <p className="mt-1">
                Landing on any unowned street, railroad, or utility lets you purchase it at list price or open an immediate multi-player Auction to the highest bidder.
              </p>
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[#e7c46e]">Monopolies &amp; Even-Build Rule</h3>
              <p className="mt-1">
                Owning every street in a color group doubles unimproved rent and unlocks Houses and Hotels. Houses must be built and sold evenly across the color group.
              </p>
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-[#e7c46e]">Controls</h3>
              <p className="mt-1">
                Drag to orbit the 3D tabletop, scroll to zoom, click any board tile to inspect its Title Deed, press Space to roll dice, O to reset the Overview camera, and M to mute sound.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// 8b. Net Worth Leaderboard Modal
export function LeaderboardModal({
  state,
  onClose,
}: {
  state: GameState;
  onClose: () => void;
}) {
  const rankings = getLeaderboardRankings(state);
  const activePlayer = getCurrentPlayer(state);
  const leaderNetWorth = rankings[0]?.netWorth ?? 0;
  const totalTableWealth = rankings.reduce((sum, r) => sum + r.netWorth, 0);
  const modeLabel = state.gameMode === 'tycoon_rush' ? 'Tycoon Rush' : 'Classic Tabletop';

  const getRankBadgeStyle = (rank: number, bankrupt: boolean) => {
    if (bankrupt) {
      return 'bg-[#2a1a1a] text-red-300/80 border-red-500/35';
    }
    if (rank === 1) {
      return 'bg-gradient-to-b from-[#f4d786] to-[#c49234] text-[#1a1007] border-[#fae5a7] shadow-[0_0_12px_rgba(232,193,97,0.35)]';
    }
    if (rank === 2) {
      return 'bg-gradient-to-b from-[#d8dde4] to-[#98a2b0] text-[#14171c] border-[#edf1f5]';
    }
    if (rank === 3) {
      return 'bg-gradient-to-b from-[#d89c68] to-[#9e6336] text-[#1a1007] border-[#e8b88c]';
    }
    return 'bg-[#261b13] text-[#cbb893] border-[#d4af5a]/30';
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-label="Leaderboard"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-xl border-t sm:border border-[#d4af5a]/55 bg-[#17100c]/98 px-5 pt-3 pb-6 sm:p-6 shadow-2xl space-y-4 max-h-[88dvh] overflow-y-auto luxury-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <BottomSheetHandle />
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#2a1d11] border border-[#d4af5a]/45 flex items-center justify-center shrink-0">
              <Trophy className="w-5 h-5 text-[#e7c46e]" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#faf0da] leading-tight">
                Leaderboard
              </h2>
              <p className="text-[11px] text-[#cbb893]">
                Turn {state.turnNumber} · {modeLabel} · Ranked by Net Worth
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Leaderboard"
            onClick={onClose}
            className="p-1.5 rounded text-[#cbb893] hover:text-white hover:bg-[#2a1e15] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="flex items-center justify-between px-3.5 py-2 rounded-lg bg-[#221811] border border-[#d4af5a]/25 text-xs">
          <span className="text-[#cbb893]">Total Table Wealth</span>
          <span className="font-bold text-[#f2cf7e] font-tabular">
            ${totalTableWealth.toLocaleString()}
          </span>
        </div>

        {/* Ranked Standings */}
        <ol className="space-y-2.5" aria-label="Player net worth standings">
          {rankings.map((entry) => {
            const { player } = entry;
            const isLeader = !player.bankrupt && entry.rank === 1 && leaderNetWorth > 0;
            const isCurrentTurn = !player.bankrupt && activePlayer?.id === player.id;
            const barWidthPct =
              !player.bankrupt && leaderNetWorth > 0
                ? Math.max(6, Math.round((entry.netWorth / leaderNetWorth) * 100))
                : 0;

            return (
              <li
                key={player.id}
                data-testid={`leaderboard-row-${player.id}`}
                className={`rounded-xl border p-3 transition-colors ${
                  player.bankrupt
                    ? 'bg-[#19120e]/70 border-[#d4af5a]/15 opacity-60'
                    : isLeader
                      ? 'bg-[#241910] border-[#e6c169]/60 shadow-[0_4px_18px_rgba(212,175,90,0.12)]'
                      : 'bg-[#1e150f] border-[#d4af5a]/25'
                }`}
              >
                <div className="flex items-center gap-3">
                  {/* Rank Medal */}
                  <div
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center text-xs font-extrabold font-tabular shrink-0 ${getRankBadgeStyle(
                      entry.rank,
                      player.bankrupt,
                    )}`}
                    aria-label={player.bankrupt ? 'Bankrupt' : `Rank ${entry.rank}`}
                  >
                    {player.bankrupt ? 'OUT' : `#${entry.rank}`}
                  </div>

                  {/* Portrait */}
                  <PlayerPortrait
                    player={player}
                    size="sm"
                    isCurrent={isCurrentTurn}
                    isWinner={isLeader}
                    ownsLandmark={entry.landmarkCount > 0}
                  />

                  {/* Name & Holdings */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                        style={{ backgroundColor: player.color }}
                      />
                      <span className="font-semibold text-sm text-[#faf0da] truncate">
                        {player.name}
                      </span>
                      {!player.isAI && (
                        <span className="px-1.5 py-0.5 rounded bg-[#c89d47]/25 border border-[#e6c169]/40 text-[9px] font-bold uppercase tracking-wider text-[#f4d786]">
                          YOU
                        </span>
                      )}
                      {isCurrentTurn && (
                        <span className="text-[10px] font-semibold text-emerald-300">
                          · Active
                        </span>
                      )}
                    </div>

                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#cbb893] flex-wrap font-tabular">
                      <span>
                        {entry.propertyCount} {entry.propertyCount === 1 ? 'deed' : 'deeds'}
                      </span>
                      {entry.monopolyCount > 0 && (
                        <span className="text-[#e7c46e]">
                          · {entry.monopolyCount} {entry.monopolyCount === 1 ? 'set' : 'sets'}
                        </span>
                      )}
                      {entry.landmarkCount > 0 && (
                        <span className="text-amber-300">
                          · {entry.landmarkCount}{' '}
                          {entry.landmarkCount === 1 ? 'landmark' : 'landmarks'}
                        </span>
                      )}
                      {player.bankrupt && <span className="text-red-300">· Bankrupt</span>}
                    </div>
                  </div>

                  {/* Total Net Worth & Breakdown */}
                  <div className="text-right shrink-0">
                    <div
                      className={`text-base font-bold font-tabular leading-tight ${
                        player.bankrupt
                          ? 'text-[#9e8c70]'
                          : isLeader
                            ? 'text-[#f7da88]'
                            : 'text-[#faf0da]'
                      }`}
                    >
                      ${entry.netWorth.toLocaleString()}
                    </div>
                    <div className="text-[10px] text-[#baa684] font-tabular mt-0.5">
                      Cash ${entry.cash.toLocaleString()} · Prop $
                      {entry.propertyValue.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Proportional Net Worth Bar */}
                {!player.bankrupt && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="flex-1 h-1.5 rounded-full bg-[#120c08] overflow-hidden border border-[#d4af5a]/15">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${barWidthPct}%`,
                          background: isLeader
                            ? 'linear-gradient(90deg, #c89d47, #f4d786)'
                            : player.color,
                        }}
                      />
                    </div>
                    <span className="text-[10px] text-[#9e8c70] font-tabular w-8 text-right shrink-0">
                      {entry.sharePercent}%
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        <p className="text-[11px] text-[#9e8c70] text-center">
          Net worth includes cash on hand, property deeds (or mortgage value if mortgaged),
          buildings, and Golden Landmarks.
        </p>
      </div>
    </div>
  );
}

// 9. Victory / Game Over Modal
export function VictoryModal({
  state,
  onPlayAgain,
  onReturnToLobby,
}: {
  state: GameState;
  onPlayAgain: () => void;
  onReturnToLobby: () => void;
}) {
  const winner = state.winnerId ? getPlayerById(state, state.winnerId) : null;
  if (!winner) return null;

  const ownedCount = getPlayerOwnedSpaces(state, winner.id).length;
  const netWorth = getPlayerNetWorth(state, winner.id);
  const isDefeat = resolveMatchAudioOutcome(state.players, state.winnerId) === 'defeat';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-label={isDefeat ? 'Defeat — Game Over' : 'Victory — Game Over'}
    >
      <div
        className={`w-full sm:max-w-md rounded-t-2xl sm:rounded-xl border-t-2 sm:border-2 ${
          isDefeat ? 'border-[#c95252]/70' : 'border-[#d4af5a]/65'
        } bg-[#17100c]/98 px-6 pt-3 pb-7 sm:p-6 shadow-2xl text-center space-y-5 max-h-[88dvh] overflow-y-auto luxury-scroll`}
      >
        <BottomSheetHandle />
        <div className="flex flex-col items-center gap-2.5">
          {isDefeat ? (
            <ShieldAlert className="w-9 h-9 text-[#e06c6c]" />
          ) : (
            <Trophy className="w-9 h-9 text-[#e7c46e]" />
          )}
          <PlayerPortrait
            player={winner}
            size="xl"
            isWinner
            ownsLandmark={Object.values(state.ownership).some(
              (o) => o.ownerId === winner.id && o.isLandmark,
            )}
          />
          <div
            className={`text-xs uppercase tracking-[0.22em] ${
              isDefeat ? 'text-[#e89595] font-semibold' : 'text-[#cbb893]'
            }`}
          >
            {isDefeat
              ? state.gameMode === 'tycoon_rush'
                ? 'Defeat · Rival Tycoon Won'
                : 'Defeat · Rival Won'
              : state.gameMode === 'tycoon_rush'
                ? 'Tycoon Rush Champion'
                : 'Grand Tycoon Champion'}
          </div>
          <h2 className="font-display text-3xl font-bold text-[#faf0da] flex items-center gap-2.5">
            <TokenIcon token={winner.token} color={winner.color} className="w-7 h-7" />
            {winner.name}
          </h2>
          {state.victoryReason && (
            <div
              className={`px-3 py-1 rounded-md border text-xs font-bold ${
                isDefeat
                  ? 'border-[#c95252]/50 bg-[#2a1313] text-[#f2a6a6]'
                  : 'border-[#e6c169]/50 bg-[#2a1d11] text-[#f4d482]'
              }`}
            >
              {state.victoryReason}
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3 rounded-lg bg-[#221811] border border-[#d4af5a]/25 p-4">
          <div>
            <div className="text-[11px] text-[#bda984]">Winner Net Worth</div>
            <div className="font-display text-lg font-bold text-[#e7c46e] font-tabular">
              ${netWorth.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#bda984]">Deeds Held</div>
            <div className="font-display text-lg font-bold text-[#faf0da] font-tabular">
              {ownedCount}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#bda984]">Turns</div>
            <div className="font-display text-lg font-bold text-[#faf0da] font-tabular">
              {state.turnNumber}
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="flex-1 py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] text-[#18100a] font-bold text-sm"
          >
            {isDefeat ? 'Rematch' : 'Play Again'}
          </button>
          <button
            type="button"
            onClick={onReturnToLobby}
            className="py-2.5 px-4 rounded-lg border border-[#d4af5a]/40 bg-[#241a13] hover:bg-[#312319] text-[#f5ebda] font-semibold text-sm"
          >
            Lobby
          </button>
        </div>
      </div>
    </div>
  );
}

// ================================
// Tycoon Rush Interactive Modals
// ================================

// 10. Tycoon Instant Multi-Tier Build / Landmark Modal
export function TycoonBuildModal({
  state,
  spaceIndex,
  playerId,
  isUpgrade,
  onConfirm,
  onSkip,
}: {
  state: GameState;
  spaceIndex: number;
  playerId: string;
  isUpgrade: boolean;
  onConfirm: (targetTier: number, buildLandmark: boolean) => void;
  onSkip: () => void;
}) {
  const space = BOARD_SPACES[spaceIndex];
  const player = getPlayerById(state, playerId);
  const own = state.ownership[spaceIndex];
  const currentHouses = own?.houses ?? 0;

  const isStreet = space?.kind === 'street';
  const basePrice = space?.price ?? 0;
  const houseCost = space?.houseCost ?? 0;
  const canCrownLandmark = Boolean(isUpgrade && isStreet && own && own.houses >= 3 && !own.isLandmark);
  const landmarkCost = space ? getTycoonLandmarkCost(space) : 0;

  const [selectedTier, setSelectedTier] = useState<number>(() => {
    if (!space || !player || !isStreet) return 0;
    if (isUpgrade) return Math.min(3, currentHouses + 1);
    // Default to highest affordable tier keeping a small buffer
    for (let t = 2; t >= 0; t--) {
      if (player.cash >= basePrice + t * houseCost + 200) return t;
    }
    return 0;
  });

  if (!space || !player) return null;

  const streetOptions = isStreet
    ? [
        { tier: 0, label: 'Land Only', rent: Math.round((space.rents?.[0] ?? 0) * 1.5) },
        { tier: 1, label: 'Villa (T1)', rent: space.rents?.[1] ?? 0 },
        { tier: 2, label: 'Estate (T2)', rent: space.rents?.[3] ?? 0 },
        { tier: 3, label: 'Grand Hotel (T3)', rent: space.rents?.[5] ?? 0 },
      ].filter((opt) => (!isUpgrade ? true : opt.tier > currentHouses))
    : [];

  const getOptionCost = (tier: number) =>
    isUpgrade ? (tier - currentHouses) * houseCost : basePrice + tier * houseCost;

  const selectedCost = isStreet ? getOptionCost(selectedTier) : basePrice;
  const canAffordSelected = player.cash >= selectedCost;

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label={isUpgrade ? `Upgrade ${space.name}` : `Acquire ${space.name}`}
    >
      <div
        data-testid="tycoon-build-modal"
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl border-t sm:border border-[#d4af5a]/55 bg-[#17100c]/96 px-5 pt-3 pb-6 sm:p-5 shadow-2xl space-y-4 max-h-[88dvh] overflow-y-auto luxury-scroll"
      >
        <BottomSheetHandle />
        <div className="flex items-center justify-between border-b border-[#d4af5a]/25 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-4 h-9 rounded-sm shrink-0 border border-white/25"
              style={{ backgroundColor: space.colorHex ?? '#c89d47' }}
            />
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-[#e3c67c] font-semibold">
                {canCrownLandmark
                  ? 'Landmark Construction'
                  : isUpgrade
                    ? 'Upgrade Your Property'
                    : 'Instant Construction'}
              </div>
              <h2 className="font-display text-lg font-bold text-[#faf0da] truncate">
                {space.name}
              </h2>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[10px] text-[#bda984]">Cash</div>
            <div className="font-display text-base font-bold text-[#e9c874] font-tabular">
              ${player.cash.toLocaleString()}
            </div>
          </div>
        </div>

        {canCrownLandmark ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-[#e6c169]/60 bg-[#271b10] p-4 space-y-2 text-center">
              <Crown className="w-8 h-8 text-[#f4cf6d] mx-auto" />
              <div className="font-display text-base font-bold text-[#faf0da]">
                Crown a Golden Landmark
              </div>
              <p className="text-xs text-[#d6c5a3] leading-relaxed">
                Boosts rent to{' '}
                <strong className="text-[#f4cf6d] font-tabular">
                  ${Math.round((space.rents?.[5] ?? 0) * 1.5).toLocaleString()}
                </strong>{' '}
                and makes {space.name} permanently immune to Hostile Takeovers!
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onSkip}
                className="py-2.5 px-4 rounded-lg border border-[#d4af5a]/35 bg-[#241a13] hover:bg-[#312319] text-xs font-semibold text-[#e2d2b5]"
              >
                Keep Grand Hotel
              </button>
              <button
                type="button"
                data-testid="build-landmark-btn"
                disabled={player.cash < landmarkCost}
                onClick={() => onConfirm(3, true)}
                className="py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] disabled:opacity-35 text-[#18100a] text-xs font-bold"
              >
                Build Landmark (${landmarkCost})
              </button>
            </div>
          </div>
        ) : isStreet ? (
          <div className="space-y-3">
            <div className="text-xs text-[#cbb893]">
              {isUpgrade
                ? `Current tier: ${getTycoonTierLabel(currentHouses)}. Choose upgrade tier:`
                : 'Select starting tier to purchase & build right now:'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {streetOptions.map((opt) => {
                const cost = getOptionCost(opt.tier);
                const affordable = player.cash >= cost;
                const active = selectedTier === opt.tier;
                return (
                  <button
                    key={opt.tier}
                    type="button"
                    data-testid={`tycoon-tier-${opt.tier}`}
                    disabled={!affordable}
                    onClick={() => setSelectedTier(opt.tier)}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      active
                        ? 'border-[#e6c169] bg-[#2f2113] shadow-[0_0_16px_rgba(212,175,90,0.2)]'
                        : affordable
                          ? 'border-[#d4af5a]/25 bg-[#201711] hover:border-[#d4af5a]/55'
                          : 'border-white/5 bg-[#150f0b] opacity-40 cursor-not-allowed'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#faf0da]">{opt.label}</div>
                    <div className="mt-1 flex items-center justify-between text-[11px] font-tabular">
                      <span className="text-[#e7c46e] font-bold">${cost}</span>
                      <span className="text-emerald-300">Rent ${opt.rent}</span>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={onSkip}
                className="py-2.5 px-4 rounded-lg border border-[#d4af5a]/35 bg-[#241a13] hover:bg-[#312319] text-xs font-semibold text-[#e2d2b5]"
              >
                {isUpgrade ? 'Skip Upgrade' : 'Pass'}
              </button>
              <button
                type="button"
                data-testid="tycoon-build-confirm"
                disabled={!canAffordSelected}
                onClick={() => onConfirm(selectedTier, false)}
                className="py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] disabled:opacity-35 text-[#18100a] text-xs font-bold"
              >
                {isUpgrade ? `Upgrade ($${selectedCost})` : `Build & Claim ($${selectedCost})`}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 flex flex-col items-center">
            <TitleDeedCard space={space} gameMode="tycoon_rush" />
            <div className="w-full grid grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                onClick={onSkip}
                className="py-2.5 px-4 rounded-lg border border-[#d4af5a]/35 bg-[#241a13] hover:bg-[#312319] text-xs font-semibold text-[#e2d2b5]"
              >
                Pass
              </button>
              <button
                type="button"
                data-testid="tycoon-build-confirm"
                disabled={!canAffordSelected}
                onClick={() => onConfirm(0, false)}
                className="py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] disabled:opacity-35 text-[#18100a] text-xs font-bold"
              >
                Buy for ${basePrice}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// 11. Hostile Takeover Modal
export function TakeoverModal({
  state,
  spaceIndex,
  playerId,
  ownerId,
  cost,
  canAlsoBuildLandmark,
  onTakeover,
  onSkip,
}: {
  state: GameState;
  spaceIndex: number;
  playerId: string;
  ownerId: string;
  cost: number;
  canAlsoBuildLandmark: boolean;
  onTakeover: (alsoBuildLandmark: boolean) => void;
  onSkip: () => void;
}) {
  const space = BOARD_SPACES[spaceIndex];
  const buyer = getPlayerById(state, playerId);
  const owner = getPlayerById(state, ownerId);
  const own = state.ownership[spaceIndex];
  if (!space || !buyer || !owner || !own) return null;

  const lmCost = canAlsoBuildLandmark ? getTycoonLandmarkCost(space) : 0;
  const comboCost = cost + lmCost;

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label={`Hostile Takeover for ${space.name}`}
    >
      <div
        data-testid="takeover-modal"
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl border-t sm:border border-[#e6c169]/60 bg-[#17100c]/96 px-5 pt-3 pb-6 sm:p-5 shadow-2xl space-y-4 max-h-[88dvh] overflow-y-auto luxury-scroll"
      >
        <BottomSheetHandle />
        <div className="flex items-center justify-between gap-3 border-b border-[#d4af5a]/25 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Swords className="w-5 h-5 text-[#e7c46e] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#faf0da]">Hostile Takeover</h2>
              <p className="text-xs text-[#cbb893]">
                Buy out {space.name} from {owner.name} and keep all buildings!
              </p>
            </div>
          </div>
          <PlayerPortrait player={owner} size="sm" mood="stressed" />
        </div>

        <div className="rounded-lg border border-[#d4af5a]/25 bg-[#211711] p-3.5 space-y-1.5 text-xs">
          <div className="flex justify-between">
            <span className="text-[#bda984]">Current Tier</span>
            <span className="font-semibold text-[#faf0da]">
              {space.kind === 'street' ? getTycoonTierLabel(own.houses) : space.kind}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#bda984]">Takeover Price (2× to {owner.name})</span>
            <span className="font-tabular font-bold text-[#e7c46e]">${cost.toLocaleString()}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#bda984]">Your Cash</span>
            <span className="font-tabular font-semibold text-[#faf0da]">
              ${buyer.cash.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          {canAlsoBuildLandmark && buyer.cash >= comboCost && (
            <button
              type="button"
              data-testid="takeover-landmark-btn"
              onClick={() => onTakeover(true)}
              className="w-full py-2.5 px-4 rounded-lg bg-[#d9ab48] hover:bg-[#e5ba5c] text-[#18100a] text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Crown className="w-4 h-4" />
              Buyout + Crown Landmark (${comboCost.toLocaleString()})
            </button>
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onSkip}
              className="py-2.5 px-4 rounded-lg border border-[#d4af5a]/35 bg-[#241a13] hover:bg-[#312319] text-xs font-semibold text-[#e2d2b5]"
            >
              Decline
            </button>
            <button
              type="button"
              data-testid="takeover-confirm-btn"
              disabled={buyer.cash < cost}
              onClick={() => onTakeover(false)}
              className="py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] disabled:opacity-35 text-[#18100a] text-xs font-bold"
            >
              Buy Out (${cost.toLocaleString()})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// 12. Angel Card Defense Modal
export function AngelDefenseModal({
  state,
  spaceIndex,
  playerId,
  ownerId,
  rent,
  onResolve,
}: {
  state: GameState;
  spaceIndex: number;
  playerId: string;
  ownerId: string;
  rent: number;
  onResolve: (useAngelCard: boolean) => void;
}) {
  const space = BOARD_SPACES[spaceIndex];
  const player = getPlayerById(state, playerId);
  const owner = getPlayerById(state, ownerId);
  if (!space || !player || !owner) return null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Angel Card Defense"
    >
      <div
        data-testid="angel-defense-modal"
        className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-xl border-t sm:border border-sky-400/55 bg-[#121820]/96 px-5 pt-3 pb-6 sm:p-5 shadow-2xl space-y-4 text-center"
      >
        <BottomSheetHandle />
        <Shield className="w-10 h-10 text-sky-300 mx-auto" />
        <div>
          <h2 className="font-display text-xl font-bold text-[#faf0da]">Angel Card Ready!</h2>
          <p className="mt-1.5 text-xs text-[#d6dde8] leading-relaxed">
            You landed on <strong>{owner.name}&apos;s</strong> {space.name} and owe{' '}
            <strong className="text-rose-300 font-tabular">${rent.toLocaleString()}</strong> rent.
          </p>
          <div className="mt-2 text-[11px] text-sky-300 font-semibold">
            Angel Cards remaining: {player.angelCards}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onResolve(false)}
            className="py-2.5 px-3 rounded-lg border border-white/20 bg-[#1c232d] hover:bg-[#27303d] text-xs font-semibold text-[#dbe4f0]"
          >
            Pay ${rent}
          </button>
          <button
            type="button"
            data-testid="use-angel-card-btn"
            onClick={() => onResolve(true)}
            className="py-2.5 px-3 rounded-lg bg-sky-400 hover:bg-sky-300 text-[#0d141d] text-xs font-bold"
          >
            Use Angel (Pay $0)
          </button>
        </div>
      </div>
    </div>
  );
}

// 13. World Travel Destination Modal
export function WorldTravelModal({
  state,
  playerId,
  onSelectDestination,
}: {
  state: GameState;
  playerId: string;
  onSelectDestination: (spaceIndex: number) => void;
}) {
  const player = getPlayerById(state, playerId);
  const [filter, setFilter] = useState<'all' | 'unowned' | 'mine' | 'rivals'>('all');
  if (!player) return null;

  const candidates = BOARD_SPACES.filter((sp) => {
    if (sp.index === player.position) return false;
    const own = state.ownership[sp.index];
    if (filter === 'unowned') return Boolean(sp.price) && !own;
    if (filter === 'mine') return own?.ownerId === playerId;
    if (filter === 'rivals') return Boolean(own && own.ownerId !== playerId && isTycoonTakeoverEligible(sp, own));
    return true;
  });

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="World Travel"
    >
      <div
        data-testid="world-travel-modal"
        className="w-full sm:max-w-lg rounded-t-2xl sm:rounded-xl border-t sm:border border-[#e6c169]/55 bg-[#17100c]/96 px-5 pt-3 pb-6 sm:p-5 shadow-2xl flex flex-col max-h-[85dvh] space-y-3"
      >
        <BottomSheetHandle />
        <div className="flex items-center gap-2.5 border-b border-[#d4af5a]/25 pb-3 shrink-0">
          <Plane className="w-5 h-5 text-[#e7c46e]" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#faf0da]">World Travel Charter</h2>
            <p className="text-xs text-[#cbb893]">
              Fly directly to any board space · Collect ${TYCOON_GO_SALARY} if passing GO!
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 shrink-0">
          {(
            [
              ['all', 'All Tiles'],
              ['unowned', 'Unowned'],
              ['mine', 'My Upgrades'],
              ['rivals', 'Rival Takeovers'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-2.5 py-1 rounded text-xs font-semibold border transition-colors ${
                filter === key
                  ? 'bg-[#c89d47] text-[#18100a] border-[#e6c169]'
                  : 'bg-[#221811] text-[#d9c8a9] border-[#d4af5a]/25 hover:border-[#d4af5a]/50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto luxury-scroll space-y-1.5 pr-1">
          {candidates.map((sp) => {
            const own = state.ownership[sp.index];
            const owner = own ? getPlayerById(state, own.ownerId) : null;
            const passesGo = sp.index < player.position || sp.index === 0;
            const statusText = own
              ? own.ownerId === playerId
                ? own.isLandmark
                  ? 'Your Landmark'
                  : `Yours · ${getTycoonTierLabel(own.houses)}`
                : own.isLandmark
                  ? `${owner?.name}'s Landmark`
                  : isTycoonTakeoverEligible(sp, own)
                    ? `Takeover $${getTycoonTakeoverCost(sp, own)}`
                    : `${owner?.name}'s · Takeover Immune`
              : sp.price
                ? `Unowned · $${sp.price}`
                : sp.kind === 'go'
                  ? 'Host Festival'
                  : sp.kind.replace(/_/g, ' ');

            return (
              <button
                key={sp.index}
                type="button"
                data-testid={`travel-dest-${sp.index}`}
                onClick={() => onSelectDestination(sp.index)}
                className="w-full rounded-lg border border-[#d4af5a]/22 bg-[#201711] hover:border-[#e6c169] hover:bg-[#2c1f14] px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-6 rounded-sm shrink-0 border border-black/35"
                    style={{ backgroundColor: sp.colorHex ?? '#6b5a45' }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#faf0da] truncate">{sp.name}</div>
                    <div className="text-[10px] text-[#bda984] capitalize">{statusText}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {passesGo && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-900/70 border border-emerald-400/40 text-[10px] font-bold text-emerald-300 font-tabular">
                      +${TYCOON_GO_SALARY} GO
                    </span>
                  )}
                  <span className="text-xs font-bold text-[#e7c46e]">Fly →</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// 14. Festival Host Picker Modal
export function FestivalPickModal({
  state,
  playerId,
  onPickSpace,
  onSkip,
}: {
  state: GameState;
  playerId: string;
  onPickSpace: (spaceIndex: number) => void;
  onSkip: () => void;
}) {
  const player = getPlayerById(state, playerId);
  if (!player) return null;

  const owned = getPlayerOwnedSpaces(state, playerId).sort(
    (a, b) => calculateRent(state, b, 7) - calculateRent(state, a, 7),
  );

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Host Grand Festival"
    >
      <div
        data-testid="festival-pick-modal"
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-xl border-t sm:border border-[#e6c169]/60 bg-[#17100c]/96 px-5 pt-3 pb-6 sm:p-5 shadow-2xl flex flex-col max-h-[84dvh] space-y-3"
      >
        <BottomSheetHandle />
        <div className="flex items-center gap-2.5 border-b border-[#d4af5a]/25 pb-3 shrink-0">
          <Sparkles className="w-5 h-5 text-[#f4cf6d]" />
          <div>
            <h2 className="font-display text-lg font-bold text-[#faf0da]">Host Grand Festival</h2>
            <p className="text-xs text-[#cbb893]">
              Double a property&apos;s rent (2×) — or stack up to 4× on the current Festival!
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto luxury-scroll space-y-2 pr-1">
          {owned.map((idx) => {
            const sp = BOARD_SPACES[idx];
            const own = state.ownership[idx];
            const isCurrentFest = state.festivalSpaceIndex === idx;
            const nextMult = isCurrentFest ? Math.min(4, state.festivalMultiplier + 1) : 2;
            const currRent = calculateRent(state, idx, 7);
            const baseRent = isCurrentFest
              ? Math.round(currRent / Math.max(1, state.festivalMultiplier))
              : currRent;

            return (
              <button
                key={idx}
                type="button"
                data-testid={`festival-space-${idx}`}
                onClick={() => onPickSpace(idx)}
                className="w-full rounded-lg border border-[#d4af5a]/30 bg-[#211711] hover:border-[#f4cf6d] hover:bg-[#2d1f14] px-3 py-2.5 text-left flex items-center justify-between gap-2 transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3 h-7 rounded-sm shrink-0"
                    style={{ backgroundColor: sp.colorHex ?? '#c89d47' }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#faf0da] truncate">{sp.name}</div>
                    <div className="text-[10px] text-[#bda984]">
                      {own?.isLandmark ? 'Landmark' : getTycoonTierLabel(own?.houses ?? 0)}
                      {isCurrentFest ? ` · Active ${state.festivalMultiplier}×` : ''}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0 font-tabular">
                  <div className="text-xs font-bold text-[#f4cf6d]">{nextMult}× Rent</div>
                  <div className="text-[10px] text-emerald-300">
                    ${(baseRent * nextMult).toLocaleString()}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onSkip}
          className="w-full py-2 px-4 rounded-lg border border-[#d4af5a]/30 text-xs font-medium text-[#d6c5a3] hover:text-white shrink-0"
        >
          Skip Festival
        </button>
      </div>
    </div>
  );
}

// 15. Double-or-Nothing Coin Flip Mini-Game Modal
export function MiniGameModal({
  state,
  miniGame,
  onFlip,
  onCashOut,
}: {
  state: GameState;
  miniGame: MiniGameState;
  onFlip: (choice: 'heads' | 'tails') => void;
  onCashOut: () => void;
}) {
  const player = getPlayerById(state, miniGame.playerId);
  if (!player) return null;

  const nextPrize = miniGame.currentPot === 0 ? 200 : miniGame.currentPot * 2;
  const isFinished =
    miniGame.status === 'lost' ||
    miniGame.status === 'cashed_out' ||
    (miniGame.status === 'won_round' && miniGame.currentPot >= 800);

  return (
    <div
      className="fixed inset-0 z-30 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-label="Double or Nothing Coin Flip"
    >
      <div
        data-testid="minigame-modal"
        className="w-full sm:max-w-sm rounded-t-2xl sm:rounded-xl border-t sm:border border-[#e6c169]/65 bg-[#17100c]/96 px-5 pt-3 pb-6 sm:p-5 shadow-2xl space-y-4 text-center"
      >
        <BottomSheetHandle />
        <div className="flex flex-col items-center gap-1.5">
          <Coins className="w-9 h-9 text-[#f4cf6d]" />
          <div className="text-[11px] uppercase tracking-[0.18em] text-[#cbb893] font-bold">
            Golden Casino · Round {miniGame.round} / 3
          </div>
          <h2 className="font-display text-2xl font-bold text-[#faf0da]">Double or Nothing</h2>
        </div>

        <div className="rounded-lg border border-[#d4af5a]/30 bg-[#231912] p-4 space-y-1">
          <div className="text-xs text-[#bda984]">Current Bankable Pot</div>
          <div className="font-display text-3xl font-bold text-[#f4cf6d] font-tabular">
            ${miniGame.currentPot.toLocaleString()}
          </div>
          {miniGame.lastFlip && (
            <div
              className={`text-xs font-semibold pt-1 ${
                miniGame.status === 'won_round' ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              Coin landed on {miniGame.lastFlip.toUpperCase()} —{' '}
              {miniGame.status === 'won_round' ? 'YOU WON!' : 'Bust!'}
            </div>
          )}
        </div>

        {!isFinished ? (
          <div className="space-y-2.5">
            <div className="text-xs text-[#dfd1b5]">
              Flip to win <strong className="text-[#f4cf6d] font-tabular">${nextPrize}</strong>:
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="minigame-heads"
                onClick={() => onFlip('heads')}
                className="py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] text-[#18100a] font-bold text-sm"
              >
                Heads
              </button>
              <button
                type="button"
                data-testid="minigame-tails"
                onClick={() => onFlip('tails')}
                className="py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] text-[#18100a] font-bold text-sm"
              >
                Tails
              </button>
            </div>
            {miniGame.currentPot > 0 && (
              <button
                type="button"
                data-testid="minigame-cashout"
                onClick={onCashOut}
                className="w-full py-2 px-4 rounded-lg border border-emerald-400/50 bg-[#15281c] hover:bg-[#1e3a28] text-emerald-200 text-xs font-bold"
              >
                Cash Out ${miniGame.currentPot.toLocaleString()} Safely
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            data-testid="minigame-finish"
            onClick={onCashOut}
            className="w-full py-2.5 px-4 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] text-[#18100a] font-bold text-sm"
          >
            {miniGame.currentPot > 0
              ? `Collect $${miniGame.currentPot.toLocaleString()} Jackpot!`
              : 'Continue'}
          </button>
        )}
      </div>
    </div>
  );
}

