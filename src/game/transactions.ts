import type { Player } from './types';

export interface CashDeltaItem {
  playerId: string;
  delta: number;
}

export interface TransferParty {
  id?: string;
  name: string;
  color: string;
  isHuman?: boolean;
}

export interface TransferBannerData {
  id: number;
  from: TransferParty;
  to: TransferParty;
  amount: number;
  reason?: string;
}

export type CashSfxKind = 'gain' | 'loss' | 'purchase' | 'none';

export interface CashTransactionAnalysis {
  deltas: CashDeltaItem[];
  transfer: TransferBannerData | null;
  sfxKind: CashSfxKind;
}

function inferTransferReason(logText?: string): string | undefined {
  if (!logText) return undefined;
  const lower = logText.toLowerCase();
  if (lower.includes('rent')) return 'Rent';
  if (lower.includes('trade')) return 'Trade';
  if (lower.includes('birthday')) return 'Birthday';
  if (lower.includes('opera')) return 'Opera';
  if (lower.includes('chairman')) return 'Chairman';
  if (lower.includes('bought out') || lower.includes('takeover')) return 'Takeover';
  if (lower.includes('debt')) return 'Debt';
  return undefined;
}

function isPurchaseLog(logText?: string): boolean {
  if (!logText) return false;
  const lower = logText.toLowerCase();
  return (
    lower.includes(' bought ') ||
    lower.includes(' won ') ||
    lower.includes('purchased ')
  );
}

/**
 * Pure helper that compares previous cash balances against current players and
 * detects per-player deltas, direct player-to-player transfers (1-to-1, 1-to-many,
 * or many-to-1), and the most appropriate Web Audio SFX category.
 */
export function detectCashTransaction(
  prevCashByPlayer: Record<string, number>,
  players: Player[],
  eventId: number,
  latestLogText?: string,
): CashTransactionAnalysis {
  const deltas: CashDeltaItem[] = [];
  const payers: Array<{ player: Player; amount: number }> = [];
  const receivers: Array<{ player: Player; amount: number }> = [];

  for (const player of players) {
    const prev = prevCashByPlayer[player.id];
    if (typeof prev !== 'number') continue;
    const delta = player.cash - prev;
    if (delta === 0) continue;

    deltas.push({ playerId: player.id, delta });
    if (delta < 0) {
      payers.push({ player, amount: Math.abs(delta) });
    } else {
      receivers.push({ player, amount: delta });
    }
  }

  if (deltas.length === 0) {
    return { deltas, transfer: null, sfxKind: 'none' };
  }

  let transfer: TransferBannerData | null = null;
  const reason = inferTransferReason(latestLogText);

  // 1-to-1 direct player transfer (e.g., Rent, Trade cash, Debt, or Takeover buyout)
  if (
    payers.length === 1 &&
    receivers.length === 1 &&
    (payers[0].amount === receivers[0].amount ||
      (reason === 'Takeover' && payers[0].amount >= receivers[0].amount))
  ) {
    const sender = payers[0].player;
    const receiver = receivers[0].player;
    transfer = {
      id: eventId,
      from: {
        id: sender.id,
        name: sender.name,
        color: sender.color,
        isHuman: !sender.isAI,
      },
      to: {
        id: receiver.id,
        name: receiver.name,
        color: receiver.color,
        isHuman: !receiver.isAI,
      },
      amount: receivers[0].amount,
      reason,
    };
  } else if (payers.length === 1 && receivers.length > 1) {
    // 1-to-many player transfer (e.g., Chairman of the Board pays each player $50)
    const totalReceived = receivers.reduce((sum, r) => sum + r.amount, 0);
    if (totalReceived === payers[0].amount) {
      const sender = payers[0].player;
      transfer = {
        id: eventId,
        from: {
          id: sender.id,
          name: sender.name,
          color: sender.color,
          isHuman: !sender.isAI,
        },
        to: {
          name: `${receivers.length} Players`,
          color: '#34d399',
        },
        amount: payers[0].amount,
        reason,
      };
    }
  } else if (payers.length > 1 && receivers.length === 1) {
    // Many-to-1 player transfer (e.g., Birthday / Grand Opera Night collects from each player)
    const totalPaid = payers.reduce((sum, p) => sum + p.amount, 0);
    if (totalPaid === receivers[0].amount) {
      const receiver = receivers[0].player;
      transfer = {
        id: eventId,
        from: {
          name: `${payers.length} Players`,
          color: '#f87171',
        },
        to: {
          id: receiver.id,
          name: receiver.name,
          color: receiver.color,
          isHuman: !receiver.isAI,
        },
        amount: receivers[0].amount,
        reason,
      };
    }
  }

  // Classify Web Audio SFX kind
  let sfxKind: CashSfxKind = 'none';
  if (isPurchaseLog(latestLogText) && payers.length === 1 && receivers.length === 0) {
    sfxKind = 'purchase';
  } else if (transfer) {
    const humanReceived = receivers.some((r) => !r.player.isAI);
    const humanPaid = payers.some((p) => !p.player.isAI);
    if (humanReceived && !humanPaid) {
      sfxKind = 'gain';
    } else if (humanPaid && !humanReceived) {
      sfxKind = 'loss';
    } else {
      sfxKind = 'gain';
    }
  } else if (receivers.length > 0 && payers.length === 0) {
    sfxKind = 'gain';
  } else if (payers.length > 0 && receivers.length === 0) {
    sfxKind = 'loss';
  } else {
    sfxKind = 'gain';
  }

  return { deltas, transfer, sfxKind };
}
