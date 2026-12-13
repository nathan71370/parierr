<script lang="ts">
  import type { HistoryEntry } from '../../../shared/types.ts';
  import { label, refName, t, winSentence } from '../lib/i18n.svelte.ts';

  let { history }: { history: HistoryEntry[] } = $props();
  const signed = (n: number): string => (n > 0 ? `+${n}` : String(n));
</script>

{#if history.length}
  <section>
    <h2 class="section-title">{t('history')}</h2>
    <ul class="history">
      {#each history as h (h.number)}
        <li class="history-row">
          <div class="history-head">
            <span class="history-n">{h.number}</span>
            <span class="history-label">{h.emoji} {label(h)}</span>
          </div>
          <p><b>{winSentence(h.winner)}</b>{h.reward ? ` · ${t('reward', { n: h.reward })}` : ''}</p>
          {#if h.refunded}
            <p class="muted">{t('refunded')}</p>
          {:else if h.bets.length === 0}
            <p class="muted">{t('noBets')}</p>
          {:else}
            <ul class="chips">
              {#each h.bets as b}
                <li class="chip history-bet" data-won={b.delta > 0}>{b.player} → {refName(b.target)} · {b.amount}{b.joker ? ' ×2' : ''} <strong>{signed(b.delta)}</strong></li>
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
{/if}
