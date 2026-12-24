// What the host board needs to drive a game. The online game sends these over the socket;
// the one-device game calls the store directly.
import type { Challenge, Msg, OpenLongBetOpts, Settings, StartRoundOpts } from '../../../shared/types.ts';

export interface HostApi {
  updateSettings(settings: Partial<Settings>): void;
  setChallenges(challenges: Challenge[]): void;
  startRound(opts: StartRoundOpts): void;
  cancelRound(): void;
  forceReveal(): void;
  pickWinner(outcomeId: string): void;
  kick(playerId: string): void;
  rebuy(playerId: string): void;
  endGame(): void;
  restart(): void;
  gift(): void;
  /** Bets of the night: a question open for the evening, settled later. */
  openLongBet(opts: OpenLongBetOpts): void;
  resolveLongBet(id: string, optionId: string): void;
  cancelLongBet(id: string): void;
  /** One-device mode only: players are typed in on the host screen and bet in turn on it. */
  addPlayer?(name: string): Msg | null;
  placeBet?(playerId: string, amount: number, outcomeId: string, joker: boolean): void;
  skip?(playerId: string): void;
  placeLongBet?(playerId: string, id: string, optionId: string, amount: number): void;
}
