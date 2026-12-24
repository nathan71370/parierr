// The story of a finished game as plain data: every round in the order it was played (the
// challenge, who was on stage, who won, the biggest gain), with the bets of the night where
// they were settled. Shown under the podium.
import type { HistoryEntry, LongBetOption, LongBetView, OutcomeRef } from './types.ts';

export interface FeedTop {
  player: string;
  gain: number;
}

export interface FeedRound {
  type: 'round';
  number: number;
  kind: HistoryEntry['kind'];
  label: string;
  labelEn?: string;
  emoji: string;
  actors: string[];
  winner: OutcomeRef;
  /** Chips the house paid to each winner on stage. */
  reward: number;
  refunded: boolean;
  bets: number;
  /** The best gain on a bet, or null when no bet won anything. */
  top: FeedTop | null;
}

export interface FeedLongBet {
  type: 'long';
  id: string;
  question: string;
  answer: LongBetOption | null;
  refunded: boolean;
  bets: number;
  top: FeedTop | null;
}

export type FeedEntry = FeedRound | FeedLongBet;

function best(list: { player: string; delta: number }[]): FeedTop | null {
  let top: FeedTop | null = null;
  for (const x of list) {
    if (x.delta > 0 && (!top || x.delta > top.gain)) top = { player: x.player, gain: x.delta };
  }
  return top;
}

/** `history` comes newest first, as the game keeps it; the feed reads from the first round on. */
export function gameFeed(history: HistoryEntry[], longBets: LongBetView[] = []): FeedEntry[] {
  const settled = longBets.filter((b) => b.status === 'resolved');
  const long = (b: LongBetView): FeedLongBet => ({
    type: 'long',
    id: b.id,
    question: b.question,
    answer: b.options.find((o) => o.id === b.winnerId) ?? null,
    refunded: b.refunded,
    bets: b.results?.length ?? 0,
    top: best(b.results ?? []),
  });

  const rounds = [...history].sort((a, b) => a.number - b.number);
  const feed: FeedEntry[] = [];
  // Settled before the first round.
  for (const b of settled) if ((b.settledAfter ?? 0) < (rounds[0]?.number ?? 1)) feed.push(long(b));
  rounds.forEach((h, i) => {
    feed.push({
      type: 'round',
      number: h.number,
      kind: h.kind,
      label: h.label,
      labelEn: h.labelEn,
      emoji: h.emoji,
      actors: h.actors,
      winner: h.winner,
      reward: h.reward,
      refunded: h.refunded,
      bets: h.bets.length,
      top: h.refunded ? null : best(h.bets),
    });
    const next = rounds[i + 1]?.number ?? Infinity;
    for (const b of settled) {
      const after = b.settledAfter ?? 0;
      if (after >= h.number && after < next) feed.push(long(b));
    }
  });
  return feed;
}
