// The contract between the server (Node + Socket.io) and the client (Svelte).
// The same state machine (store.ts) also runs in the browser for the one-device mode,
// so everything here is plain JSON.

export type Lang = 'fr' | 'en';

/** A message the client translates: the server never sends sentences. */
export interface Msg {
  code: string;
  params?: Record<string, string | number>;
}

// --- Settings and challenges ----------------------------------------------

export type Category = 'physical' | 'skill' | 'brain' | 'party' | 'custom';
export const CATEGORIES: Category[] = ['physical', 'skill', 'brain', 'party'];

/**
 * How a challenge is bet on:
 * - versus: several players compete, bet on who wins;
 * - solo: one player tries something, bet on success or failure;
 * - teams: two teams, bet on the winning team.
 */
export type ChallengeKind = 'versus' | 'solo' | 'teams';

export interface Challenge {
  id: string;
  emoji: string;
  kind: ChallengeKind;
  /** Players on stage: 1 for solo, an even number for teams. */
  players: number;
  category: Category;
  /** French text, or the host's own text for a custom challenge. */
  label: string;
  labelEn?: string;
}

export interface Settings {
  /** Chips given to each player who joins. */
  startingAmount: number;
  minBet: number;
  maxBet: number;
  /** Chips given back to a broke player who goes on stage. */
  rebuyAmount: number;
  /** Seconds to bet. 0 = no timer. */
  bettingTimerSec: number;
  /** Chips paid by the house to the player (or shared by the team) who wins on stage. */
  actorReward: number;
  /** A winning bet earns at least this share of its stake, paid by the house. 0 = off. */
  houseBonusPct: number;
  /** "x2" jokers each player gets for the whole game. 0 = off. */
  jokers: number;
  /** Forfeits for broke players may involve a drink. */
  drinks: boolean;
  /** Show the countdown to midnight, then the fireworks and the gift. */
  countdown: boolean;
  /** Categories the random draw picks from (custom challenges are always in). */
  categories: Category[];
}

// --- Round ----------------------------------------------------------------

export type RoundMode = 'random' | 'replay' | 'pick' | 'custom';
export type RoundStatus = 'betting' | 'revealed' | 'resolved';
export type PlayerStateName = 'waiting' | 'actor' | 'must_bet' | 'has_bet' | 'broke';

/** What a bet is placed on. id: a player id (versus), 'A' | 'B' (teams), 'yes' | 'no' (solo). */
export interface Outcome {
  id: string;
  playerIds: string[];
}

export interface Bet {
  playerId: string;
  outcomeId: string;
  amount: number;
  joker: boolean;
}

// --- Views sent to the client ---------------------------------------------

export interface PlayerView {
  id: string;
  name: string;
  balance: number;
  connected: boolean;
  state: PlayerStateName;
  /** Winning bets in a row. */
  streak: number;
  jokers: number;
  /** Index of the forfeit drawn when the player went broke, null otherwise. */
  forfeit: number | null;
}

export interface BetStatus {
  id: string;
  name: string;
  hasBet: boolean;
  skipped: boolean;
  done: boolean;
}

export interface RoundView {
  id: string;
  number: number;
  mode: RoundMode;
  kind: ChallengeKind;
  label: string;
  labelEn?: string;
  emoji: string;
  status: RoundStatus;
  actorIds: string[];
  outcomes: Outcome[];
  bettorsTotal: number;
  bettorsPlaced: number;
  betStatus: BetStatus[];
  /** When betting closes on its own (epoch ms, server clock), or null. */
  bettingEndsAt: number | null;
  /** Odds per outcome: hidden (null) while bets are open, so nobody follows the crowd. */
  odds: Record<string, number | null> | null;
  totalByOutcome: Record<string, number> | null;
  totalPot: number | null;
  /** Chips moved from losing to winning bets, once resolved. */
  pot: number | null;
  reward: number | null;
  /** Nobody had bet on the winner: stakes were given back. */
  refunded: boolean;
  winnerId: string | null;
  /** Balance change of each player once resolved (bets and reward). */
  deltas: Record<string, number> | null;
}

export interface OutcomeRef {
  id: string;
  names: string[];
}

export interface HistoryBet {
  player: string;
  target: OutcomeRef;
  amount: number;
  joker: boolean;
  delta: number;
}

export interface HistoryEntry {
  number: number;
  kind: ChallengeKind;
  label: string;
  labelEn?: string;
  emoji: string;
  actors: string[];
  winner: OutcomeRef;
  pot: number;
  reward: number;
  refunded: boolean;
  bets: HistoryBet[];
}

export interface YouView extends PlayerView {
  bet: { outcomeId: string; amount: number; joker: boolean } | null;
  skipped: boolean;
}

// --- Bets of the night ------------------------------------------------------
// A question the host opens for the whole evening ("who falls asleep first?"). Players stake on
// it between two challenges, whenever they like, and the host settles it later.

export type LongBetKind = 'yesno' | 'players' | 'custom';

/** id 'yes' | 'no' (the client translates them), or 'o1', 'o2'… with the text to show. */
export interface LongBetOption {
  id: string;
  label: string;
}

export interface LongBetResult {
  player: string;
  optionId: string;
  amount: number;
  /** Chips won (positive) or lost (negative); 0 when stakes were given back. */
  delta: number;
}

export interface LongBetView {
  id: string;
  question: string;
  options: LongBetOption[];
  status: 'open' | 'resolved';
  /** Who has staked: everybody sees that, nobody sees on what until it is settled. */
  stakerIds: string[];
  /** Chips staked in total. */
  pot: number;
  winnerId: string | null;
  /** Nobody had staked on the right answer: stakes were given back. */
  refunded: boolean;
  totalByOption: Record<string, number> | null;
  results: LongBetResult[] | null;
  /** Number of the last round played when it was settled (0: before the first one), to tell the evening in order. */
  settledAfter?: number;
  /** The viewer's own stake. */
  mine: { optionId: string; amount: number; delta: number | null } | null;
}

export interface OpenLongBetOpts {
  question: string;
  kind: LongBetKind;
  /** kind 'custom': the answers to choose from. */
  options?: string[];
}

export type AwardId = 'oracle' | 'highRoller' | 'star' | 'jackpot' | 'onFire' | 'broke';

export interface Award {
  id: AwardId;
  player: string;
  value: number;
}

export interface GameState {
  code: string;
  status: 'lobby' | 'running' | 'ended';
  settings: Settings;
  challenges: Challenge[];
  players: PlayerView[];
  round: RoundView | null;
  history: HistoryEntry[];
  longBets: LongBetView[];
  /** Set once the game has ended. */
  awards: Award[] | null;
  /** The midnight gift was already handed out. */
  giftGiven: boolean;
  isHost: boolean;
  /** null on the host screen. */
  you: YouView | null;
  /** Server clock when this state was built, to line up the betting timer on phones. */
  now: number;
}

// --- Socket.io events -----------------------------------------------------

export interface StartRoundOpts {
  mode: RoundMode;
  /** mode 'pick': the challenge chosen in the library. */
  challengeId?: string;
  /** mode 'custom': the host's own question. */
  question?: string;
  kind?: ChallengeKind;
  count?: number;
  /** mode 'pick' or 'custom': players chosen by hand instead of drawn. */
  actorIds?: string[];
}

export interface ToastPayload extends Msg {
  type: 'error' | 'good' | 'info';
}

export interface ServerToClientEvents {
  'state:update': (state: GameState) => void;
  joined: (p: { code: string; playerId: string; name: string }) => void;
  toast: (t: ToastPayload) => void;
  /** The game is gone, or this player was removed from it. */
  gone: (m: Msg) => void;
}

type Ack<T> = (res: T | { error: Msg }) => void;

export interface ClientToServerEvents {
  'host:create': (ack: Ack<{ code: string; hostKey: string }>) => void;
  'host:reclaim': (p: { code: string; hostKey: string }, ack: Ack<{ ok: true }>) => void;
  'host:updateSettings': (p: { settings: Partial<Settings> }) => void;
  'host:setChallenges': (p: { challenges: Challenge[] }) => void;
  'host:startRound': (p: StartRoundOpts) => void;
  'host:cancelRound': () => void;
  'host:forceReveal': () => void;
  'host:pickWinner': (p: { outcomeId: string }) => void;
  'host:kickPlayer': (p: { playerId: string }) => void;
  'host:rebuyPlayer': (p: { playerId: string }) => void;
  'host:endGame': () => void;
  'host:restart': () => void;
  'host:gift': () => void;
  'host:openLongBet': (p: OpenLongBetOpts) => void;
  'host:resolveLongBet': (p: { id: string; optionId: string }) => void;
  'host:cancelLongBet': (p: { id: string }) => void;
  'player:join': (p: { code: string; name: string }, ack: Ack<{ code: string; playerId: string; name: string }>) => void;
  'player:rejoin': (p: { code: string; playerId: string }, ack: Ack<{ ok: true }>) => void;
  'player:placeBet': (p: { amount: number; outcomeId: string; joker?: boolean }) => void;
  'player:skip': () => void;
  'player:placeLongBet': (p: { id: string; optionId: string; amount: number }) => void;
}

export interface SocketData {
  role?: 'host' | 'player';
  code?: string;
  playerId?: string;
}
