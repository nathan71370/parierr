// Pure game rules, with no state: who goes on stage, the odds, who wins what, the awards.
import type { Award, Bet } from './types.ts';

export type Rng = () => number;

interface Drawable {
  id: string;
  balance: number;
  connected: boolean;
  /** Rounds already spent on stage. */
  actorRounds: number;
}

/**
 * Draws the players who go on stage.
 * Broke players come first (going on stage gives them chips back), then those who have been
 * on stage the least, with enough chance in it that the order cannot be guessed.
 * `avoidIds` (the previous cast, for "play again") are only used when nobody else is left.
 */
export function pickActors(players: Drawable[], count: number, avoidIds: string[] = [], rng: Rng = Math.random): string[] {
  const avoid = new Set(avoidIds);
  const rank = (list: Drawable[]): Drawable[] =>
    list
      .map((p) => ({ p, key: (p.balance <= 0 ? -1000 : 0) + p.actorRounds + rng() * 1.5 }))
      .sort((a, b) => a.key - b.key)
      .map((x) => x.p);
  const connected = players.filter((p) => p.connected);
  const fresh = rank(connected.filter((p) => !avoid.has(p.id)));
  const again = rank(connected.filter((p) => avoid.has(p.id)));
  return [...fresh, ...again].slice(0, count).map((p) => p.id);
}

export interface OddsResult {
  totalPot: number;
  totalByOutcome: Record<string, number>;
  odds: Record<string, number | null>;
}

/** Odds of an outcome = everything bet / what was bet on it. Shown only once bets are closed. */
export function computeOdds(bets: Bet[], outcomeIds: string[]): OddsResult {
  const totalPot = bets.reduce((s, b) => s + b.amount, 0);
  const totalByOutcome: Record<string, number> = {};
  for (const id of outcomeIds) totalByOutcome[id] = 0;
  for (const b of bets) totalByOutcome[b.outcomeId] = (totalByOutcome[b.outcomeId] || 0) + b.amount;
  const odds: Record<string, number | null> = {};
  for (const id of outcomeIds) odds[id] = totalByOutcome[id] > 0 ? totalPot / totalByOutcome[id] : null;
  return { totalPot, totalByOutcome, odds };
}

export interface ResolveResult {
  /** Balance change of each bettor. */
  deltas: Record<string, number>;
  /** Chips that moved from losing bets to winning bets. */
  pot: number;
  /** Nobody had bet on the winner: nobody loses anything. */
  refunded: boolean;
}

/**
 * Settles the bets. Losing stakes form a pot shared between winning bets in proportion to
 * their stake. A winning bet earns at least `houseBonusPct` % of its stake (the house pays the
 * difference), so a bet everyone agreed on still pays. A joker doubles the gain, paid by the house.
 */
export function resolveBets(bets: Bet[], winnerId: string, houseBonusPct = 0): ResolveResult {
  const winning = bets.filter((b) => b.outcomeId === winnerId);
  const losing = bets.filter((b) => b.outcomeId !== winnerId);
  const deltas: Record<string, number> = {};
  for (const b of bets) deltas[b.playerId] = 0;
  if (winning.length === 0) return { deltas, pot: 0, refunded: losing.length > 0 };

  const pot = losing.reduce((s, b) => s + b.amount, 0);
  const winningStake = winning.reduce((s, b) => s + b.amount, 0);
  for (const b of losing) deltas[b.playerId] -= b.amount;
  for (const b of winning) {
    const share = Math.floor((pot * b.amount) / winningStake);
    const floor = Math.ceil((b.amount * Math.max(0, houseBonusPct)) / 100);
    const gain = Math.max(share, floor);
    deltas[b.playerId] += b.joker ? gain * 2 : gain;
  }
  return { deltas, pot, refunded: false };
}

export interface BetValidation {
  ok: boolean;
  amount?: number;
  forcedAllIn?: boolean;
  reason?: 'broke' | 'invalid' | 'min' | 'max';
  limit?: number;
}

/** Checks a stake against the limits. Below the minimum, a player can only go all-in. */
export function validateBet(balance: number, requested: number, minBet: number, maxBet: number): BetValidation {
  if (balance <= 0) return { ok: false, reason: 'broke' };
  if (balance < minBet) return { ok: true, amount: balance, forcedAllIn: true };
  const amount = Math.floor(requested);
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: 'invalid' };
  if (amount < minBet) return { ok: false, reason: 'min', limit: minBet };
  const cap = Math.min(maxBet, balance);
  if (amount > cap) return { ok: false, reason: 'max', limit: cap };
  return { ok: true, amount };
}

export interface PlayerStats {
  bets: number;
  wins: number;
  staked: number;
  biggestWin: number;
  actorRounds: number;
  actorWins: number;
  broke: number;
  bestStreak: number;
}

export const emptyStats = (): PlayerStats => ({
  bets: 0, wins: 0, staked: 0, biggestWin: 0, actorRounds: 0, actorWins: 0, broke: 0, bestStreak: 0,
});

/** The end-of-game awards. One per title, only when somebody really earned it. */
export function computeAwards(players: { name: string; stats: PlayerStats }[]): Award[] {
  const awards: Award[] = [];
  const best = (score: (s: PlayerStats) => number, min: number): { name: string; value: number } | null => {
    let top: { name: string; value: number } | null = null;
    for (const p of players) {
      const value = score(p.stats);
      if (value >= min && (!top || value > top.value)) top = { name: p.name, value };
    }
    return top;
  };
  const add = (id: Award['id'], top: { name: string; value: number } | null): void => {
    if (top) awards.push({ id, player: top.name, value: top.value });
  };
  add('oracle', best((s) => (s.bets >= 3 ? Math.round((100 * s.wins) / s.bets) : 0), 1));
  add('highRoller', best((s) => s.staked, 1));
  add('star', best((s) => s.actorWins, 1));
  add('jackpot', best((s) => s.biggestWin, 1));
  add('onFire', best((s) => s.bestStreak, 3));
  add('broke', best((s) => s.broke, 1));
  return awards;
}
