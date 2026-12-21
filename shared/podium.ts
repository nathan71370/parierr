// The end-of-game ranking as plain data: what the podium screen and the shared image show.
export interface Ranked {
  id: string;
  name: string;
  balance: number;
  place: number;
}

export interface PodiumCard {
  /** Second, first, third: the winner stands in the middle. */
  steps: Ranked[];
  /** Everybody below the podium that fits. */
  rest: Ranked[];
  /** Players left out because the list is too long. */
  more: number;
}

export function rankPlayers(players: { id: string; name: string; balance: number }[]): Ranked[] {
  return [...players].sort((a, b) => b.balance - a.balance).map((p, i) => ({ id: p.id, name: p.name, balance: p.balance, place: i + 1 }));
}

export function podiumCard(players: { id: string; name: string; balance: number }[], maxRest = 9): PodiumCard {
  const ranked = rankPlayers(players);
  const top = ranked.slice(0, 3);
  const below = ranked.slice(3);
  const rest = below.length > maxRest ? below.slice(0, maxRest - 1) : below;
  return { steps: [top[1], top[0], top[2]].filter(Boolean), rest, more: below.length - rest.length };
}
