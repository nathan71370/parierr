// The one-device game: the same state machine as the server, run in the browser. No code, no
// network. The game is kept on the device, so closing the tab by mistake loses nothing.
import {
  addPlayer, cancelLongBet, cancelRound, createGame, openLongBet, placeLongBet, resolveLongBet, endGame, exportGames, forceReveal, giveGift, importGames, kickPlayer, pickWinner,
  placeBet, rebuyPlayer, restartGame, serialize, setChallenges, skipBet, startRound, updateSettings, deleteGame, type Game,
} from '../../../shared/store.ts';
import type { GameState, Msg } from '../../../shared/types.ts';
import type { HostApi } from './host-api.ts';
import { msg } from './i18n.svelte.ts';
import { toast } from './toasts.svelte.ts';

const KEY = 'parierr-local';

export const local = $state<{ game: GameState | null }>({ game: null });
let game: Game | null = null;

function refresh(): void {
  local.game = game ? serialize(game, null) : null;
  try {
    if (game) localStorage.setItem(KEY, JSON.stringify(game));
    else localStorage.removeItem(KEY);
  } catch {
    /* storage full or private browsing: the game lives in memory */
  }
}

/** Runs a store operation, shows its error if any, then refreshes the screen. */
function run(op: (g: Game) => { error?: Msg } | void): Msg | null {
  if (!game) return null;
  const res = op(game);
  refresh();
  if (res?.error) {
    toast('error', msg(res.error));
    return res.error;
  }
  return null;
}

export function openLocalGame(): void {
  if (game) return;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && importGames([saved]) === 1) {
      game = exportGames().find((g) => g.code === saved.code) ?? null;
      // On one device, everyone is always "connected".
      for (const p of game?.players ?? []) p.connected = true;
    }
  } catch {
    game = null;
  }
  if (!game) newLocalGame();
  else refresh();
}

export function newLocalGame(): void {
  if (game) deleteGame(game.code);
  game = createGame('local');
  // Bets are placed one after the other on the same screen: no timer.
  updateSettings(game, { bettingTimerSec: 0 });
  refresh();
}

export const localApi: HostApi = {
  updateSettings: (settings) => void run((g) => updateSettings(g, settings)),
  setChallenges: (challenges) => void run((g) => setChallenges(g, challenges)),
  startRound: (opts) => void run((g) => startRound(g, opts)),
  cancelRound: () => void run(cancelRound),
  forceReveal: () => void run(forceReveal),
  pickWinner: (outcomeId) => void run((g) => pickWinner(g, outcomeId)),
  kick: (playerId) => void run((g) => kickPlayer(g, playerId)),
  rebuy: (playerId) => void run((g) => rebuyPlayer(g, playerId)),
  endGame: () => void run(endGame),
  restart: () => void run(restartGame),
  gift: () => {
    if (!game || game.giftGiven) return;
    const res = giveGift(game);
    refresh();
    if (!res.error) toast('good', msg({ code: 'gift', params: { n: res.amount ?? 0 } }, 'toast'));
  },
  addPlayer: (name) => {
    if (!game) return null;
    const res = addPlayer(game, name);
    refresh();
    return res.error ?? null;
  },
  placeBet: (playerId, amount, outcomeId, joker) => void run((g) => placeBet(g, playerId, amount, outcomeId, joker)),
  skip: (playerId) => void run((g) => skipBet(g, playerId)),
  openLongBet: (opts) => void run((g) => openLongBet(g, opts)),
  resolveLongBet: (id, optionId) => void run((g) => resolveLongBet(g, id, optionId)),
  cancelLongBet: (id) => void run((g) => cancelLongBet(g, id)),
  placeLongBet: (playerId, id, optionId, amount) => void run((g) => placeLongBet(g, playerId, id, optionId, amount)),
};
