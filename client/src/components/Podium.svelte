<script lang="ts">
  // The end of the game: the podium, the full ranking and the trophies, and a picture of it all to share.
  import { Share2 } from '@lucide/svelte';
  import type { GameState } from '../../../shared/types.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { sharePodium } from '../lib/share-image.ts';
  import { toast } from '../lib/toasts.svelte.ts';
  import Avatar from './Avatar.svelte';
  import Burst from './Burst.svelte';
  import Chips from './Chips.svelte';

  let { game, youId = null }: { game: GameState; youId?: string | null } = $props();
  const ranked = $derived([...game.players].sort((a, b) => b.balance - a.balance));
  const top = $derived(ranked.slice(0, 3));
  // Second, first, third: the winner stands in the middle.
  const steps = $derived([top[1], top[0], top[2]].map((p, i) => ({ p, place: [2, 1, 3][i] })).filter((x) => x.p));
  const icons: Record<string, string> = { oracle: '🔮', highRoller: '💸', star: '🌟', jackpot: '🎰', onFire: '🔥', broke: '🪙' };

  let sharing = $state(false);
  async function share(): Promise<void> {
    if (sharing) return;
    sharing = true;
    try {
      if ((await sharePodium(game)) === 'saved') toast('good', t('shareSaved'));
    } catch {
      toast('error', t('shareFailed'));
    } finally {
      sharing = false;
    }
  }
</script>

<section class="podium-page">
  <Burst seconds={5} />
  <p class="eyebrow">{t('ended')}</p>
  <h2 class="podium-title">{t('podium')}</h2>
  <div class="podium">
    {#each steps as { p, place } (p.id)}
      <div class="podium-step" data-place={place}>
        <Avatar name={p.name} large />
        <b>{p.name}</b>
        <Chips value={p.balance} />
        <div class="podium-block">{place}</div>
      </div>
    {/each}
  </div>

  {#if ranked.length > 3}
    <ol class="ranking">
      {#each ranked.slice(3) as p, i (p.id)}
        <li class:me={p.id === youId}><span class="rank">{i + 4}</span><Avatar name={p.name} /><span class="rank-name">{p.name}</span><Chips value={p.balance} /></li>
      {/each}
    </ol>
  {/if}

  {#if game.awards?.length}
    <h3 class="section-title">{t('awards')}</h3>
    <ul class="awards">
      {#each game.awards as a (a.id)}
        <li class="surface-block award">
          <span class="award-icon">{icons[a.id]}</span>
          <div><b>{t(`award.${a.id}`)}</b><span class="award-who">{a.player}</span><small class="muted">{t(`award.${a.id}.sub`, { n: a.value })}</small></div>
        </li>
      {/each}
    </ul>
  {/if}

  <div class="share-row">
    <button class="btn btn-quiet btn-big" type="button" disabled={sharing} onclick={share}><Share2 size={18} /> {t('share')}</button>
    <small class="muted">{t('shareSub')}</small>
  </div>
</section>
