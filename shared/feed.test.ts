import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gameFeed } from './feed.ts';
import {
  addPlayer, createGame, endGame, openLongBet, pickWinner, placeBet, placeLongBet, resolveLongBet, serialize, skipBet, startRound,
} from './store.ts';

test('the feed tells the rounds in order, with the biggest gain of each', () => {
  const game = createGame('host', 'key', new Date(2026, 5, 1));
  const ids: Record<string, string> = {};
  for (const n of ['Ana', 'Bob', 'Cid', 'Dan']) ids[n] = addPlayer(game, n, `s-${n}`).player!.id;

  const early = openLongBet(game, { question: 'Early?', kind: 'yesno' }).id!;
  placeLongBet(game, ids.Ana, early, 'yes', 10);
  resolveLongBet(game, early, 'no');
  const late = openLongBet(game, { question: 'Who sleeps first?', kind: 'players' }).id!;
  placeLongBet(game, ids.Cid, late, 'o1', 20);
  placeLongBet(game, ids.Dan, late, 'o2', 20);

  startRound(game, { mode: 'custom', question: 'Race', actorIds: [ids.Ana, ids.Bob] });
  placeBet(game, ids.Cid, 20, ids.Ana, true);
  placeBet(game, ids.Dan, 40, ids.Bob);
  pickWinner(game, ids.Ana);
  resolveLongBet(game, late, 'o2');

  startRound(game, { mode: 'custom', question: 'Flip', kind: 'solo', actorIds: [ids.Cid] });
  placeBet(game, ids.Ana, 10, 'yes');
  skipBet(game, ids.Bob);
  skipBet(game, ids.Dan);
  pickWinner(game, 'no');
  endGame(game);

  const s = serialize(game);
  const feed = gameFeed(s.history, s.longBets);
  assert.deepEqual(feed.map((e) => (e.type === 'round' ? `r${e.number}` : e.question)), ['Early?', 'r1', 'Who sleeps first?', 'r2']);

  const [first, r1, long, r2] = feed;
  assert.ok(first.type === 'long' && first.refunded && first.top === null && first.answer!.id === 'no');
  assert.ok(r1.type === 'round');
  assert.deepEqual(r1.actors, ['Ana', 'Bob']);
  assert.deepEqual(r1.winner.names, ['Ana']);
  // Cid took Dan's 40, doubled by the joker.
  assert.deepEqual(r1.top, { player: 'Cid', gain: 80 });
  assert.equal(r1.bets, 2);
  assert.ok(long.type === 'long');
  assert.equal(long.answer!.label, 'Bob');
  assert.deepEqual(long.top, { player: 'Dan', gain: 20 });
  // Nobody had bet on a failure: stakes given back, no gain to tell.
  assert.ok(r2.type === 'round' && r2.refunded && r2.top === null && r2.winner.id === 'no');
});

test('the feed of a game with no round is empty, and old saves still read', () => {
  assert.deepEqual(gameFeed([], []), []);
  const game = createGame('host', 'key', new Date(2026, 5, 1));
  const a = addPlayer(game, 'Ana').player!.id;
  addPlayer(game, 'Bob');
  const id = openLongBet(game, { question: 'Q', kind: 'yesno' }).id!;
  placeLongBet(game, a, id, 'yes', 10);
  resolveLongBet(game, id, 'yes');
  const view = serialize(game).longBets.map((b) => ({ ...b, settledAfter: undefined }));
  assert.equal(gameFeed([], view).length, 1);
});
