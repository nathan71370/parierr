import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanKept, keptToText, MAX_KEPT, mergeKept, missingKept, parseKeptText, removeKept } from './kept.ts';
import { addPlayer, createGame, setChallenges } from './store.ts';

test('kept: an entry is cleaned like a library challenge', () => {
  assert.equal(cleanKept({ label: '   ' }), null);
  assert.deepEqual(cleanKept({ label: '  Le  roi du silence ' }), { label: 'Le roi du silence', kind: 'versus', players: 2 });
  assert.deepEqual(cleanKept({ label: 'x', kind: 'solo', players: 5 }), { label: 'x', kind: 'solo', players: 1 });
  assert.deepEqual(cleanKept({ label: 'x', kind: 'teams', players: 5 }), { label: 'x', kind: 'teams', players: 4 });
  assert.deepEqual(cleanKept({ label: 'x', kind: 'teams' }), { label: 'x', kind: 'teams', players: 4 });
  assert.equal(cleanKept({ label: 'a'.repeat(300) })!.label.length, 120);
});

test('kept: the same text is kept once, the newest wins, and the list is capped', () => {
  const list = mergeKept([{ label: 'Blind test', kind: 'versus', players: 2 }], [{ label: 'blind TEST', kind: 'versus', players: 3 }, { label: '' }]);
  assert.deepEqual(list, [{ label: 'blind TEST', kind: 'versus', players: 3 }]);
  const many = mergeKept([], Array.from({ length: MAX_KEPT + 10 }, (_, i) => ({ label: `c${i}` })));
  assert.equal(many.length, MAX_KEPT);
  assert.equal(many.at(-1)!.label, `c${MAX_KEPT + 9}`);
  assert.deepEqual(removeKept(list, ' BLIND test '), []);
});

test('kept: text round trip', () => {
  const list = [
    { label: 'Le roi du silence', kind: 'versus' as const, players: 2 },
    { label: 'Chaise musicale', kind: 'versus' as const, players: 5 },
    { label: 'Gober un flan', kind: 'solo' as const, players: 1 },
    { label: 'Relais de cuillères', kind: 'teams' as const, players: 6 },
  ];
  const text = keptToText(list);
  assert.equal(text, 'Le roi du silence\nChaise musicale | versus 5\nGober un flan | solo\nRelais de cuillères | teams 6');
  assert.deepEqual(parseKeptText(text), list);
});

test('kept: a pasted list drops bullets, numbers, empty lines and doubles', () => {
  const list = parseKeptText('- Premier défi\n\n2. Deuxième défi | équipes\n* premier défi\n• Seul | Solo\nPrix | 12 euros\n3) 100 m');
  assert.deepEqual(list, [
    { label: 'Deuxième défi', kind: 'teams', players: 4 },
    { label: 'premier défi', kind: 'versus', players: 2 },
    { label: 'Seul', kind: 'solo', players: 1 },
    { label: 'Prix | 12 euros', kind: 'versus', players: 2 },
    { label: '100 m', kind: 'versus', players: 2 },
  ]);
});

test('kept: only what the library misses is added to a new game', () => {
  const game = createGame('host', 'key');
  addPlayer(game, 'Ana', 's1');
  const kept = [
    { label: 'Bras de fer', kind: 'versus' as const, players: 2 },
    { label: 'Le roi du silence', kind: 'versus' as const, players: 3 },
  ];
  const missing = missingKept(kept, game.challenges);
  assert.deepEqual(missing.map((c) => c.label), ['Le roi du silence']);
  const before = game.challenges.length;
  setChallenges(game, [...game.challenges, ...missing]);
  assert.equal(game.challenges.length, before + 1);
  const added = game.challenges.at(-1)!;
  assert.equal(added.category, 'custom');
  assert.ok(added.id);
  assert.deepEqual(missingKept(kept, game.challenges), []);
});
