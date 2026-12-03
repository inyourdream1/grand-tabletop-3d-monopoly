import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Volume2,
  VolumeX,
  BookOpen,
  FastForward,
  Dices,
  Building2,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  SkipForward,
  KeyRound,
  Lock,
  Users,
  ArrowRight,
  Compass,
  Video,
  Mic,
  MicOff,
  X,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { BOARD_SPACES, getSpaceDisplayName } from '../game/boardData';
import type { CameraMode } from '../game/cameraPolicy';
import {
  getCurrentPlayer,
  getPlayerMonopolyProgress,
  getPlayerOwnedSpaces,
  JAIL_FINE,
} from '../game/engine';
import type { TransferBannerData } from '../game/transactions';
import { computePortraitMood } from '../game/portraits';
import type { DiceParityBoost, GameState } from '../game/types';
import { PlayerPortrait } from './PlayerPortrait';
import { TokenIcon } from './TokenIcons';

export interface ActionToastData {
  id: number;
  text: string;
  accentColor?: string;
}

export interface PlayerCashFlash {
  id: number;
  delta: number;
}

function AnimatedCash({ value, className }: { value: number; className?: string }) {
  const [displayed, setDisplayed] = useState(value);
  const displayedRef = useRef(value);

  useEffect(() => {
    const startVal = displayedRef.current;
    if (startVal === value) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      displayedRef.current = value;
      setDisplayed(value);
      return;
    }

    const durationMs = 600;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startVal + (value - startVal) * eased);
      displayedRef.current = next;
      setDisplayed(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        displayedRef.current = value;
        setDisplayed(value);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return <span className={className}>${displayed.toLocaleString()}</span>;
}

interface GameHudProps {
  state: GameState;
  speedMultiplier: 1 | 2;
  cameraMode: CameraMode;
  muted: boolean;
  voiceEnabled: boolean;
  announcerError: string | null;
  rollCharge: number | null;
  actionToast: ActionToastData | null;
  transferBanner: TransferBannerData | null;
  cashFlashes: Record<string, PlayerCashFlash>;
  showYourTurnBanner: boolean;
  onRollChargeStart: () => void;
  onRollChargeRelease: () => void;
  onRollChargeCancel: () => void;
  onQuickRoll: () => void;
  onPayJailFine: () => void;
  onUseJailCard: () => void;
  onEndTurn: () => void;
  onOpenManage: () => void;
  onOpenTrade: () => void;
  onOverviewCamera: () => void;
  onToggleCameraMode: () => void;
  onToggleSpeed: () => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onDismissAnnouncerError: () => void;
  onOpenLeaderboard: () => void;
  onOpenRules: () => void;
  onInspectPlayerSpace: (spaceIndex: number) => void;
  onToggleParityBoost: (parity: DiceParityBoost) => void;
}

export function GameHud({
  state,
  speedMultiplier,
  cameraMode,
  muted,
  voiceEnabled,
  announcerError,
  rollCharge,
  actionToast,
  transferBanner,
  cashFlashes,
  showYourTurnBanner,
  onRollChargeStart,
  onRollChargeRelease,
  onRollChargeCancel,
  onQuickRoll,
  onPayJailFine,
  onUseJailCard,
  onEndTurn,
  onOpenManage,
  onOpenTrade,
  onOverviewCamera,
  onToggleCameraMode,
  onToggleSpeed,
  onToggleMute,
  onToggleVoice,
  onDismissAnnouncerError,
  onOpenLeaderboard,
  onOpenRules,
  onInspectPlayerSpace,
  onToggleParityBoost,
}: GameHudProps) {
  const [logExpanded, setLogExpanded] = useState(true);
  const [playersExpanded, setPlayersExpanded] = useState(false);
  const pointerHandledRollRef = useRef(false);
  const currentPlayer = getCurrentPlayer(state);
  const isHumanTurn = currentPlayer && !currentPlayer.isAI && !currentPlayer.bankrupt;
  const activePlayersCount = state.players.filter((p) => !p.bankrupt).length;
  const humanPlayersCount = state.players.filter((p) => !p.isAI).length;
  const isTycoon = state.gameMode === 'tycoon_rush';

  const primaryHuman = state.players.find((p) => !p.isAI && !p.bankrupt) ?? currentPlayer;
  const monopolyProgress = isTycoon && primaryHuman
    ? getPlayerMonopolyProgress(state, primaryHuman.id)
    : null;
  const festivalSpace =
    isTycoon && state.festivalSpaceIndex !== null
      ? BOARD_SPACES[state.festivalSpaceIndex]
      : null;

  const getPlayerPortraitFlags = (playerId: string) => {
    const ownsLandmark = Object.values(state.ownership).some(
      (o) => o.ownerId === playerId && o.isLandmark,
    );
    const hasFestival =
      isTycoon &&
      state.festivalSpaceIndex !== null &&
      state.ownership[state.festivalSpaceIndex]?.ownerId === playerId;
    const inDebt =
      state.pendingPrompt?.type === 'DEBT' && state.pendingPrompt.debt.debtorId === playerId;
    return { ownsLandmark, hasFestival, inDebt };
  };

  const powerTier =
    rollCharge === null
      ? null
      : isTycoon
        ? rollCharge < 0.36
          ? { label: 'Low Target · 2–6', color: '#d8b25c' }
          : rollCharge < 0.74
            ? { label: 'Mid Target · 6–9', color: '#e99d3b' }
            : { label: 'High Target · 9–12', color: '#e65a3c' }
        : rollCharge < 0.36
          ? { label: 'Low · Light Toss', color: '#d8b25c' }
          : rollCharge < 0.74
            ? { label: 'Medium Throw', color: '#e99d3b' }
            : { label: 'Power Throw!', color: '#e65a3c' };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4">
      {/* TOP BAR: Collapsible Mobile Roster / Desktop Player Strip (left) + Utility Controls (right) */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Mobile Portrait & Landscape Collapsible Player Bar */}
        <div className="pointer-events-auto relative [@media(min-width:768px)_and_(min-height:520px)]:hidden min-w-0">
          {(() => {
            const curFlash = cashFlashes[currentPlayer.id];
            const curFlags = getPlayerPortraitFlags(currentPlayer.id);
            const mobileBtnTone =
              curFlash && curFlash.delta > 0
                ? 'border-emerald-400 bg-[#12261b]/96 shadow-[0_0_22px_rgba(52,211,153,0.45)]'
                : curFlash && curFlash.delta < 0
                  ? 'border-rose-400 bg-[#2a1214]/96 shadow-[0_0_22px_rgba(248,113,113,0.45)]'
                  : 'border-[#e6c169]/65 bg-[#1b130d]/95';

            return (
              <button
                type="button"
                data-testid="mobile-players-toggle"
                aria-expanded={playersExpanded}
                aria-label="Toggle Players Roster"
                onClick={() => setPlayersExpanded((v) => !v)}
                className={`flex items-center gap-1.5 rounded-lg border px-1.5 sm:px-2 py-1 min-h-[40px] shadow-xl max-w-[45vw] transition-all duration-300 ${mobileBtnTone}`}
              >
                <PlayerPortrait
                  player={currentPlayer}
                  size="xs"
                  isCurrent={!currentPlayer.bankrupt}
                  cashDelta={curFlash?.delta}
                  isWinner={state.winnerId === currentPlayer.id}
                  inDebt={curFlags.inDebt}
                  ownsLandmark={curFlags.ownsLandmark}
                  hasFestival={curFlags.hasFestival}
                />
                <div className="min-w-0 text-left leading-tight">
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-[#faf0da]">
                    <span className="truncate">{currentPlayer.name}</span>
                    {!currentPlayer.isAI && (
                      <span
                        data-testid="you-badge"
                        className="px-1.5 py-0.25 rounded-full bg-[#e5bd67] text-[#18100a] text-[8px] font-extrabold uppercase tracking-wider shrink-0"
                      >
                        YOU
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <AnimatedCash
                      value={currentPlayer.cash}
                      className="font-display text-xs font-bold text-[#e9c874] font-tabular"
                    />
                    {curFlash && (
                      <span
                        key={curFlash.id}
                        className={`animate-delta-pop px-1.5 py-0.25 rounded-full border text-[10px] font-bold font-tabular leading-tight ${
                          curFlash.delta > 0
                            ? 'border-emerald-400/80 bg-emerald-500/25 text-emerald-300'
                            : 'border-rose-400/80 bg-rose-500/25 text-rose-300'
                        }`}
                      >
                        {curFlash.delta > 0 ? '+' : '-'}${Math.abs(curFlash.delta).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
                <span className="ml-0.5 flex items-center gap-0.5 text-[10px] text-[#cbb893] shrink-0">
                  <Users className="w-3 h-3 text-[#dfb862]" />
                  {activePlayersCount}
                </span>
                {playersExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5 text-[#dfb862] shrink-0" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5 text-[#dfb862] shrink-0" />
                )}
              </button>
            );
          })()}

          {playersExpanded && (
            <div className="mt-1.5 w-[min(88vw,310px)] max-h-[52dvh] overflow-y-auto luxury-scroll rounded-xl border border-[#d4af5a]/45 bg-[#150f0b]/96 p-2 shadow-2xl space-y-1.5">
              {isTycoon && monopolyProgress && (
                <div className="rounded-lg border border-[#d4af5a]/30 bg-[#20160f] px-2.5 py-1.5 text-[10px] text-[#e7d6b3] flex items-center justify-between gap-2 font-tabular">
                  <span>Sets {monopolyProgress.completedColorGroups}/3</span>
                  <span>Side {monopolyProgress.bestLineOwned}/{monopolyProgress.bestLineTotal}</span>
                  <span>Rails {monopolyProgress.railroadsOwned}/4</span>
                </div>
              )}
              {state.players.map((player, idx) => {
                const isCurrent = idx === state.currentPlayerIndex && !player.bankrupt;
                const ownedSpaces = getPlayerOwnedSpaces(state, player.id);
                const flash = cashFlashes[player.id];
                const flags = getPlayerPortraitFlags(player.id);

                return (
                  <button
                    key={player.id}
                    type="button"
                    onClick={() => {
                      onInspectPlayerSpace(player.position);
                      setPlayersExpanded(false);
                    }}
                    className={`w-full rounded-lg border px-2.5 py-2 text-left transition-all duration-300 ${
                      player.bankrupt
                        ? 'border-white/10 bg-[#140e0a]/75 opacity-45'
                        : flash && flash.delta > 0
                          ? 'border-emerald-400 bg-[#12261b]/95 shadow-[0_0_20px_rgba(52,211,153,0.4)]'
                          : flash && flash.delta < 0
                            ? 'border-rose-400 bg-[#2a1214]/95 shadow-[0_0_20px_rgba(248,113,113,0.4)]'
                            : isCurrent
                              ? 'border-[#e6c169] bg-[#241810]'
                              : 'border-[#d4af5a]/25 bg-[#1b130e]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerPortrait
                          player={player}
                          size="sm"
                          isCurrent={isCurrent}
                          cashDelta={flash?.delta}
                          isWinner={state.winnerId === player.id}
                          inDebt={flags.inDebt}
                          ownsLandmark={flags.ownsLandmark}
                          hasFestival={flags.hasFestival}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="text-xs font-semibold text-[#faf0da] truncate">
                              {player.name}
                            </span>
                            {!player.isAI && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#e5bd67] text-[#18100a] text-[9px] font-extrabold uppercase tracking-wider shrink-0">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 text-[10px] text-[#bda984]">
                            <TokenIcon token={player.token} color={player.color} className="w-3 h-3 shrink-0" />
                            <span className="truncate">
                              {player.isAI ? 'Smart AI' : 'Human'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {flash && (
                          <span
                            key={flash.id}
                            className={`animate-delta-pop px-1.5 py-0.5 rounded-full border text-[10px] font-bold font-tabular leading-none ${
                              flash.delta > 0
                                ? 'border-emerald-400/80 bg-emerald-500/25 text-emerald-300'
                                : 'border-rose-400/80 bg-rose-500/25 text-rose-300'
                            }`}
                          >
                            {flash.delta > 0 ? '+' : '-'}${Math.abs(flash.delta).toLocaleString()}
                          </span>
                        )}
                        <AnimatedCash
                          value={player.cash}
                          className="font-display text-sm font-bold text-[#e9c874] font-tabular shrink-0"
                        />
                      </div>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-[#bda984]">
                      <span className="font-tabular">
                        {ownedSpaces.length} {ownedSpaces.length === 1 ? 'deed' : 'deeds'}
                        {player.getOutOfJailCards > 0 ? ` · ${player.getOutOfJailCards} Card` : ''}
                      </span>
                      {player.inJail && !player.bankrupt && (
                        <span className="text-amber-300 font-semibold flex items-center gap-0.5">
                          <Lock className="w-2.5 h-2.5" /> Jail
                        </span>
                      )}
                      {player.bankrupt && <span className="text-red-300">Out</span>}
                    </div>
                    {ownedSpaces.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {ownedSpaces.slice(0, 14).map((sIdx) => (
                          <span
                            key={sIdx}
                            className="w-2.5 h-1.5 rounded-[1px] border border-black/40"
                            style={{
                              backgroundColor: BOARD_SPACES[sIdx]?.colorHex ?? '#888',
                              opacity: state.ownership[sIdx]?.mortgaged ? 0.35 : 1,
                            }}
                          />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop Player Cards Strip (desktop width & height) */}
        <div className="pointer-events-auto hidden [@media(min-width:768px)_and_(min-height:520px)]:flex flex-wrap items-center gap-2 max-w-[74vw]">
          {state.players.map((player, idx) => {
            const isCurrent = idx === state.currentPlayerIndex && !player.bankrupt;
            const ownedSpaces = getPlayerOwnedSpaces(state, player.id);
            const flash = cashFlashes[player.id];
            const flags = getPlayerPortraitFlags(player.id);
            const moodInfo = computePortraitMood({
              player,
              isCurrent,
              cashDelta: flash?.delta,
              isWinner: state.winnerId === player.id,
              inDebt: flags.inDebt,
              ownsLandmark: flags.ownsLandmark,
            });
            const flashClass =
              flash && flash.delta > 0
                ? 'border-emerald-400 bg-[#12261b]/95 shadow-[0_0_26px_rgba(52,211,153,0.48)] ring-1 ring-emerald-400/55'
                : flash && flash.delta < 0
                  ? 'border-rose-400 bg-[#2a1214]/95 shadow-[0_0_26px_rgba(248,113,113,0.48)] ring-1 ring-rose-400/55'
                  : isCurrent
                    ? 'border-[#e6c169] bg-[#221710]/94 shadow-[0_0_24px_rgba(212,175,90,0.22)]'
                    : 'border-[#d4af5a]/25 bg-[#150f0b]/88 hover:border-[#d4af5a]/50';

            return (
              <button
                key={player.id}
                type="button"
                data-testid={`player-card-${player.id}`}
                data-flash={flash ? (flash.delta > 0 ? 'gain' : 'loss') : 'none'}
                onClick={() => onInspectPlayerSpace(player.position)}
                className={`rounded-lg border px-2.5 py-2 text-left transition-all duration-300 min-w-[184px] ${
                  player.bankrupt ? 'border-white/10 bg-[#140e0a]/75 opacity-45' : flashClass
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <PlayerPortrait
                    player={player}
                    size="md"
                    isCurrent={isCurrent}
                    cashDelta={flash?.delta}
                    isWinner={state.winnerId === player.id}
                    inDebt={flags.inDebt}
                    ownsLandmark={flags.ownsLandmark}
                    hasFestival={flags.hasFestival}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1 min-w-0">
                        <TokenIcon token={player.token} color={player.color} className="w-3.5 h-3.5 shrink-0" />
                        <span className="text-xs font-semibold text-[#faf0da] truncate">
                          {player.name}
                        </span>
                        {!player.isAI && (
                          <span
                            data-testid="you-badge"
                            className="px-1.5 py-0.5 rounded-full bg-[#e5bd67] text-[#18100a] text-[9px] font-extrabold uppercase tracking-wider shrink-0 leading-none"
                          >
                            YOU
                          </span>
                        )}
                      </div>
                      {moodInfo.label && (
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wider shrink-0 ${
                            moodInfo.mood === 'celebrating'
                              ? 'text-emerald-300'
                              : moodInfo.mood === 'stressed'
                                ? 'text-rose-300'
                                : moodInfo.mood === 'jailed'
                                  ? 'text-amber-300'
                                  : moodInfo.mood === 'bankrupt'
                                    ? 'text-red-300'
                                    : 'text-[#e9c874]'
                          }`}
                        >
                          {moodInfo.label}
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <AnimatedCash
                          value={player.cash}
                          className={`font-display text-sm font-bold font-tabular leading-none transition-colors duration-300 ${
                            flash && flash.delta > 0
                              ? 'text-emerald-300'
                              : flash && flash.delta < 0
                                ? 'text-rose-300'
                                : 'text-[#e9c874]'
                          }`}
                        />
                        {flash && (
                          <span
                            key={flash.id}
                            data-testid={`cash-delta-${player.id}`}
                            className={`animate-delta-pop px-1 py-0.5 rounded-full border text-[9px] font-extrabold font-tabular leading-none ${
                              flash.delta > 0
                                ? 'border-emerald-400/85 bg-emerald-500/25 text-emerald-300'
                                : 'border-rose-400/85 bg-rose-500/25 text-rose-300'
                            }`}
                          >
                            {flash.delta > 0 ? '+' : '-'}${Math.abs(flash.delta).toLocaleString()}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-[#bda984] font-tabular flex items-center gap-1 shrink-0">
                        <span>{ownedSpaces.length}d</span>
                        {isTycoon && player.angelCards > 0 && (
                          <span
                            title="Angel Cards (waive any 1 rent)"
                            className="inline-flex items-center gap-0.5 text-sky-300 font-semibold"
                          >
                            <Shield className="w-2.5 h-2.5" />
                            {player.angelCards}
                          </span>
                        )}
                      </span>
                    </div>

                    {ownedSpaces.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-0.5 max-w-[128px]">
                        {ownedSpaces.slice(0, 10).map((sIdx) => (
                          <span
                            key={sIdx}
                            className="w-2 h-1.5 rounded-[1px] border border-black/40"
                            style={{
                              backgroundColor: BOARD_SPACES[sIdx]?.colorHex ?? '#888',
                              opacity: state.ownership[sIdx]?.mortgaged ? 0.35 : 1,
                            }}
                          />
                        ))}
                        {ownedSpaces.length > 10 && (
                          <span className="text-[8px] text-[#bda984] leading-none">
                            +{ownedSpaces.length - 10}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Top-Right Utility Controls */}
        <div className="pointer-events-auto flex items-center gap-0.5 sm:gap-1.5 rounded-lg border border-[#d4af5a]/30 bg-[#150f0b]/92 p-0.5 sm:p-1 shadow-xl shrink-0">
          <button
            type="button"
            data-testid="camera-mode-toggle"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCameraMode();
            }}
            aria-label={`Camera Mode: ${cameraMode === 'steady' ? 'Steady' : 'Follow'}`}
            title={
              cameraMode === 'steady'
                ? 'Camera: Steady — stays still on AI turns (click for Follow)'
                : 'Camera: Follow — tracks active rolls & hops (click for Steady)'
            }
            className={`flex items-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              cameraMode === 'follow'
                ? 'bg-[#c89d47]/22 text-[#f3d17e] border border-[#e6c169]/55'
                : 'text-[#e8d9be] hover:bg-[#2a1e15] hover:text-white border border-transparent'
            }`}
          >
            {cameraMode === 'steady' ? (
              <Compass className="w-3.5 h-3.5 text-[#dfb862]" />
            ) : (
              <Video className="w-3.5 h-3.5 text-[#f3d17e]" />
            )}
            <span className="hidden md:inline">Camera:</span>
            <span className="hidden sm:inline">{cameraMode === 'steady' ? 'Steady' : 'Follow'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOverviewCamera();
            }}
            aria-label="Overview Camera"
            title="Reset Overview Camera (O)"
            className="flex items-center gap-1.5 px-1.5 sm:px-2.5 py-1.5 rounded text-xs font-medium text-[#e8d9be] hover:bg-[#2a1e15] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="w-3.5 h-3.5 text-[#dfb862]" />
            <span className="hidden sm:inline">Overview</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleSpeed();
            }}
            aria-label={`Game Speed ${speedMultiplier}x`}
            title="Toggle Game Speed (1x / 2x)"
            className={`flex items-center gap-1 px-1.5 sm:px-2.5 py-1.5 rounded text-xs font-semibold font-tabular transition-colors whitespace-nowrap shrink-0 ${
              speedMultiplier === 2
                ? 'bg-[#c89d47] text-[#18100a]'
                : 'text-[#e8d9be] hover:bg-[#2a1e15]'
            }`}
          >
            <FastForward className="w-3.5 h-3.5" />
            {speedMultiplier}x
          </button>

          <button
            type="button"
            data-testid="voice-announcer-toggle"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleVoice();
            }}
            aria-label={voiceEnabled ? 'Disable Announcer Voice' : 'Enable Announcer Voice'}
            title={
              voiceEnabled
                ? "Announcer Voice: On (Let's Get Rich style)"
                : 'Announcer Voice: Off'
            }
            className={`flex items-center gap-1 px-1.5 sm:px-2 py-1.5 rounded text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              voiceEnabled && !muted
                ? 'bg-[#c89d47]/22 text-[#f3d17e] border border-[#e6c169]/55'
                : 'text-[#b5a485] hover:bg-[#2a1e15] hover:text-white border border-transparent'
            }`}
          >
            {voiceEnabled ? (
              <Mic className="w-3.5 h-3.5 text-[#f3d17e]" />
            ) : (
              <MicOff className="w-3.5 h-3.5 text-[#9a886b]" />
            )}
            <span className="hidden sm:inline">Voice</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute Sound' : 'Mute Sound'}
            title={muted ? 'Unmute Sound (M)' : 'Mute Sound (M)'}
            className="p-1.5 rounded text-[#e8d9be] hover:bg-[#2a1e15] hover:text-white transition-colors shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4 text-red-300" /> : <Volume2 className="w-4 h-4 text-[#dfb862]" />}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenLeaderboard();
            }}
            aria-label="Leaderboard"
            title="Player Net Worth Leaderboard (L)"
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded text-xs font-medium text-[#e8d9be] hover:bg-[#2a1e15] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Trophy className="w-3.5 h-3.5 text-[#dfb862]" />
            <span className="hidden md:inline">Leaderboard</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenRules();
            }}
            aria-label="Rules Reference"
            title="Game Rules"
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded text-xs font-medium text-[#e8d9be] hover:bg-[#2a1e15] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#dfb862]" />
            <span className="hidden md:inline">Rules</span>
          </button>
        </div>
      </div>

      {/* SURFACEABLE TTS API ERROR NOTICE (only shown when Gemini TTS returns an error) */}
      {announcerError && (
        <div className="pointer-events-none flex justify-end mt-1.5">
          <div
            data-testid="announcer-error-banner"
            role="status"
            className="pointer-events-auto flex items-center gap-2 rounded-lg border border-amber-400/50 bg-[#1a110b]/95 px-3 py-1.5 text-xs text-amber-100 shadow-lg max-w-md"
          >
            <span className="truncate">{announcerError}</span>
            <button
              type="button"
              onClick={onDismissAnnouncerError}
              aria-label="Dismiss announcer warning"
              className="p-0.5 rounded hover:bg-amber-500/20 text-amber-200 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* FLOATING TOP-CENTER TRANSFER BANNER, ACTION TOAST & YOUR TURN BANNER */}
      <div className="pointer-events-none flex flex-col items-center gap-2 px-3 mb-auto mt-1">
        {transferBanner ? (
          <div
            key={transferBanner.id}
            data-testid="transfer-banner"
            aria-live="polite"
            className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5 rounded-2xl border border-[#e6c169]/70 bg-[#17100b]/96 px-3.5 sm:px-4 py-2 shadow-[0_16px_42px_rgba(0,0,0,0.82)] max-w-[94vw]"
          >
            {/* Sender pill */}
            <div className="flex items-center gap-1.5 rounded-full border border-rose-400/45 bg-rose-500/15 px-2.5 py-0.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/35"
                style={{ backgroundColor: transferBanner.from.color }}
              />
              <span className="text-xs sm:text-sm font-semibold text-[#faf0da] whitespace-nowrap">
                {transferBanner.from.name}
                {transferBanner.from.isHuman ? ' (YOU)' : ''}
              </span>
            </div>

            {/* Amount + directional arrow */}
            <div className="flex items-center gap-1.5 px-1 text-[#f3d485] font-display font-bold text-xs sm:text-sm font-tabular whitespace-nowrap">
              <span className="text-[#c5aa77]">—</span>
              <span className="px-2 py-0.5 rounded-full bg-[#2b1e12] border border-[#e5bd67]/60 text-[#f9e3a8]">
                ${transferBanner.amount.toLocaleString()}
              </span>
              <ArrowRight className="w-4 h-4 text-emerald-300 shrink-0" />
            </div>

            {/* Receiver pill */}
            <div className="flex items-center gap-1.5 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-0.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/35"
                style={{ backgroundColor: transferBanner.to.color }}
              />
              <span className="text-xs sm:text-sm font-semibold text-[#faf0da] whitespace-nowrap">
                {transferBanner.to.name}
                {transferBanner.to.isHuman ? ' (YOU)' : ''}
              </span>
            </div>

            {transferBanner.reason && (
              <span className="text-[10px] uppercase tracking-wider font-bold text-[#cdb68c] pl-0.5">
                {transferBanner.reason}
              </span>
            )}
          </div>
        ) : (
          actionToast && (
            <div
              key={actionToast.id}
              data-testid="action-toast"
              aria-live="polite"
              className="flex items-center gap-2 rounded-full border border-[#d4af5a]/55 bg-[#16100c]/95 px-4 py-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.72)] max-w-[90vw]"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30"
                style={{ backgroundColor: actionToast.accentColor ?? '#e5bd67' }}
              />
              <span className="text-xs sm:text-sm font-medium text-[#faf0da] truncate">
                {actionToast.text}
              </span>
            </div>
          )
        )}

        {showYourTurnBanner && isHumanTurn && state.phase === 'ROLL' && rollCharge === null && (() => {
          const bannerFlags = getPlayerPortraitFlags(currentPlayer.id);
          return (
            <div
              data-testid="your-turn-banner"
              className="flex items-center gap-2.5 rounded-xl border border-[#f0cc75]/75 bg-[#1b120b]/94 px-3.5 sm:px-5 py-1.5 sm:py-2 shadow-[0_16px_42px_rgba(0,0,0,0.78)]"
            >
              <PlayerPortrait
                player={currentPlayer}
                size="xs"
                isCurrent
                ownsLandmark={bannerFlags.ownsLandmark}
                hasFestival={bannerFlags.hasFestival}
              />
              <TokenIcon
                token={currentPlayer.token}
                color={currentPlayer.color}
                className="w-4 h-4 sm:w-5 sm:h-5 shrink-0"
              />
              <span className="font-display text-xs sm:text-base font-bold tracking-wide text-[#f9e8bc] whitespace-nowrap">
                {humanPlayersCount > 1
                  ? `YOUR TURN (${currentPlayer.name}) — Hold to Roll`
                  : 'YOUR TURN — Hold to Roll'}
              </span>
            </div>
          );
        })()}
      </div>

      {/* BOTTOM ROW: Collapsible Activity Log (left) + Unified Action Dock (center) */}
      <div className="flex items-end justify-between gap-2 sm:gap-3">
        {/* Collapsible Activity Log Ticker (desktop only) */}
        <div className="pointer-events-auto hidden [@media(min-width:768px)_and_(min-height:520px)]:flex flex-col w-72 rounded-lg border border-[#d4af5a]/28 bg-[#150f0b]/90 shadow-xl overflow-hidden">
          <button
            type="button"
            aria-expanded={logExpanded}
            onClick={() => setLogExpanded((v) => !v)}
            className="px-3 py-2 flex items-center justify-between text-xs font-semibold text-[#e6c473] border-b border-[#d4af5a]/15 hover:bg-[#211711]"
          >
            <span>Table Ledger · Turn {state.turnNumber}</span>
            {logExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
          {logExpanded && (
            <div className="max-h-32 overflow-y-auto luxury-scroll px-3 py-2 space-y-1.5 text-[11px] leading-snug text-[#d8c9ac]">
              {state.logs.slice(0, 12).map((entry) => (
                <div key={entry.id} className="border-b border-white/5 pb-1 last:border-none">
                  {entry.text}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Center Unified Turn Action Dock + Hold-to-Roll Power Meter */}
        <div className="pointer-events-auto mx-auto w-auto max-w-full flex flex-col items-center gap-1.5">
          {rollCharge !== null && powerTier && (
            <div
              data-testid="roll-power-meter"
              aria-live="polite"
              className="w-56 sm:w-64 rounded-lg border border-[#e6c169]/60 bg-[#16100c]/96 px-3 py-1.5 shadow-[0_10px_28px_rgba(0,0,0,0.75)]"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
                <span style={{ color: powerTier.color }}>{powerTier.label}</span>
                <span className="font-tabular text-[#e8d9be]">
                  {Math.round(rollCharge * 100)}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#2a1e15] overflow-hidden border border-[#d4af5a]/25">
                <div
                  className="h-full rounded-full transition-[width] duration-75"
                  style={{
                    width: `${Math.round(rollCharge * 100)}%`,
                    background:
                      'linear-gradient(90deg, #c89d47 0%, #e5a33c 55%, #e25838 100%)',
                  }}
                />
              </div>
            </div>
          )}

          <div className="w-auto max-w-full flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 rounded-xl border border-[#d4af5a]/45 bg-[#16100c]/94 px-2.5 py-2 sm:px-4 sm:py-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.65)]">
          {/* Active Turn Readout (hidden on narrow mobile where top-left toggle already shows active player) */}
          <div className="hidden sm:flex items-center gap-2 pr-2.5 border-r border-[#d4af5a]/25">
            {(() => {
              const dockFlags = getPlayerPortraitFlags(currentPlayer.id);
              return (
                <PlayerPortrait
                  player={currentPlayer}
                  size="sm"
                  isCurrent={!currentPlayer.bankrupt}
                  cashDelta={cashFlashes[currentPlayer.id]?.delta}
                  inDebt={dockFlags.inDebt}
                  ownsLandmark={dockFlags.ownsLandmark}
                  hasFestival={dockFlags.hasFestival}
                />
              );
            })()}
            <div className="leading-tight">
              <div className="text-[11px] sm:text-xs font-semibold text-[#faf0da] whitespace-nowrap">
                {currentPlayer.name}&apos;s Turn
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#cbb893] whitespace-nowrap font-tabular">
                {state.lastDice
                  ? `Roll: ${state.lastDice.d1}+${state.lastDice.d2}=${state.lastDice.total}`
                  : getSpaceDisplayName(currentPlayer.position, state.gameMode, true)}
              </div>
            </div>
          </div>

          {/* Primary Phase Controls */}
          {isHumanTurn ? (
            <>
              {state.phase === 'ROLL' && (
                <>
                  {currentPlayer.inJail && currentPlayer.cash >= JAIL_FINE && (
                    <button
                      type="button"
                      onClick={onPayJailFine}
                      className="px-2.5 sm:px-3 py-2 rounded-lg border border-amber-400/45 bg-[#2a1d11] hover:bg-[#382717] text-amber-200 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Pay ${JAIL_FINE} Bail
                    </button>
                  )}
                  {currentPlayer.inJail && currentPlayer.getOutOfJailCards > 0 && (
                    <button
                      type="button"
                      onClick={onUseJailCard}
                      className="flex items-center gap-1 px-2.5 sm:px-3 py-2 rounded-lg border border-emerald-400/45 bg-[#16281c] hover:bg-[#1e3726] text-emerald-200 text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      Use Jail Card
                    </button>
                  )}
                  {isTycoon && !currentPlayer.inJail && (
                    <div
                      className="flex items-center rounded-lg border border-[#d4af5a]/30 bg-[#120c08] p-0.5 shrink-0"
                      title={`Odd/Even Dice Control (${currentPlayer.oddEvenCharges} charges left)`}
                    >
                      <button
                        type="button"
                        data-testid="odd-boost-btn"
                        disabled={currentPlayer.oddEvenCharges <= 0}
                        aria-pressed={state.armedParityBoost === 'odd'}
                        onClick={() => onToggleParityBoost('odd')}
                        className={`px-2 py-1.5 rounded text-[11px] font-bold transition-colors whitespace-nowrap ${
                          state.armedParityBoost === 'odd'
                            ? 'bg-[#d4a546] text-[#18100a]'
                            : currentPlayer.oddEvenCharges <= 0
                              ? 'text-[#6c5b48] cursor-not-allowed'
                              : 'text-[#d9c7a4] hover:text-white hover:bg-[#241911]'
                        }`}
                      >
                        ODD
                      </button>
                      <button
                        type="button"
                        data-testid="even-boost-btn"
                        disabled={currentPlayer.oddEvenCharges <= 0}
                        aria-pressed={state.armedParityBoost === 'even'}
                        onClick={() => onToggleParityBoost('even')}
                        className={`px-2 py-1.5 rounded text-[11px] font-bold transition-colors whitespace-nowrap ${
                          state.armedParityBoost === 'even'
                            ? 'bg-[#d4a546] text-[#18100a]'
                            : currentPlayer.oddEvenCharges <= 0
                              ? 'text-[#6c5b48] cursor-not-allowed'
                              : 'text-[#d9c7a4] hover:text-white hover:bg-[#241911]'
                        }`}
                      >
                        EVEN
                      </button>
                      <span
                        data-testid="parity-charges"
                        className="px-1.5 text-[10px] font-tabular font-semibold text-[#c5ad80]"
                      >
                        ×{currentPlayer.oddEvenCharges}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid="roll-dice-btn"
                    title="Hold to charge throw · Tap for quick toss (Space)"
                    onPointerDown={(e) => {
                      if (e.pointerType === 'mouse' && e.button !== 0) return;
                      pointerHandledRollRef.current = true;
                      try {
                        e.currentTarget.setPointerCapture(e.pointerId);
                      } catch {
                        // Synthetic pointer events in tests may not support capture
                      }
                      onRollChargeStart();
                    }}
                    onPointerUp={() => {
                      if (pointerHandledRollRef.current) {
                        onRollChargeRelease();
                      }
                    }}
                    onPointerCancel={() => {
                      pointerHandledRollRef.current = false;
                      onRollChargeCancel();
                    }}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={() => {
                      if (pointerHandledRollRef.current) {
                        pointerHandledRollRef.current = false;
                        return;
                      }
                      onQuickRoll();
                    }}
                    className={`relative overflow-hidden touch-none select-none flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-lg font-bold text-xs sm:text-sm shadow transition-all whitespace-nowrap shrink-0 ${
                      rollCharge !== null
                        ? 'bg-[#b58735] text-[#18100a] ring-2 ring-[#f3d17e] scale-[0.98]'
                        : 'bg-[#c89d47] hover:bg-[#d8ae58] active:bg-[#b58b39] text-[#18100a]'
                    }`}
                  >
                    {rollCharge !== null && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 bg-white/30 pointer-events-none"
                        style={{ width: `${Math.round(rollCharge * 100)}%` }}
                      />
                    )}
                    <Dices className="w-4 h-4 relative z-10" />
                    <span className="relative z-10">
                      {rollCharge !== null
                        ? 'Release to Throw'
                        : state.extraRollEarned
                          ? 'Hold · Roll Again'
                          : currentPlayer.inJail
                            ? 'Hold · Roll Doubles'
                            : 'Hold to Roll'}
                    </span>
                  </button>
                </>
              )}

              {state.phase === 'MOVING' && (
                <span className="px-3 py-2 text-xs text-[#e5c471] font-medium whitespace-nowrap">
                  Moving token…
                </span>
              )}

              {state.phase === 'END_TURN' && (
                <button
                  type="button"
                  onClick={onEndTurn}
                  className="flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-lg bg-[#c89d47] hover:bg-[#d8ae58] text-[#18100a] font-bold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  <SkipForward className="w-4 h-4" />
                  End Turn
                </button>
              )}

              {/* Portfolio & Trade buttons always accessible during ROLL or END_TURN */}
              {(state.phase === 'ROLL' || state.phase === 'END_TURN') && (
                <>
                  <button
                    type="button"
                    onClick={onOpenManage}
                    className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-[#d4af5a]/35 bg-[#231912] hover:bg-[#312319] text-[#f4ead5] text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    <Building2 className="w-3.5 h-3.5 text-[#dfb862]" />
                    Properties
                  </button>
                  <button
                    type="button"
                    onClick={onOpenTrade}
                    className="flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg border border-[#d4af5a]/35 bg-[#231912] hover:bg-[#312319] text-[#f4ead5] text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-[#dfb862]" />
                    Trade
                  </button>
                </>
              )}
            </>
          ) : (
            <div className="px-2 sm:px-3 py-1.5 text-xs text-[#e3c67c] font-medium whitespace-nowrap">
              {state.phase === 'GAME_OVER'
                ? 'Match Concluded'
                : `${currentPlayer.name} (Smart AI) is taking their turn…`}
            </div>
          )}
          </div>
        </div>

        {/* Right column: Tycoon Rush Win Goals & Active Festival (desktop) or balance spacer */}
        {isTycoon && monopolyProgress ? (
          <div
            data-testid="tycoon-goals-card"
            className="pointer-events-auto hidden [@media(min-width:768px)_and_(min-height:520px)]:flex flex-col w-56 rounded-lg border border-[#d4af5a]/32 bg-[#150f0b]/92 px-3 py-2 shadow-xl shrink-0"
          >
            <div className="flex items-center justify-between text-[11px] font-bold text-[#e6c473] pb-1 border-b border-[#d4af5a]/15">
              <span className="flex items-center gap-1">
                <Trophy className="w-3.5 h-3.5" />
                Tycoon Win Goals
              </span>
              <span className="text-[9px] uppercase tracking-wider text-[#b9a37b]">Instant</span>
            </div>
            <div className="mt-1.5 space-y-1 text-[11px] font-tabular text-[#e2d3b5]">
              <div className="flex items-center justify-between">
                <span>3 Color Sets</span>
                <span className="font-bold text-[#f3d485]">
                  {monopolyProgress.completedColorGroups} / 3
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>1 Full Side ({monopolyProgress.bestLineLabel})</span>
                <span className="font-bold text-[#f3d485]">
                  {monopolyProgress.bestLineOwned} / {monopolyProgress.bestLineTotal}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>4 Railroads</span>
                <span className="font-bold text-[#f3d485]">
                  {monopolyProgress.railroadsOwned} / 4
                </span>
              </div>
            </div>
            {festivalSpace && (
              <div className="mt-1.5 pt-1.5 border-t border-[#d4af5a]/15 flex items-center justify-between text-[10px] text-amber-300 font-semibold">
                <span className="flex items-center gap-1 truncate">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  {festivalSpace.shortName}
                </span>
                <span className="font-tabular shrink-0">{state.festivalMultiplier}× Rent</span>
              </div>
            )}
          </div>
        ) : (
          <div className="hidden [@media(min-width:768px)_and_(min-height:520px)]:block w-24 shrink-0" />
        )}
      </div>
    </div>
  );
}
