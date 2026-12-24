// The state machine of a game, kept in memory. The server runs it for online games and the
// browser runs the very same code for the one-device mode, so the two can never drift apart.
// Every function returns `{ error }` with a message code instead of throwing.
import { DEFAULT_CHALLENGES, DEFAULT_SETTINGS, FORFEITS } from './challenges.ts';
import { computeAwards, computeOdds, emptyStats, pickActors, resolveBets, validateBet, type PlayerStats } from './logic.ts';
import {
  CATEGORIES,
  type Bet,
  type Category,
  type Challenge,
  type ChallengeKind,
  type GameState,
  type HistoryEntry,
  type LongBetOption,
  type LongBetResult,
  type LongBetView,
  type Msg,
  type OpenLongBetOpts,
  type Outcome,
  type OutcomeRef,
  type PlayerStateName,
  type PlayerView,
  type RoundMode,
  type RoundStatus,
  type RoundView,
  type Settings,
  type StartRoundOpts,
  type YouView,
} from './types.ts';

export const MAX_PLAYERS = 40;
const MAX_CHALLENGES = 300;
/** Bets of the night open at the same time, and settled ones kept to show their result. */
const MAX_OPEN_LONG_BETS = 8;
const MAX_SETTLED_LONG_BETS = 30;

interface Player {
  id: string;
  name: string;
  socketId: string;
  balance: number;
  connected: boolean;
  streak: number;
  jokers: number;
  forfeit: number | null;
  stats: PlayerStats;
}

interface RoundMeta {
  challengeId: string | null;
  kind: ChallengeKind;
  label: string;
  labelEn?: string;
  emoji: string;
  count: number;
}

interface Round extends RoundMeta {
  id: string;
  number: number;
  mode: RoundMode;
  actorIds: string[];
  outcomes: Outcome[];
  status: RoundStatus;
  bets: Bet[];
  skipped: string[];
  bettingEndsAt: number | null;
  odds: Record<string, number | null> | null;
  totalByOutcome: Record<string, number> | null;
  totalPot: number;
  winnerId: string | null;
  pot: number;
  reward: number;
  refunded: boolean;
  deltas: Record<string, number> | null;
}

interface LongStake {
  playerId: string;
  optionId: string;
  amount: number;
}

/** A bet of the night. Stakes leave the balance when they are placed and wait here. */
interface LongBet {
  id: string;
  question: string;
  options: LongBetOption[];
  status: 'open' | 'resolved';
  stakes: LongStake[];
  winnerId: string | null;
  refunded: boolean;
  results: LongBetResult[] | null;
  /** Number of the last round played when it was settled. */
  settledAfter?: number;
}

export interface Game {
  code: string;
  /** Secret kept by the host's browser: whoever holds it drives the game. */
  hostKey: string;
  hostSocketId: string | null;
  status: 'lobby' | 'running' | 'ended';
  settings: Settings;
  challenges: Challenge[];
  players: Player[];
  round: Round | null;
  history: HistoryEntry[];
  longBets: LongBet[];
  lastActorIds: string[];
  lastRound: RoundMeta | null;
  /** Library challenges already played, so the random draw does not repeat itself. */
  playedIds: string[];
  roundCounter: number;
  giftGiven: boolean;
  updatedAt: number;
}

export type Result<T = unknown> = ({ error: Msg } & Partial<T>) | ({ error?: undefined } & T);
const err = (code: string, params?: Msg['params']): { error: Msg } => ({ error: { code, params } });

const games = new Map<string, Game>();

// --- Ids -------------------------------------------------------------------

// No look-alike characters (O/0, I/1, L).
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function makeCode(): string {
  let code: string;
  do {
    code = Array.from({ length: 4 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join('');
  } while (games.has(code));
  return code;
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

// --- Games -----------------------------------------------------------------

export function createGame(hostSocketId: string, hostKey = makeId('k'), today = new Date()): Game {
  const game: Game = {
    code: makeCode(),
    hostKey,
    hostSocketId,
    status: 'lobby',
    // On New Year's Eve the countdown to midnight is on from the start.
    settings: { ...DEFAULT_SETTINGS, categories: [...DEFAULT_SETTINGS.categories], countdown: today.getMonth() === 11 && today.getDate() === 31 },
    challenges: DEFAULT_CHALLENGES.map((g) => ({ ...g })),
    players: [],
    round: null,
    history: [],
    longBets: [],
    lastActorIds: [],
    lastRound: null,
    playedIds: [],
    roundCounter: 0,
    giftGiven: false,
    updatedAt: Date.now(),
  };
  games.set(game.code, game);
  return game;
}

export function getGame(code: string | undefined): Game | undefined {
  return games.get(String(code || '').toUpperCase());
}

export function deleteGame(code: string): void {
  games.delete(code);
}

export const allGames = (): Game[] => [...games.values()];

/** For saving to disk (server) or to the browser (one-device mode). */
export function exportGames(): Game[] {
  return allGames();
}

/** Brings saved games back. Everybody starts disconnected until their device comes back. */
export function importGames(list: unknown): number {
  if (!Array.isArray(list)) return 0;
  let n = 0;
  for (const g of list as Game[]) {
    if (!g || typeof g.code !== 'string' || !Array.isArray(g.players) || !g.settings) continue;
    g.hostSocketId = null;
    for (const p of g.players) p.connected = false;
    g.settings = { ...DEFAULT_SETTINGS, ...g.settings };
    // Games saved before the bets of the night existed.
    if (!Array.isArray(g.longBets)) g.longBets = [];
    games.set(g.code, g);
    n += 1;
  }
  return n;
}

const touch = (game: Game): void => { game.updatedAt = Date.now(); };

export function updateSettings(game: Game, partial: Partial<Settings>): void {
  const s = game.settings;
  const num = (v: unknown, fallback: number, max = 1_000_000): number => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : fallback;
  };
  if (partial.startingAmount !== undefined) s.startingAmount = Math.max(1, num(partial.startingAmount, s.startingAmount));
  if (partial.minBet !== undefined) s.minBet = Math.max(1, num(partial.minBet, s.minBet));
  if (partial.maxBet !== undefined) s.maxBet = num(partial.maxBet, s.maxBet);
  if (partial.rebuyAmount !== undefined) s.rebuyAmount = Math.max(1, num(partial.rebuyAmount, s.rebuyAmount));
  if (partial.bettingTimerSec !== undefined) s.bettingTimerSec = num(partial.bettingTimerSec, s.bettingTimerSec, 3600);
  if (partial.actorReward !== undefined) s.actorReward = num(partial.actorReward, s.actorReward);
  if (partial.houseBonusPct !== undefined) s.houseBonusPct = num(partial.houseBonusPct, s.houseBonusPct, 100);
  if (partial.jokers !== undefined) s.jokers = num(partial.jokers, s.jokers, 20);
  if (partial.drinks !== undefined) s.drinks = !!partial.drinks;
  if (partial.countdown !== undefined) s.countdown = !!partial.countdown;
  if (Array.isArray(partial.categories)) {
    s.categories = CATEGORIES.filter((c) => (partial.categories as Category[]).includes(c));
  }
  if (s.maxBet < s.minBet) s.maxBet = s.minBet;
  // Before the first round nobody has played yet: everyone follows the new starting values.
  if (game.status === 'lobby') {
    for (const p of game.players) {
      // Chips already staked on a bet of the night stay staked.
      p.balance = Math.max(0, s.startingAmount - staked(game, p.id));
      p.jokers = s.jokers;
    }
  }
  touch(game);
}

export function setChallenges(game: Game, list: Challenge[]): void {
  if (!Array.isArray(list)) return;
  const kinds: ChallengeKind[] = ['versus', 'solo', 'teams'];
  game.challenges = list
    .filter((g) => g && String(g.label || '').trim())
    .slice(0, MAX_CHALLENGES)
    .map((g) => {
      const kind = kinds.includes(g.kind) ? g.kind : 'versus';
      let players = Math.max(2, Math.min(12, Math.floor(Number(g.players)) || 2));
      if (kind === 'solo') players = 1;
      if (kind === 'teams') players = Math.max(2, players - (players % 2));
      const label = String(g.label).trim().slice(0, 120);
      const labelEn = g.labelEn ? String(g.labelEn).trim().slice(0, 120) : undefined;
      return {
        id: g.id ? String(g.id).slice(0, 40) : makeId('c'),
        emoji: String(g.emoji || '🎲').slice(0, 8),
        kind,
        players,
        category: ([...CATEGORIES, 'custom'] as Category[]).includes(g.category) ? g.category : 'custom',
        label,
        ...(labelEn ? { labelEn } : {}),
      };
    });
  touch(game);
}

// --- Players ---------------------------------------------------------------

/**
 * Adds a player, at any time before the game ends: latecomers are welcome.
 * A name already in the game is given back to whoever asks for it when its device is gone
 * (a phone that lost its session), and refused while that device is still connected.
 */
export function addPlayer(game: Game, name: string, socketId = 'local'): Result<{ player: Player }> {
  if (game.status === 'ended') return err('ended');
  const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!clean) return err('nameRequired');
  const same = game.players.find((p) => p.name.toLowerCase() === clean.toLowerCase());
  if (same) {
    if (same.connected) return err('nameTaken');
    same.socketId = socketId;
    same.connected = true;
    touch(game);
    return { player: same };
  }
  if (game.players.length >= MAX_PLAYERS) return err('full');
  const player: Player = {
    id: makeId('p'),
    name: clean,
    socketId,
    balance: game.settings.startingAmount,
    connected: true,
    streak: 0,
    jokers: game.settings.jokers,
    forfeit: null,
    stats: emptyStats(),
  };
  game.players.push(player);
  touch(game);
  return { player };
}

export function joinGame(code: string, name: string, socketId: string): Result<{ game: Game; player: Player }> {
  const game = getGame(code);
  if (!game) return err('gameNotFound');
  const res = addPlayer(game, name, socketId);
  if (res.error) return { error: res.error };
  return { game, player: res.player };
}

export function rejoinGame(code: string, playerId: string, socketId: string): Result<{ game: Game; player: Player }> {
  const game = getGame(code);
  if (!game) return err('gameNotFound');
  const player = game.players.find((p) => p.id === playerId);
  if (!player) return err('playerNotFound');
  player.socketId = socketId;
  player.connected = true;
  touch(game);
  return { game, player };
}

export function kickPlayer(game: Game, playerId: string): Result<{ name: string }> {
  const player = game.players.find((p) => p.id === playerId);
  if (!player) return err('playerNotFound');
  const round = game.round;
  // A round cannot go on without one of its players on stage.
  if (round && round.status !== 'resolved' && round.actorIds.includes(playerId)) cancelRound(game);
  game.players = game.players.filter((p) => p.id !== playerId);
  // Their stakes on the bets of the night leave with them.
  for (const b of game.longBets) {
    if (b.status === 'open') b.stakes = b.stakes.filter((x) => x.playerId !== playerId);
  }
  if (game.round && game.round.status === 'betting') {
    game.round.bets = game.round.bets.filter((b) => b.playerId !== playerId);
    game.round.skipped = game.round.skipped.filter((id) => id !== playerId);
    maybeReveal(game);
  }
  touch(game);
  return { name: player.name };
}

/** The host gives chips back to a broke player (their forfeit is done). */
export function rebuyPlayer(game: Game, playerId: string): Result<{ amount: number }> {
  const player = game.players.find((p) => p.id === playerId);
  if (!player) return err('playerNotFound');
  if (player.balance > 0) return err('notBroke');
  player.balance = game.settings.rebuyAmount;
  player.forfeit = null;
  touch(game);
  return { amount: player.balance };
}

/** Marks the devices behind a socket as gone. Returns the games to refresh. */
export function handleDisconnect(socketId: string): Game[] {
  const touched: Game[] = [];
  for (const game of games.values()) {
    const player = game.players.find((p) => p.socketId === socketId && p.connected);
    if (player) {
      player.connected = false;
      // Nobody waits for a phone that went to sleep.
      maybeReveal(game);
      touched.push(game);
    }
  }
  return touched;
}

// --- Derived state ---------------------------------------------------------

function playerState(game: Game, player: Player): PlayerStateName {
  const round = game.round;
  const live = !!round && round.status !== 'resolved';
  if (live && round.actorIds.includes(player.id)) return 'actor';
  if (player.balance <= 0) return 'broke';
  if (live) return hasActed(round, player.id) ? 'has_bet' : 'must_bet';
  return 'waiting';
}

/** Who is expected to bet: connected, with chips, not on stage. */
function activeBettors(game: Game): Player[] {
  const round = game.round;
  if (!round) return [];
  return game.players.filter((p) => p.connected && p.balance > 0 && !round.actorIds.includes(p.id));
}

const hasActed = (round: Round, playerId: string): boolean =>
  round.bets.some((b) => b.playerId === playerId) || round.skipped.includes(playerId);

// --- Round -----------------------------------------------------------------

/** How many players a challenge puts on stage with `n` connected players, or 0 if it cannot be played. */
export function stageSize(kind: ChallengeKind, players: number, n: number): number {
  if (kind === 'solo') return n >= 2 ? 1 : 0;
  // At least one player must be left to bet.
  if (kind === 'versus') return n >= 3 ? Math.max(2, Math.min(players, n - 1)) : 0;
  const even = Math.min(players, n - 1) - (Math.min(players, n - 1) % 2);
  return even >= 2 && n >= 3 ? even : 0;
}

function buildOutcomes(kind: ChallengeKind, actorIds: string[], alternate: boolean): Outcome[] {
  if (kind === 'solo') return [{ id: 'yes', playerIds: [...actorIds] }, { id: 'no', playerIds: [] }];
  if (kind === 'teams') {
    const half = actorIds.length / 2;
    // Drawn players are dealt one by one; players chosen by hand keep the host's order.
    const a = alternate ? actorIds.filter((_, i) => i % 2 === 0) : actorIds.slice(0, half);
    const b = alternate ? actorIds.filter((_, i) => i % 2 === 1) : actorIds.slice(half);
    return [{ id: 'A', playerIds: a }, { id: 'B', playerIds: b }];
  }
  return actorIds.map((id) => ({ id, playerIds: [id] }));
}

export function startRound(game: Game, opts: StartRoundOpts): Result<{ rebought: { id: string; amount: number }[] }> {
  if (game.status === 'ended') return err('ended');
  if (game.round && game.round.status !== 'resolved') return err('roundRunning');

  const connected = game.players.filter((p) => p.connected);
  const n = connected.length;
  if (n < 2) return err('needPlayers');

  let meta: RoundMeta;
  let avoid: string[] = [];
  const fromChallenge = (g: Challenge): RoundMeta => ({
    challengeId: g.id, kind: g.kind, label: g.label, labelEn: g.labelEn, emoji: g.emoji, count: g.players,
  });

  if (opts.mode === 'random') {
    const playable = game.challenges.filter(
      (g) => (g.category === 'custom' || game.settings.categories.includes(g.category)) && stageSize(g.kind, g.players, n) > 0,
    );
    if (playable.length === 0) return err('noChallenge');
    let fresh = playable.filter((g) => !game.playedIds.includes(g.id));
    if (fresh.length === 0) {
      // Everything was played: start over, without repeating the last one right away.
      const last = game.lastRound?.challengeId;
      game.playedIds = [];
      fresh = playable.length > 1 ? playable.filter((g) => g.id !== last) : playable;
    }
    meta = fromChallenge(fresh[Math.floor(Math.random() * fresh.length)]);
  } else if (opts.mode === 'replay') {
    if (!game.lastRound) return err('noPrevious');
    meta = { ...game.lastRound };
    avoid = game.lastActorIds;
  } else if (opts.mode === 'pick') {
    const g = game.challenges.find((x) => x.id === opts.challengeId);
    if (!g) return err('noChallenge');
    meta = fromChallenge(g);
  } else if (opts.mode === 'custom') {
    const label = String(opts.question || '').trim().slice(0, 120);
    if (!label) return err('questionRequired');
    const kind: ChallengeKind = opts.kind === 'solo' || opts.kind === 'teams' ? opts.kind : 'versus';
    meta = { challengeId: null, kind, label, emoji: '🎯', count: kind === 'solo' ? 1 : Math.max(2, Math.min(12, Math.floor(Number(opts.count)) || 2)) };
  } else {
    return err('badMode');
  }

  let actorIds: string[];
  const byHand = (opts.mode === 'pick' || opts.mode === 'custom') && Array.isArray(opts.actorIds) && opts.actorIds.length > 0;
  if (byHand) {
    actorIds = [...new Set(opts.actorIds)].filter((id) => connected.some((p) => p.id === id));
    const ok =
      meta.kind === 'solo' ? actorIds.length === 1
      : meta.kind === 'teams' ? actorIds.length >= 2 && actorIds.length % 2 === 0
      : actorIds.length >= 2;
    if (!ok || actorIds.length > n - 1) return err('badActors');
  } else {
    const size = stageSize(meta.kind, meta.count, n);
    if (size === 0) return err('tooFewPlayers');
    actorIds = pickActors(
      game.players.map((p) => ({ id: p.id, balance: p.balance, connected: p.connected, actorRounds: p.stats.actorRounds })),
      size,
      avoid,
    );
  }
  meta.count = actorIds.length;

  // Checked before anything changes: somebody must be able to bet.
  if (!connected.some((p) => p.balance > 0 && !actorIds.includes(p.id))) return err('noBettor');

  // Going on stage gives a broke player chips back.
  const rebought: { id: string; amount: number }[] = [];
  for (const id of actorIds) {
    const p = game.players.find((x) => x.id === id)!;
    if (p.balance <= 0) {
      p.balance = game.settings.rebuyAmount;
      p.forfeit = null;
      rebought.push({ id: p.id, amount: p.balance });
    }
    p.stats.actorRounds += 1;
  }

  game.roundCounter += 1;
  game.round = {
    ...meta,
    id: makeId('r'),
    number: game.roundCounter,
    mode: opts.mode,
    actorIds,
    outcomes: buildOutcomes(meta.kind, actorIds, !byHand),
    status: 'betting',
    bets: [],
    skipped: [],
    bettingEndsAt: game.settings.bettingTimerSec > 0 ? Date.now() + game.settings.bettingTimerSec * 1000 : null,
    odds: null,
    totalByOutcome: null,
    totalPot: 0,
    winnerId: null,
    pot: 0,
    reward: 0,
    refunded: false,
    deltas: null,
  };
  game.status = 'running';
  touch(game);
  return { rebought };
}

/** Drops the round in progress: nobody wins or loses anything, jokers go back to their owners. */
export function cancelRound(game: Game): Result {
  const round = game.round;
  if (!round || round.status === 'resolved') return err('noRound');
  returnJokers(game, round);
  for (const id of round.actorIds) {
    const p = game.players.find((x) => x.id === id);
    if (p) p.stats.actorRounds = Math.max(0, p.stats.actorRounds - 1);
  }
  game.round = null;
  game.roundCounter -= 1;
  touch(game);
  return {};
}

function returnJokers(game: Game, round: Round): void {
  for (const b of round.bets) {
    if (!b.joker) continue;
    const p = game.players.find((x) => x.id === b.playerId);
    if (p) p.jokers += 1;
  }
}

export function placeBet(
  game: Game,
  playerId: string | undefined,
  requested: number,
  outcomeId: string,
  joker = false,
): Result<{ forcedAllIn: boolean }> {
  const round = game.round;
  if (!round || round.status !== 'betting') return err('noBetOpen');
  const player = game.players.find((p) => p.id === playerId);
  if (!player) return err('playerNotFound');
  if (round.actorIds.includes(player.id)) return err('actorNoBet');
  if (!round.outcomes.some((o) => o.id === outcomeId)) return err('badTarget');
  if (hasActed(round, player.id)) return err('alreadyActed');
  if (joker && player.jokers <= 0) return err('noJoker');

  const v = validateBet(player.balance, requested, game.settings.minBet, game.settings.maxBet);
  if (!v.ok || v.amount === undefined) {
    if (v.reason === 'min') return err('betMin', { n: v.limit ?? 0 });
    if (v.reason === 'max') return err('betMax', { n: v.limit ?? 0 });
    return err(v.reason === 'broke' ? 'betBroke' : 'betInvalid');
  }

  if (joker) player.jokers -= 1;
  round.bets.push({ playerId: player.id, outcomeId, amount: v.amount, joker });
  maybeReveal(game);
  touch(game);
  return { forcedAllIn: !!v.forcedAllIn };
}

/** Sitting a round out counts as "ready", so the round does not wait for that player. */
export function skipBet(game: Game, playerId: string | undefined): Result {
  const round = game.round;
  if (!round || round.status !== 'betting') return err('noBetOpen');
  const player = game.players.find((p) => p.id === playerId);
  if (!player) return err('playerNotFound');
  if (round.actorIds.includes(player.id)) return err('actorNoBet');
  if (hasActed(round, player.id)) return err('alreadyActed');
  round.skipped.push(player.id);
  maybeReveal(game);
  touch(game);
  return {};
}

/** Closes the bets as soon as everyone expected has bet or passed. */
function maybeReveal(game: Game): void {
  const round = game.round;
  if (!round || round.status !== 'betting') return;
  const bettors = activeBettors(game);
  // With nobody left to wait for, only close if at least one bet came in.
  if (bettors.length === 0 ? round.bets.length > 0 : bettors.every((p) => hasActed(round, p.id))) reveal(game);
}

export function forceReveal(game: Game): Result {
  const round = game.round;
  if (!round || round.status !== 'betting') return err('nothingToReveal');
  reveal(game);
  touch(game);
  return {};
}

function reveal(game: Game): void {
  const round = game.round;
  if (!round) return;
  const { totalPot, totalByOutcome, odds } = computeOdds(round.bets, round.outcomes.map((o) => o.id));
  round.totalPot = totalPot;
  round.totalByOutcome = totalByOutcome;
  round.odds = odds;
  round.status = 'revealed';
}

function drawForfeit(drinks: boolean): number {
  const allowed = FORFEITS.map((f, i) => ({ f, i })).filter((x) => drinks || !x.f.drink);
  return allowed[Math.floor(Math.random() * allowed.length)].i;
}

/** The host names the winning outcome: bets are settled and the round goes into the history. */
export function pickWinner(game: Game, outcomeId: string): Result {
  const round = game.round;
  if (!round) return err('noRound');
  if (round.status === 'resolved') return err('alreadyResolved');
  const winner = round.outcomes.find((o) => o.id === outcomeId);
  if (!winner) return err('badWinner');
  if (round.status === 'betting') reveal(game);

  const { deltas, pot, refunded } = resolveBets(round.bets, outcomeId, game.settings.houseBonusPct);
  const wasBroke = new Set(game.players.filter((p) => p.balance <= 0).map((p) => p.id));

  if (refunded) {
    returnJokers(game, round);
  } else {
    for (const b of round.bets) {
      const p = game.players.find((x) => x.id === b.playerId);
      if (!p) continue;
      const delta = deltas[b.playerId] || 0;
      p.balance = Math.max(0, p.balance + delta);
      p.stats.bets += 1;
      p.stats.staked += b.amount;
      if (b.outcomeId === outcomeId) {
        p.stats.wins += 1;
        p.streak += 1;
        p.stats.bestStreak = Math.max(p.stats.bestStreak, p.streak);
        p.stats.biggestWin = Math.max(p.stats.biggestWin, delta);
      } else {
        p.streak = 0;
      }
    }
  }

  // The house rewards whoever won on stage; a team shares it.
  const reward = Math.max(0, Math.floor(game.settings.actorReward) || 0);
  const each = winner.playerIds.length > 0 ? Math.floor(reward / winner.playerIds.length) : 0;
  for (const id of winner.playerIds) {
    const p = game.players.find((x) => x.id === id);
    if (!p) continue;
    p.balance += each;
    p.stats.actorWins += 1;
    deltas[id] = (deltas[id] || 0) + each;
  }

  for (const p of game.players) {
    if (p.balance <= 0 && !wasBroke.has(p.id)) {
      p.stats.broke += 1;
      p.forfeit = drawForfeit(game.settings.drinks);
    }
  }

  round.winnerId = outcomeId;
  round.pot = pot;
  round.reward = each;
  round.refunded = refunded;
  round.deltas = deltas;
  round.status = 'resolved';

  game.lastActorIds = [...round.actorIds];
  game.lastRound = {
    challengeId: round.challengeId, kind: round.kind, label: round.label, labelEn: round.labelEn, emoji: round.emoji, count: round.count,
  };
  if (round.challengeId && !game.playedIds.includes(round.challengeId)) game.playedIds.push(round.challengeId);

  const nameOf = (id: string): string => game.players.find((p) => p.id === id)?.name || '?';
  const ref = (o: Outcome): OutcomeRef => ({ id: round.kind === 'versus' ? 'player' : o.id, names: (o.playerIds.length ? o.playerIds : round.actorIds).map(nameOf) });
  game.history.unshift({
    number: round.number,
    kind: round.kind,
    label: round.label,
    labelEn: round.labelEn,
    emoji: round.emoji,
    actors: round.actorIds.map(nameOf),
    winner: ref(winner),
    pot,
    reward: each,
    refunded,
    bets: round.bets.map((b) => ({
      player: nameOf(b.playerId),
      target: ref(round.outcomes.find((o) => o.id === b.outcomeId)!),
      amount: b.amount,
      joker: b.joker,
      delta: refunded ? 0 : deltas[b.playerId] || 0,
    })),
  });
  touch(game);
  return {};
}

// --- Bets of the night -----------------------------------------------------

/** Chips a player has waiting on open bets of the night. */
function staked(game: Game, playerId: string): number {
  let sum = 0;
  for (const b of game.longBets) {
    if (b.status !== 'open') continue;
    for (const x of b.stakes) if (x.playerId === playerId) sum += x.amount;
  }
  return sum;
}

/** The most a player can stake on a bet of the night: enough is kept to bet on the next round. */
export function longBetCap(balance: number, minBet: number, maxBet: number): number {
  return Math.min(maxBet, balance - minBet);
}

/** The host opens a question for the evening: yes or no, one of the players, or their own answers. */
export function openLongBet(game: Game, opts: OpenLongBetOpts): Result<{ id: string }> {
  if (game.status === 'ended') return err('ended');
  const question = String(opts?.question || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!question) return err('questionRequired');
  if (game.longBets.filter((b) => b.status === 'open').length >= MAX_OPEN_LONG_BETS) return err('longTooMany');

  let options: LongBetOption[];
  if (opts.kind === 'players') {
    options = game.players.map((p, i) => ({ id: `o${i + 1}`, label: p.name }));
  } else if (opts.kind === 'custom') {
    const seen = new Set<string>();
    const labels = (Array.isArray(opts.options) ? opts.options : [])
      .map((x) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 40))
      .filter((x) => x && !seen.has(x.toLowerCase()) && !!seen.add(x.toLowerCase()))
      .slice(0, 12);
    options = labels.map((label, i) => ({ id: `o${i + 1}`, label }));
  } else {
    options = [{ id: 'yes', label: '' }, { id: 'no', label: '' }];
  }
  if (options.length < 2) return err('longOptions');

  const bet: LongBet = { id: makeId('l'), question, options, status: 'open', stakes: [], winnerId: null, refunded: false, results: null };
  game.longBets.push(bet);
  touch(game);
  return { id: bet.id };
}

/**
 * A player stakes on a bet of the night: once per bet, between two challenges. The chips leave
 * the balance right away, so they cannot be bet twice during the evening.
 */
export function placeLongBet(game: Game, playerId: string | undefined, betId: string, optionId: string, requested: number): Result<{ amount: number }> {
  if (game.status === 'ended') return err('ended');
  // While a round is live its bets are checked against the balance: it must not move.
  if (game.round && game.round.status !== 'resolved') return err('longRoundLive');
  const bet = game.longBets.find((b) => b.id === betId);
  if (!bet || bet.status !== 'open') return err('longClosed');
  const player = game.players.find((p) => p.id === playerId);
  if (!player) return err('playerNotFound');
  if (!bet.options.some((o) => o.id === optionId)) return err('badTarget');
  if (bet.stakes.some((x) => x.playerId === player.id)) return err('longAlready');

  const { minBet, maxBet } = game.settings;
  const cap = longBetCap(player.balance, minBet, maxBet);
  if (cap < minBet) return err('longNoChips');
  const amount = Math.floor(requested);
  if (!Number.isFinite(amount) || amount <= 0) return err('betInvalid');
  if (amount < minBet) return err('betMin', { n: minBet });
  if (amount > cap) return err('betMax', { n: cap });

  player.balance -= amount;
  bet.stakes.push({ playerId: player.id, optionId, amount });
  touch(game);
  return { amount };
}

/** The host settles a bet of the night: losing stakes are shared between the winning ones. */
export function resolveLongBet(game: Game, betId: string, optionId: string): Result {
  const bet = game.longBets.find((b) => b.id === betId);
  if (!bet || bet.status !== 'open') return err('longClosed');
  if (!bet.options.some((o) => o.id === optionId)) return err('badWinner');

  const { deltas, refunded } = resolveBets(
    bet.stakes.map((x) => ({ playerId: x.playerId, outcomeId: x.optionId, amount: x.amount, joker: false })),
    optionId,
    game.settings.houseBonusPct,
  );
  const results: LongBetResult[] = [];
  for (const x of bet.stakes) {
    const p = game.players.find((y) => y.id === x.playerId);
    if (!p) continue;
    const won = x.optionId === optionId;
    const delta = refunded ? 0 : deltas[x.playerId] || 0;
    if (refunded) {
      p.balance += x.amount;
    } else {
      // The stake already left the balance: a winner gets it back with the gain.
      if (won) p.balance += x.amount + delta;
      p.stats.bets += 1;
      p.stats.staked += x.amount;
      if (won) {
        p.stats.wins += 1;
        p.stats.biggestWin = Math.max(p.stats.biggestWin, delta);
      }
    }
    results.push({ player: p.name, optionId: x.optionId, amount: x.amount, delta });
  }
  bet.status = 'resolved';
  bet.winnerId = optionId;
  bet.refunded = refunded;
  bet.results = results.sort((a, b) => b.delta - a.delta);
  bet.settledAfter = game.history[0]?.number ?? 0;

  const settled = game.longBets.filter((b) => b.status === 'resolved');
  if (settled.length > MAX_SETTLED_LONG_BETS) game.longBets = game.longBets.filter((b) => b !== settled[0]);
  touch(game);
  return {};
}

/** Drops an open bet of the night: every stake goes back to its owner. */
export function cancelLongBet(game: Game, betId: string): Result {
  const bet = game.longBets.find((b) => b.id === betId);
  if (!bet || bet.status !== 'open') return err('longClosed');
  for (const x of bet.stakes) {
    const p = game.players.find((y) => y.id === x.playerId);
    if (p) p.balance += x.amount;
  }
  game.longBets = game.longBets.filter((b) => b !== bet);
  touch(game);
  return {};
}

// --- Game end, restart, midnight gift --------------------------------------

export function endGame(game: Game): Result {
  if (game.status === 'ended') return err('ended');
  if (game.round && game.round.status !== 'resolved') cancelRound(game);
  // Bets of the night nobody settled: the stakes go back before the ranking.
  for (const b of game.longBets.filter((x) => x.status === 'open')) cancelLongBet(game, b.id);
  game.status = 'ended';
  touch(game);
  return {};
}

/** A new game with the same players, settings and challenges. */
export function restartGame(game: Game): void {
  game.status = 'lobby';
  game.round = null;
  game.history = [];
  game.longBets = [];
  game.lastActorIds = [];
  game.lastRound = null;
  game.playedIds = [];
  game.roundCounter = 0;
  game.giftGiven = false;
  for (const p of game.players) {
    p.balance = game.settings.startingAmount;
    p.streak = 0;
    p.jokers = game.settings.jokers;
    p.forfeit = null;
    p.stats = emptyStats();
  }
  touch(game);
}

/** Midnight: the house gives every player a gift, once per game. */
export function giveGift(game: Game): Result<{ amount: number }> {
  if (game.status === 'ended' || game.giftGiven) return err('giftGiven');
  const amount = Math.max(1, Math.round(game.settings.rebuyAmount / 2));
  for (const p of game.players) {
    p.balance += amount;
    p.forfeit = null;
  }
  game.giftGiven = true;
  touch(game);
  return { amount };
}

// --- What a client sees ----------------------------------------------------

/**
 * Builds the state sent to one viewer (`null` = the host screen).
 * Odds stay hidden until bets are closed; a player only ever sees their own bet.
 */
export function serialize(game: Game, viewerPlayerId: string | null = null): GameState {
  const round = game.round;
  const revealed = !!round && round.status !== 'betting';

  const view = (p: Player): PlayerView => ({
    id: p.id,
    name: p.name,
    balance: p.balance,
    connected: p.connected,
    state: playerState(game, p),
    streak: p.streak,
    jokers: p.jokers,
    forfeit: p.balance <= 0 ? p.forfeit : null,
  });

  let roundView: RoundView | null = null;
  if (round) {
    const bettors = activeBettors(game);
    // Players who bet and then lost their connection still count as done.
    const listed = round.status === 'betting' ? bettors : [];
    roundView = {
      id: round.id,
      number: round.number,
      mode: round.mode,
      kind: round.kind,
      label: round.label,
      labelEn: round.labelEn,
      emoji: round.emoji,
      status: round.status,
      actorIds: round.actorIds,
      outcomes: round.outcomes,
      bettorsTotal: listed.length,
      bettorsPlaced: listed.filter((p) => hasActed(round, p.id)).length,
      betStatus: listed.map((p) => {
        const hasBet = round.bets.some((b) => b.playerId === p.id);
        const skipped = round.skipped.includes(p.id);
        return { id: p.id, name: p.name, hasBet, skipped, done: hasBet || skipped };
      }),
      bettingEndsAt: round.status === 'betting' ? round.bettingEndsAt : null,
      odds: revealed ? round.odds : null,
      totalByOutcome: revealed ? round.totalByOutcome : null,
      totalPot: revealed ? round.totalPot : null,
      pot: round.status === 'resolved' ? round.pot : null,
      reward: round.status === 'resolved' ? round.reward : null,
      refunded: round.refunded,
      winnerId: round.winnerId,
      deltas: round.status === 'resolved' ? round.deltas : null,
    };
  }

  let you: YouView | null = null;
  const me = viewerPlayerId ? game.players.find((x) => x.id === viewerPlayerId) : undefined;
  if (me) {
    const bet = round?.bets.find((b) => b.playerId === me.id) || null;
    you = {
      ...view(me),
      bet: bet ? { outcomeId: bet.outcomeId, amount: bet.amount, joker: bet.joker } : null,
      skipped: !!round?.skipped.includes(me.id),
    };
  }

  const longBets: LongBetView[] = game.longBets.map((b) => {
    const settled = b.status === 'resolved';
    const own = me ? b.stakes.find((x) => x.playerId === me.id) : undefined;
    const totalByOption: Record<string, number> = {};
    for (const o of b.options) totalByOption[o.id] = 0;
    for (const x of b.stakes) totalByOption[x.optionId] = (totalByOption[x.optionId] || 0) + x.amount;
    return {
      id: b.id,
      question: b.question,
      options: b.options,
      status: b.status,
      stakerIds: b.stakes.map((x) => x.playerId),
      pot: b.stakes.reduce((sum, x) => sum + x.amount, 0),
      winnerId: b.winnerId,
      refunded: b.refunded,
      totalByOption: settled ? totalByOption : null,
      results: settled ? b.results : null,
      ...(settled ? { settledAfter: b.settledAfter ?? 0 } : {}),
      mine: own
        ? { optionId: own.optionId, amount: own.amount, delta: settled ? b.results?.find((r) => r.player === me!.name)?.delta ?? 0 : null }
        : null,
    };
  });

  return {
    code: game.code,
    status: game.status,
    settings: game.settings,
    challenges: game.challenges,
    players: game.players.map(view),
    round: roundView,
    history: game.history,
    longBets,
    awards: game.status === 'ended' ? computeAwards(game.players) : null,
    giftGiven: game.giftGiven,
    isHost: viewerPlayerId === null,
    you,
    now: Date.now(),
  };
}
