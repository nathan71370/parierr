<script lang="ts">
  // Who is on stage for the round: the duel, the two teams, or the one player who tries.
  import type { PlayerView, RoundView } from '../../../shared/types.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import Avatar from './Avatar.svelte';

  let { round, players }: { round: RoundView; players: PlayerView[] } = $props();
  const name = (id: string): string => players.find((p) => p.id === id)?.name ?? '?';
  const isWinner = (ids: string[]): boolean => {
    if (round.status !== 'resolved') return false;
    const w = round.outcomes.find((o) => o.id === round.winnerId);
    return !!w && ids.some((id) => w.playerIds.includes(id));
  };
</script>

<div class="stage" data-kind={round.kind}>
  {#if round.kind === 'teams'}
    {#each round.outcomes as o, i (o.id)}
      {#if i > 0}<span class="versus">vs</span>{/if}
      <div class="stage-team" class:winner={round.winnerId === o.id}>
        <span class="outcome-tag">{t('team', { id: o.id })}</span>
        {#each o.playerIds as id (id)}
          <div class="stage-player"><Avatar name={name(id)} large /><span>{name(id)}</span></div>
        {/each}
      </div>
    {/each}
  {:else}
    {#each round.actorIds as id, i (id)}
      {#if i > 0}<span class="versus">vs</span>{/if}
      <div class="stage-player" class:winner={isWinner([id])}><Avatar name={name(id)} large /><span>{name(id)}</span></div>
    {/each}
  {/if}
</div>
