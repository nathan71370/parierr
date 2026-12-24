// The online game: one socket, the last state received, and every action as a small function.
// The identity (host key, or player id) is kept on the device and replayed at every reconnection,
// so a phone that slept or a page that reloaded comes back into the game on its own.
import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, GameState, Msg, ServerToClientEvents } from '../../../shared/types.ts';
import type { HostApi } from './host-api.ts';
import { msg } from './i18n.svelte.ts';
import { toast } from './toasts.svelte.ts';

type Sock = Socket<ServerToClientEvents, ClientToServerEvents>;

interface HostIdentity { role: 'host'; code: string; hostKey: string }
interface PlayerIdentity { role: 'player'; code: string; playerId: string; name: string }

const HOST_KEY = 'parierr-host';
const PLAYER_KEY = 'parierr-player';

function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') as T | null;
  } catch {
    return null;
  }
}
function save(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private browsing: the session lasts as long as the page */
  }
}

export const savedHost = (): HostIdentity | null => load<HostIdentity>(HOST_KEY);
export const savedPlayer = (): PlayerIdentity | null => load<PlayerIdentity>(PLAYER_KEY);

export const online = $state<{
  game: GameState | null;
  connected: boolean;
  /** Server clock minus this device's clock, to show the betting timer right. */
  offset: number;
  /** Why the game is gone (removed from it, or the game no longer exists). */
  gone: Msg | null;
}>({ game: null, connected: false, offset: 0, gone: null });

let socket: Sock | null = null;
let identity: HostIdentity | PlayerIdentity | null = null;

function reauth(): void {
  if (!socket || !identity) return;
  const lost = (res: { error: Msg } | { ok: true }): void => {
    if (!('error' in res)) return;
    online.gone = res.error;
    online.game = null;
    save(identity?.role === 'host' ? HOST_KEY : PLAYER_KEY, null);
    identity = null;
  };
  if (identity.role === 'host') socket.emit('host:reclaim', { code: identity.code, hostKey: identity.hostKey }, lost);
  else socket.emit('player:rejoin', { code: identity.code, playerId: identity.playerId }, lost);
}

function connect(): Sock {
  if (socket) return socket;
  socket = io({ transports: ['websocket', 'polling'] });
  socket.on('connect', () => {
    online.connected = true;
    reauth();
  });
  socket.on('disconnect', () => {
    online.connected = false;
  });
  socket.on('state:update', (state) => {
    online.offset = state.now - Date.now();
    online.game = state;
  });
  socket.on('toast', (p) => toast(p.type, msg(p, p.type === 'error' ? 'err' : 'toast')));
  socket.on('gone', (m) => {
    online.gone = m;
    online.game = null;
    save(PLAYER_KEY, null);
    identity = null;
  });
  return socket;
}

// --- Host ------------------------------------------------------------------

export function createGame(): Promise<string> {
  const s = connect();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject({ code: 'noConnection' } satisfies Msg), 8000);
    s.emit('host:create', (res) => {
      clearTimeout(timeout);
      if ('error' in res) return reject(res.error);
      identity = { role: 'host', code: res.code, hostKey: res.hostKey };
      save(HOST_KEY, identity);
      online.gone = null;
      resolve(res.code);
    });
  });
}

/** Takes the host screen back after a reload. False when this device does not hold the key. */
export function resumeHost(code: string): boolean {
  const saved = savedHost();
  if (!saved || saved.code !== code) return false;
  identity = saved;
  online.gone = null;
  const s = connect();
  if (s.connected) reauth();
  return true;
}

export function forgetHost(): void {
  save(HOST_KEY, null);
  if (identity?.role === 'host') identity = null;
  online.game = null;
}

export const hostApi: HostApi = {
  updateSettings: (settings) => socket?.emit('host:updateSettings', { settings }),
  setChallenges: (challenges) => socket?.emit('host:setChallenges', { challenges }),
  startRound: (opts) => socket?.emit('host:startRound', opts),
  cancelRound: () => socket?.emit('host:cancelRound'),
  forceReveal: () => socket?.emit('host:forceReveal'),
  pickWinner: (outcomeId) => socket?.emit('host:pickWinner', { outcomeId }),
  kick: (playerId) => socket?.emit('host:kickPlayer', { playerId }),
  rebuy: (playerId) => socket?.emit('host:rebuyPlayer', { playerId }),
  endGame: () => socket?.emit('host:endGame'),
  restart: () => socket?.emit('host:restart'),
  gift: () => socket?.emit('host:gift'),
  openLongBet: (opts) => socket?.emit('host:openLongBet', opts),
  resolveLongBet: (id, optionId) => socket?.emit('host:resolveLongBet', { id, optionId }),
  cancelLongBet: (id) => socket?.emit('host:cancelLongBet', { id }),
};

// --- Player ----------------------------------------------------------------

export function joinGame(code: string, name: string): Promise<void> {
  const s = connect();
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject({ code: 'noConnection' } satisfies Msg), 8000);
    s.emit('player:join', { code: code.toUpperCase(), name }, (res) => {
      clearTimeout(timeout);
      if ('error' in res) return reject(res.error);
      identity = { role: 'player', ...res };
      save(PLAYER_KEY, identity);
      online.gone = null;
      resolve();
    });
  });
}

/** Comes back as the player this device already was in that game. */
export function resumePlayer(code: string): boolean {
  const saved = savedPlayer();
  if (!saved || saved.code !== code) return false;
  identity = saved;
  online.gone = null;
  const s = connect();
  if (s.connected) reauth();
  return true;
}

export function leaveGame(): void {
  save(PLAYER_KEY, null);
  identity = null;
  online.game = null;
  socket?.disconnect();
  socket = null;
  online.connected = false;
}

export const placeBet = (amount: number, outcomeId: string, joker: boolean): void => {
  socket?.emit('player:placeBet', { amount, outcomeId, joker });
};
export const skipBet = (): void => {
  socket?.emit('player:skip');
};
export const placeLongBet = (id: string, optionId: string, amount: number): void => {
  socket?.emit('player:placeLongBet', { id, optionId, amount });
};
