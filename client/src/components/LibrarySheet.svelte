<script lang="ts">
  // The challenge library in a side sheet: search, filter by family, tap one to play it.
  import { X } from '@lucide/svelte';
  import { stageSize } from '../../../shared/store.ts';
  import type { Category, Challenge } from '../../../shared/types.ts';
  import { label, t } from '../lib/i18n.svelte.ts';

  let { challenges, connected, onPick, onClose }: {
    challenges: Challenge[];
    connected: number;
    onPick: (c: Challenge) => void;
    onClose: () => void;
  } = $props();

  let query = $state('');
  let category = $state<Category | null>(null);
  const categories = $derived([...new Set(challenges.map((c) => c.category))]);
  const shown = $derived(
    challenges.filter((c) => (!category || c.category === category) && label(c).toLowerCase().includes(query.trim().toLowerCase())),
  );
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onClose()} />

<div class="sheet-wrap">
  <button class="sheet-scrim" type="button" aria-label={t('close')} onclick={onClose}></button>
  <div class="sheet" role="dialog" aria-modal="true" aria-label={t('library')}>
    <button class="sheet-close" type="button" aria-label={t('close')} onclick={onClose}><X size={18} /></button>
    <div class="sheet-head">
      <h2>{t('library')}</h2>
      <p class="muted">{t('libraryCount', { n: shown.length })}</p>
    </div>
    <div class="filters">
      <input class="search" type="search" bind:value={query} placeholder={t('search')} aria-label={t('search')} />
      <div class="chips">
        {#each categories as c (c)}
          <button class="chip" type="button" aria-pressed={category === c} onclick={() => (category = category === c ? null : c)}>{t(`cat.${c}`)}</button>
        {/each}
      </div>
    </div>
    <ul class="library">
      {#each shown as c (c.id)}
        {@const playable = stageSize(c.kind, c.players, connected) > 0}
        <li>
          <button class="library-row" type="button" disabled={!playable} onclick={() => onPick(c)}>
            <span class="library-emoji">{c.emoji}</span>
            <span class="library-label">{label(c)}</span>
            <span class="pill kind-pill">{t(`kind.${c.kind}`)}</span>
          </button>
        </li>
      {/each}
    </ul>
  </div>
</div>
