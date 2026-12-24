// Turns Socket.io events into operations on the store, then sends every participant their own
// view of the game. The host is whoever created the game (or holds its key): host events are
// refused from any other socket.
import { randomBytes } from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  allGames, cancelLongBet, cancelRound, createGame, openLongBet, placeLongBet, resolveLongBet, endGame, forceReveal, getGame, giveGift, handleDisconnect, joinGame, kickPlayer,
  pickWinner, placeBet, rebuyPlayer, rejoinGame, restartGame, serialize, setChallenges, skipBet, startRound, updateSettings,
  type Game,
} from '../../shared/store.ts';
import type { ClientToServerEvents, Msg, ServerToClientEvents, SocketData } from '../../shared/types.ts';
import { saveSoon } from './persist.ts';

type IO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type Sock = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const MAX_GAMES = 500;

export function registerSocketHandlers(io: IO): void {
  const timers = new Map<string, { roundId: string; timeout: ReturnType<typeof setTimeout> }>();

  function clearTimer(code: string): void {
    const t = timers.get(code);
    if (t) clearTimeout(t.timeout);
    timers.delete(code);
  }

  // Keeps one timeout per game in step with its round: bets close on their own when time is up.
  function syncTimer(game: Game): void {
    const round = game.round;
    if (!round || round.status !== 'betting' || !round.bettingEndsAt) return clearTimer(game.code);
    if (timers.get(game.code)?.roundId === round.id) return;
    clearTimer(game.code);
    const timeout = setTimeout(() => {
      timers.delete(game.code);
      const g = getGame(game.code);
      if (!g?.round || g.round.id !== round.id || g.round.status !== 'betting') return;
      forceReveal(g);
      broadcast(g);
    }, Math.max(0, round.bettingEndsAt - Date.now()));
    timers.set(game.code, { roundId: round.id, timeout });
  }

  function broadcast(game: Game): void {
    syncTimer(game);
    saveSoon();
    if (game.hostSocketId) io.to(game.hostSocketId).emit('state:update', serialize(game, null));
    for (const p of game.players) {
      if (p.connected) io.to(p.socketId).emit('state:update', serialize(game, p.id));
    }
  }

  // Games restored from disk may have a betting timer to pick up again.
  for (const game of allGames()) syncTimer(game);

  io.on('connection', (socket: Sock) => {
    const fail = (error: Msg): void => {
      socket.emit('toast', { type: 'error', ...error });
    };
    /** The game this socket hosts, or nothing. */
    const hosted = (): Game | undefined => {
      if (socket.data.role !== 'host') return undefined;
      const game = getGame(socket.data.code);
      return game && game.hostSocketId === socket.id ? game : undefined;
    };
    /** The game this socket plays in. */
    const played = (): Game | undefined => (socket.data.role === 'player' ? getGame(socket.data.code) : undefined);

    // --- Host ---------------------------------------------------------------

    socket.on('host:create', (ack) => {
      if (typeof ack !== 'function') return;
      if (allGames().length >= MAX_GAMES) return ack({ error: { code: 'busy' } });
      const game = createGame(socket.id, randomBytes(18).toString('base64url'));
      socket.data.role = 'host';
      socket.data.code = game.code;
      ack({ code: game.code, hostKey: game.hostKey });
      broadcast(game);
    });

    socket.on('host:reclaim', (p, ack) => {
      if (typeof ack !== 'function') return;
      const game = getGame(p?.code);
      if (!game || game.hostKey !== p?.hostKey) return ack({ error: { code: 'gameNotFound' } });
      game.hostSocketId = socket.id;
      socket.data.role = 'host';
      socket.data.code = game.code;
      ack({ ok: true });
      broadcast(game);
    });

    socket.on('host:updateSettings', (p) => {
      const game = hosted();
      if (!game) return;
      updateSettings(game, p?.settings || {});
      broadcast(game);
    });

    socket.on('host:setChallenges', (p) => {
      const game = hosted();
      if (!game) return;
      setChallenges(game, p?.challenges);
      broadcast(game);
    });

    socket.on('host:startRound', (opts) => {
      const game = hosted();
      if (!game) return;
      const res = startRound(game, opts || { mode: 'random' });
      if (res.error) return fail(res.error);
      for (const r of res.rebought || []) {
        const player = game.players.find((x) => x.id === r.id);
        if (player) io.to(player.socketId).emit('toast', { type: 'good', code: 'rebought', params: { n: r.amount } });
      }
      broadcast(game);
    });

    const hostAction = (run: (game: Game) => { error?: Msg }) => (): void => {
      const game = hosted();
      if (!game) return;
      const res = run(game);
      if (res.error) return fail(res.error);
      broadcast(game);
    };
    socket.on('host:cancelRound', hostAction(cancelRound));
    socket.on('host:forceReveal', hostAction(forceReveal));
    socket.on('host:endGame', hostAction(endGame));
    socket.on('host:restart', hostAction((game) => (restartGame(game), {})));

    socket.on('host:pickWinner', (p) => {
      const game = hosted();
      if (!game) return;
      const res = pickWinner(game, String(p?.outcomeId));
      if (res.error) return fail(res.error);
      broadcast(game);
    });

    socket.on('host:kickPlayer', (p) => {
      const game = hosted();
      if (!game) return;
      const target = game.players.find((x) => x.id === p?.playerId);
      const res = kickPlayer(game, String(p?.playerId));
      if (res.error) return fail(res.error);
      if (target) io.to(target.socketId).emit('gone', { code: 'kicked' });
      broadcast(game);
    });

    socket.on('host:rebuyPlayer', (p) => {
      const game = hosted();
      if (!game) return;
      const res = rebuyPlayer(game, String(p?.playerId));
      if (res.error) return fail(res.error);
      const target = game.players.find((x) => x.id === p.playerId);
      if (target) io.to(target.socketId).emit('toast', { type: 'good', code: 'rebought', params: { n: res.amount ?? 0 } });
      broadcast(game);
    });

    socket.on('host:gift', () => {
      const game = hosted();
      if (!game || !game.settings.countdown) return;
      const res = giveGift(game);
      if (res.error) return; // already given: nothing to say
      for (const player of game.players) {
        io.to(player.socketId).emit('toast', { type: 'good', code: 'gift', params: { n: res.amount ?? 0 } });
      }
      broadcast(game);
    });

    // Bets of the night.
    socket.on('host:openLongBet', (p) => {
      const game = hosted();
      if (!game) return;
      const res = openLongBet(game, { question: p?.question, kind: p?.kind, options: p?.options });
      if (res.error) return fail(res.error);
      broadcast(game);
    });

    socket.on('host:resolveLongBet', (p) => {
      const game = hosted();
      if (!game) return;
      const res = resolveLongBet(game, String(p?.id), String(p?.optionId));
      if (res.error) return fail(res.error);
      broadcast(game);
    });

    socket.on('host:cancelLongBet', (p) => {
      const game = hosted();
      if (!game) return;
      const res = cancelLongBet(game, String(p?.id));
      if (res.error) return fail(res.error);
      broadcast(game);
    });

    // --- Player -------------------------------------------------------------

    socket.on('player:join', (p, ack) => {
      if (typeof ack !== 'function') return;
      const res = joinGame(String(p?.code || ''), String(p?.name || ''), socket.id);
      if (res.error || !res.game || !res.player) return ack({ error: res.error || { code: 'gameNotFound' } });
      socket.data.role = 'player';
      socket.data.code = res.game.code;
      socket.data.playerId = res.player.id;
      ack({ code: res.game.code, playerId: res.player.id, name: res.player.name });
      broadcast(res.game);
    });

    socket.on('player:rejoin', (p, ack) => {
      if (typeof ack !== 'function') return;
      const res = rejoinGame(String(p?.code || ''), String(p?.playerId || ''), socket.id);
      if (res.error || !res.game || !res.player) return ack({ error: res.error || { code: 'gameNotFound' } });
      socket.data.role = 'player';
      socket.data.code = res.game.code;
      socket.data.playerId = res.player.id;
      ack({ ok: true });
      broadcast(res.game);
    });

    socket.on('player:placeBet', (p) => {
      const game = played();
      if (!game) return;
      const res = placeBet(game, socket.data.playerId, Number(p?.amount), String(p?.outcomeId), !!p?.joker);
      if (res.error) return fail(res.error);
      if (res.forcedAllIn) socket.emit('toast', { type: 'info', code: 'forcedAllIn' });
      broadcast(game);
    });

    socket.on('player:skip', () => {
      const game = played();
      if (!game) return;
      const res = skipBet(game, socket.data.playerId);
      if (res.error) return fail(res.error);
      broadcast(game);
    });

    socket.on('player:placeLongBet', (p) => {
      const game = played();
      if (!game) return;
      const res = placeLongBet(game, socket.data.playerId, String(p?.id), String(p?.optionId), Number(p?.amount));
      if (res.error) return fail(res.error);
      broadcast(game);
    });

    socket.on('disconnect', () => {
      for (const game of handleDisconnect(socket.id)) broadcast(game);
    });
  });
}
