import assert from 'node:assert/strict';
import { test } from 'node:test';
import { podiumCard, rankPlayers } from './podium.ts';

const players = (balances: number[]): { id: string; name: string; balance: number }[] =>
  balances.map((balance, i) => ({ id: `p${i}`, name: `P${i}`, balance }));

test('podium: players are ranked by chips, the winner in the middle', () => {
  const card = podiumCard(players([50, 300, 120, 80, 0]));
  assert.deepEqual(card.steps.map((p) => [p.name, p.place]), [['P2', 2], ['P1', 1], ['P3', 3]]);
  assert.deepEqual(card.rest.map((p) => [p.name, p.place]), [['P0', 4], ['P4', 5]]);
  assert.equal(card.more, 0);
});

test('podium: one or two players still make a podium', () => {
  assert.deepEqual(podiumCard(players([10])).steps.map((p) => p.place), [1]);
  assert.deepEqual(podiumCard(players([10, 20])).steps.map((p) => p.place), [2, 1]);
  assert.deepEqual(podiumCard([]).steps, []);
});

test('podium: a long list is cut, and says how many are left out', () => {
  const card = podiumCard(players(Array.from({ length: 20 }, (_, i) => 200 - i)), 9);
  assert.equal(card.rest.length, 8);
  assert.equal(card.more, 9);
  assert.equal(card.rest.at(-1)!.place, 11);
  const exact = podiumCard(players(Array.from({ length: 12 }, (_, i) => 200 - i)), 9);
  assert.equal(exact.rest.length, 9);
  assert.equal(exact.more, 0);
  assert.equal(rankPlayers(players([1, 3, 2]))[0].balance, 3);
});
