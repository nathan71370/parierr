<script lang="ts">
  // New Year's Eve: a countdown chip, the last ten seconds in full screen, then fireworks.
  // The host screen also asks the game for the midnight gift.
  import { clock } from '../lib/clock.svelte.ts';
  import { cue } from '../lib/feedback.svelte.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { route } from '../lib/router.svelte.ts';
  import Burst from './Burst.svelte';

  let { enabled, onMidnight }: { enabled: boolean; onMidnight?: () => void } = $props();

  // `?midnight=20` moves midnight to 20 seconds from now, to try the party out.
  const test = Number(route.query.get('midnight'));
  const loadedAt = Date.now();
  function nextMidnight(): number {
    if (test > 0) return loadedAt + test * 1000;
    const d = new Date(loadedAt);
    d.setHours(24, 0, 0, 0);
    return d.getTime();
  }
  const target = nextMidnight();
  const year = test > 0 ? new Date(loadedAt).getFullYear() + 1 : new Date(target + 1000).getFullYear();

  const left = $derived(Math.ceil((target - clock.now) / 1000));
  let celebrating = $state(false);
  let done = false;
  let lastTick = 0;

  $effect(() => {
    if (!enabled) return;
    if (left <= 10 && left > 0 && left !== lastTick) {
      lastTick = left;
      cue('tick');
    }
    if (left <= 0 && !done) {
      done = true;
      // A page opened long after midnight does not replay the party.
      if (left > -120) {
        celebrating = true;
        cue('midnight');
        onMidnight?.();
      }
    }
  });

  const two = (n: number): string => String(n).padStart(2, '0');
  const text = $derived(`${Math.floor(left / 3600)}:${two(Math.floor((left % 3600) / 60))}:${two(left % 60)}`);
</script>

{#if enabled}
  {#if left > 10}
    <span class="pill midnight-chip" title={t('midnightIn')}>🕛 <span class="num">{text}</span></span>
  {:else if left > 0}
    <div class="midnight-count" aria-live="assertive">
      {#key left}<span>{left}</span>{/key}
    </div>
  {/if}
  {#if celebrating}
    <button class="midnight-party" type="button" onclick={() => (celebrating = false)}>
      <Burst mode="fireworks" seconds={25} />
      <span class="midnight-title">{t('happyNewYear', { year })}</span>
      <span class="midnight-sub">{t('giftLine')}</span>
      <span class="muted">{t('tapToClose')}</span>
    </button>
  {/if}
{/if}
