// The host's own challenges, kept on this device: written once, found again in the library of
// every game opened from here. Nothing is sent anywhere but into the host's own games.
import { mergeKept, removeKept, type KeptChallenge } from '../../../shared/kept.ts';

const KEY = 'parierr-kept';

function load(): KeptChallenge[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(saved) ? mergeKept([], saved) : [];
  } catch {
    return [];
  }
}

export const kept = $state<{ list: KeptChallenge[] }>({ list: load() });

function save(list: KeptChallenge[]): void {
  kept.list = list;
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or private browsing: kept for this visit only */
  }
}

export const keep = (...added: { label: string; kind: string; players: number }[]): void => save(mergeKept(kept.list, added));
export const forget = (label: string): void => save(removeKept(kept.list, label));
