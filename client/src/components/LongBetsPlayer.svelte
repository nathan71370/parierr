<script lang="ts">
  // Bets of the night on a player's phone: stake between two challenges, then wait for the verdict.
  import type { GameState, YouView } from '../../../shared/types.ts';
  import { optionName, stakesLine, t } from '../lib/i18n.svelte.ts';
  import LongBetForm from './LongBetForm.svelte';

  let { game, you, onStake }: { game: GameState; you: YouView; onStake: (id: string, optionId: string, amount: number) => void } = $props();

  const open = $derived(game.longBets.filter((b) => b.status === 'open'));
  // Settled bets stay in sight for a while: the last three, newest first.
  const settled = $derived(game.longBets.filter((b) => b.status === 'resolved').reverse().slice(0, 3));
  const live = $derived(!!game.round && game.round.status !== 'resolved');
  let staking = $state<string | null>(null);
  $effect(() => {
    if (live) staking = null;
  });
</script>

{#if open.length || settled.length}
  <section class="long-bets">
    <h2 class="section-title">{t('long.title')}</h2>
    <ul class="long-list">
      {#each open as b (b.id)}
        <li class="surface-block long-card">
          <h3 class="long-question">{b.question}</h3>
          {#if staking === b.id && !b.mine && !live}
            <LongBetForm bet={b} player={you} settings={game.settings}
              onStake={(optionId, amount) => { onStake(b.id, optionId, amount); staking = null; }}
              onCancel={() => (staking = null)} />
          {:else}
            <p class="muted">{stakesLine(b)}</p>
            {#if b.mine}
              <p><b>{t('long.mine', { n: b.mine.amount, target: optionName(b.options.find((o) => o.id === b.mine?.optionId)) })}</b></p>
              <p class="muted">{t('long.waitingVerdict')}</p>
            {:else if live}
              <p class="muted">{t('long.afterRound')}</p>
            {:else}
              <button class="btn" type="button" onclick={() => (staking = b.id)}>{t('long.stake')}</button>
            {/if}
          {/if}
        </li>
      {/each}
      {#each settled as b (b.id)}
        <li class="surface-block long-card long-done" data-delta={Math.sign(b.mine?.delta ?? 0)}>
          <h3 class="long-question">{b.question}</h3>
          <p><b>{t('long.answer', { target: optionName(b.options.find((o) => o.id === b.winnerId)) })}</b></p>
          {#if b.mine}
            <p>
              {#if b.refunded}{t('long.refundedYou')}
              {:else if (b.mine.delta ?? 0) > 0}{t('long.won', { n: b.mine.delta ?? 0 })}
              {:else}{t('long.lost', { n: b.mine.amount })}{/if}
            </p>
          {:else if b.refunded}
            <p class="muted">{t('long.refunded')}</p>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
