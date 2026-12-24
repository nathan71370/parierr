<script lang="ts">
  // Under the podium: the evening told round by round, to live it again before starting over.
  import { Hourglass } from '@lucide/svelte';
  import { gameFeed } from '../../../shared/feed.ts';
  import type { GameState } from '../../../shared/types.ts';
  import { label, optionName, t, winSentence } from '../lib/i18n.svelte.ts';

  let { game }: { game: GameState } = $props();
  const feed = $derived(gameFeed(game.history, game.longBets));
</script>

{#if feed.length}
  <section class="feed-page">
    <h3 class="section-title">{t('feed.title')}</h3>
    <p class="muted">{t('feed.sub')}</p>
    <ol class="feed">
      {#each feed as e (e.type === 'round' ? `r${e.number}` : e.id)}
        <li class="feed-item" data-type={e.type}>
          {#if e.type === 'round'}
            <span class="feed-dot">{e.number}</span>
            <div class="feed-body">
              <span class="feed-kind">{t('round', { n: e.number })} · {t(`kind.${e.kind}`)}</span>
              <span class="feed-label">{e.emoji} {label(e)}</span>
              <p class="muted">{t('feed.stage', { names: e.actors.join(', ') })}</p>
              <p><b>{winSentence(e.winner)}</b>{e.reward ? ` · ${t('reward', { n: e.reward })}` : ''}</p>
              {#if e.top}
                <p>{t('feed.top', { name: e.top.player, n: e.top.gain })}</p>
              {:else}
                <p class="muted">{e.refunded ? t('refunded') : e.bets === 0 ? t('noBets') : ''}</p>
              {/if}
            </div>
          {:else}
            <span class="feed-dot"><Hourglass size={15} /></span>
            <div class="feed-body">
              <span class="feed-kind">{t('feed.long')}</span>
              <span class="feed-label">{e.question}</span>
              <p><b>{t('long.answer', { target: optionName(e.answer ?? undefined) })}</b></p>
              {#if e.top}
                <p>{t('feed.top', { name: e.top.player, n: e.top.gain })}</p>
              {:else}
                <p class="muted">{e.refunded ? t('long.refunded') : e.bets === 0 ? t('long.noStakes') : ''}</p>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ol>
  </section>
{/if}
