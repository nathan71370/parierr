import assert from 'node:assert/strict';
import { test } from 'node:test';
import { computeAwards, computeOdds, emptyStats, pickActors, resolveBets, validateBet } from './logic.ts';
import {
  addPlayer, cancelRound, createGame, endGame, exportGames, giveGift, importGames, kickPlayer, pickWinner, placeBet,
  rebuyPlayer, restartGame, serialize, skipBet, stageSize, startRound, updateSettings, handleDisconnect, type Game,
} from './store.ts';

function gameWith(names: string[]): { game: Game; ids: Record<string, string> } {
  const game = createGame('host', 'key', new Date(2026, 5, 1));
  const ids: Record<string, string> = {};
  for (const n of names) ids[n] = addPlayer(game, n, `s-${n}`).player!.id;
  return { game, ids };
}

test('bets: losing stakes are shared in proportion to winning stakes', () => {
  const bets = [
    { playerId: 'a', outcomeId: 'x', amount: 10, joker: false },
    { playerId: 'b', outcomeId: 'x', amount: 30, joker: false },
    { playerId: 'c', outcomeId: 'y', amount: 40, joker: false },
  ];
  const r = resolveBets(bets, 'x', 0);
  assert.deepEqual(r.deltas, { a: 10, b: 30, c: -40 });
  assert.equal(r.pot, 40);
});

test('bets: house floor and joker', () => {
  const bets = [
    { playerId: 'a', outcomeId: 'x', amount: 50, joker: false },
    { playerId: 'b', outcomeId: 'x', amount: 50, joker: true },
  ];
  const r = resolveBets(bets, 'x', 20);
  assert.deepEqual(r.deltas, { a: 10, b: 20 });
});

test('bets: nobody on the winner means a refund', () => {
  const r = resolveBets([{ playerId: 'a', outcomeId: 'y', amount: 50, joker: false }], 'x', 20);
  assert.equal(r.refunded, true);
  assert.deepEqual(r.deltas, { a: 0 });
});

test('odds and bet limits', () => {
  const o = computeOdds([{ playerId: 'a', outcomeId: 'x', amount: 10, joker: false }, { playerId: 'b', outcomeId: 'y', amount: 30, joker: false }], ['x', 'y', 'z']);
  assert.equal(o.odds.x, 4);
  assert.equal(o.odds.z, null);
  assert.deepEqual(validateBet(3, 10, 5, 50), { ok: true, amount: 3, forcedAllIn: true });
  assert.equal(validateBet(100, 60, 5, 50).reason, 'max');
  assert.equal(validateBet(100, 2, 5, 50).reason, 'min');
});

test('actors: broke players first, previous cast last', () => {
  const players = ['a', 'b', 'c', 'd'].map((id) => ({ id, balance: id === 'd' ? 0 : 100, connected: true, actorRounds: 0 }));
  for (let i = 0; i < 20; i++) {
    const picked = pickActors(players, 2, ['a', 'b']);
    assert.ok(picked.includes('d'));
    assert.ok(picked.includes('c'));
  }
  assert.equal(pickActors(players.map((p) => ({ ...p, connected: p.id !== 'd' })), 4).length, 3);
});

test('stage size keeps at least one bettor', () => {
  assert.equal(stageSize('versus', 4, 3), 2);
  assert.equal(stageSize('versus', 2, 2), 0);
  assert.equal(stageSize('solo', 1, 2), 1);
  assert.equal(stageSize('teams', 4, 4), 2);
  assert.equal(stageSize('teams', 4, 5), 4);
  assert.equal(stageSize('teams', 4, 2), 0);
});

test('a versus round from start to history', () => {
  const { game, ids } = gameWith(['Ana', 'Bob', 'Cid', 'Dan']);
  const r = startRound(game, { mode: 'custom', question: 'Race', actorIds: [ids.Ana, ids.Bob] });
  assert.equal(r.error, undefined);
  assert.equal(serialize(game, ids.Cid).round!.odds, null);
  assert.equal(placeBet(game, ids.Ana, 10, ids.Bob).error!.code, 'actorNoBet');
  assert.equal(placeBet(game, ids.Cid, 20, ids.Ana, true).error, undefined);
  assert.equal(game.round!.status, 'betting');
  assert.equal(placeBet(game, ids.Dan, 40, ids.Bob).error, undefined);
  assert.equal(game.round!.status, 'revealed');
  assert.equal(pickWinner(game, ids.Ana).error, undefined);
  const s = serialize(game, ids.Cid);
  // Cid wins Dan's 40, doubled by the joker; Ana gets the stage reward.
  assert.equal(s.you!.balance, 180);
  assert.equal(s.you!.jokers, 1);
  assert.equal(s.players.find((p) => p.name === 'Dan')!.balance, 60);
  assert.equal(s.players.find((p) => p.name === 'Ana')!.balance, 150);
  assert.equal(s.history[0].winner.names[0], 'Ana');
  assert.equal(s.round!.deltas![ids.Cid], 80);
});

test('a solo round: success or failure', () => {
  const { game, ids } = gameWith(['Ana', 'Bob']);
  assert.equal(startRound(game, { mode: 'custom', question: 'Flip', kind: 'solo' }).error, undefined);
  const actor = game.round!.actorIds[0];
  const bettor = actor === ids.Ana ? ids.Bob : ids.Ana;
  assert.deepEqual(game.round!.outcomes.map((o) => o.id), ['yes', 'no']);
  placeBet(game, bettor, 50, 'no');
  pickWinner(game, 'no');
  // Alone on the winning side: the house floor (20 %) pays, the actor gets nothing.
  assert.equal(game.players.find((p) => p.id === bettor)!.balance, 110);
  assert.equal(game.players.find((p) => p.id === actor)!.balance, 100);
});

test('a team round shares the reward', () => {
  const { game, ids } = gameWith(['A', 'B', 'C', 'D', 'E']);
  assert.equal(startRound(game, { mode: 'custom', question: 'Tug', kind: 'teams', actorIds: [ids.A, ids.B, ids.C, ids.D] }).error, undefined);
  assert.deepEqual(game.round!.outcomes, [{ id: 'A', playerIds: [ids.A, ids.B] }, { id: 'B', playerIds: [ids.C, ids.D] }]);
  skipBet(game, ids.E);
  assert.equal(game.round!.status, 'revealed');
  pickWinner(game, 'B');
  assert.equal(game.players.find((p) => p.id === ids.C)!.balance, 125);
});

test('going broke draws a forfeit, the stage or the host gives chips back', () => {
  const { game, ids } = gameWith(['Ana', 'Bob', 'Cid', 'Dan']);
  updateSettings(game, { maxBet: 100, drinks: false });
  startRound(game, { mode: 'custom', question: 'Q', actorIds: [ids.Ana, ids.Bob] });
  placeBet(game, ids.Cid, 100, ids.Ana);
  placeBet(game, ids.Dan, 10, ids.Bob);
  pickWinner(game, ids.Bob);
  const cid = serialize(game, ids.Cid).you!;
  assert.equal(cid.state, 'broke');
  assert.notEqual(cid.forfeit, null);
  assert.equal(startRound(game, { mode: 'custom', question: 'Q2', actorIds: [ids.Ana, ids.Bob, ids.Dan] }).error!.code, 'noBettor');
  assert.equal(rebuyPlayer(game, ids.Cid).amount, 100);
  assert.equal(serialize(game, ids.Cid).you!.forfeit, null);
});

test('random draw respects categories and does not repeat', () => {
  const { game } = gameWith(['A', 'B', 'C', 'D', 'E', 'F']);
  updateSettings(game, { categories: ['party'] });
  const seen = new Set<string>();
  const total = game.challenges.filter((c) => c.category === 'party').length;
  for (let i = 0; i < total; i++) {
    assert.equal(startRound(game, { mode: 'random' }).error, undefined);
    const id = game.round!.challengeId!;
    assert.equal(game.challenges.find((c) => c.id === id)!.category, 'party');
    assert.ok(!seen.has(id));
    seen.add(id);
    pickWinner(game, game.round!.outcomes[0].id);
  }
  assert.equal(startRound(game, { mode: 'random' }).error, undefined);
});

test('cancel gives the joker back, late join and name takeover work', () => {
  const { game, ids } = gameWith(['Ana', 'Bob', 'Cid']);
  startRound(game, { mode: 'custom', question: 'Q', actorIds: [ids.Ana, ids.Bob] });
  assert.equal(addPlayer(game, 'Dan', 's-dan').error, undefined);
  placeBet(game, ids.Cid, 10, ids.Ana, true);
  assert.equal(game.round!.status, 'betting');
  cancelRound(game);
  assert.equal(game.round, null);
  assert.equal(game.players.find((p) => p.id === ids.Cid)!.jokers, 2);
  assert.equal(addPlayer(game, 'ana', 'other').error!.code, 'nameTaken');
  handleDisconnect('s-Ana');
  assert.equal(addPlayer(game, 'ana', 'other').player!.id, ids.Ana);
});

test('a sleeping phone does not block the round, kicking an actor cancels it', () => {
  const { game, ids } = gameWith(['Ana', 'Bob', 'Cid', 'Dan']);
  startRound(game, { mode: 'custom', question: 'Q', actorIds: [ids.Ana, ids.Bob] });
  placeBet(game, ids.Cid, 10, ids.Ana);
  handleDisconnect('s-Dan');
  assert.equal(game.round!.status, 'revealed');
  kickPlayer(game, ids.Ana);
  assert.equal(game.round, null);
});

test('gift, end, awards, restart, save and load', () => {
  const { game, ids } = gameWith(['Ana', 'Bob', 'Cid']);
  startRound(game, { mode: 'custom', question: 'Q', actorIds: [ids.Ana, ids.Bob] });
  placeBet(game, ids.Cid, 50, ids.Ana);
  pickWinner(game, ids.Ana);
  assert.equal(giveGift(game).amount, 50);
  assert.equal(giveGift(game).error!.code, 'giftGiven');
  endGame(game);
  const s = serialize(game);
  assert.equal(s.status, 'ended');
  assert.ok(s.awards!.some((a) => a.id === 'star' && a.player === 'Ana'));
  const copy = JSON.parse(JSON.stringify(exportGames().filter((g) => g.code === game.code)));
  assert.equal(importGames(copy), 1);
  restartGame(game);
  assert.equal(serialize(game).status, 'lobby');
  assert.equal(computeAwards([{ name: 'x', stats: emptyStats() }]).length, 0);
});
