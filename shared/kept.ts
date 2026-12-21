// The host's own challenges, kept on the host's device from one game to the next, and their
// plain-text form: one challenge per line, to copy to a friend or paste back as a list.
import type { Challenge, ChallengeKind } from './types.ts';

export interface KeptChallenge {
  label: string;
  kind: ChallengeKind;
  /** Players on stage: 1 for solo, an even number for teams. */
  players: number;
}

export const MAX_KEPT = 200;

const key = (label: string): string => label.trim().toLowerCase();

/** A clean entry, or null when there is no text. */
export function cleanKept(x: { label?: unknown; kind?: unknown; players?: unknown } | null | undefined): KeptChallenge | null {
  const label = String(x?.label ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!label) return null;
  const kind: ChallengeKind = x?.kind === 'solo' || x?.kind === 'teams' ? x.kind : 'versus';
  let players = Math.max(2, Math.min(12, Math.floor(Number(x?.players)) || (kind === 'teams' ? 4 : 2)));
  if (kind === 'solo') players = 1;
  if (kind === 'teams') players = Math.max(2, players - (players % 2));
  return { label, kind, players };
}

/** Adds entries to a list: the same text twice is kept once, the newest wins. */
export function mergeKept(list: KeptChallenge[], added: unknown[]): KeptChallenge[] {
  const out = new Map<string, KeptChallenge>();
  for (const x of [...list, ...added]) {
    const c = cleanKept(x as KeptChallenge);
    if (!c) continue;
    out.delete(key(c.label));
    out.set(key(c.label), c);
  }
  return [...out.values()].slice(-MAX_KEPT);
}

export function removeKept(list: KeptChallenge[], label: string): KeptChallenge[] {
  return list.filter((c) => key(c.label) !== key(label));
}

/** The kept challenges a game's library does not have yet, ready for `setChallenges`. */
export function missingKept(kept: KeptChallenge[], challenges: Challenge[]): Challenge[] {
  const have = new Set(challenges.map((c) => key(c.label)));
  return kept
    .filter((c) => !have.has(key(c.label)))
    .map((c) => ({ id: '', emoji: '🎯', category: 'custom', kind: c.kind, players: c.players, label: c.label }));
}

/** One line per challenge. The format is only written when it is not a two-player duel. */
export function keptToText(list: { label: string; kind: ChallengeKind; players: number }[]): string {
  return list
    .map((c) => {
      if (c.kind === 'solo') return `${c.label} | solo`;
      if (c.kind === 'teams') return `${c.label} | teams ${c.players}`;
      return c.players > 2 ? `${c.label} | versus ${c.players}` : c.label;
    })
    .join('\n');
}

const KIND_WORDS: Record<string, ChallengeKind> = {
  versus: 'versus', duel: 'versus', vs: 'versus',
  solo: 'solo',
  teams: 'teams', team: 'teams', equipes: 'teams', 'équipes': 'teams',
};

/** Reads a pasted list: one challenge per line, bullets and numbers are dropped. */
export function parseKeptText(text: string): KeptChallenge[] {
  const out: KeptChallenge[] = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    let line = raw.replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, '').trim();
    let kind: ChallengeKind = 'versus';
    let players: number | undefined;
    const m = /^(.*\S)\s*\|\s*([a-zàâçéèêëîïôûùüÿ]+)\s*(\d+)?\s*$/i.exec(line);
    if (m && KIND_WORDS[m[2].toLowerCase()]) {
      line = m[1];
      kind = KIND_WORDS[m[2].toLowerCase()];
      players = m[3] ? Number(m[3]) : undefined;
    }
    const c = cleanKept({ label: line, kind, players });
    if (c) out.push(c);
  }
  return mergeKept([], out);
}
