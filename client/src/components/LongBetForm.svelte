<script lang="ts">
  // The stake of one player on a bet of the night: an answer and an amount, once.
  import { Minus, Plus } from '@lucide/svelte';
  import { longBetCap } from '../../../shared/store.ts';
  import type { LongBetView, PlayerView, Settings } from '../../../shared/types.ts';
  import { optionName, t } from '../lib/i18n.svelte.ts';

  let { bet, player, settings, onStake, onCancel }: {
    bet: LongBetView;
    player: PlayerView;
    settings: Settings;
    onStake: (optionId: string, amount: number) => void;
    onCancel: () => void;
  } = $props();

  const cap = $derived(longBetCap(player.balance, settings.minBet, settings.maxBet));
  const step = $derived(cap - settings.minBet >= 40 ? 5 : 1);
  const clamp = (n: number): number => Math.max(settings.minBet, Math.min(cap, n));

  let selected = $state<string | null>(null);
  let amount = $state(0);
  $effect(() => {
    void bet.id;
    void player.id;
    selected = null;
    amount = clamp(Math.round(cap / 4 / step) * step);
  });
  const stake = $derived(clamp(amount));
</script>

{#if cap < settings.minBet}
  <p class="note">{t('long.noChips')}</p>
  <button class="link bet-skip" type="button" onclick={onCancel}>{t('close')}</button>
{:else}
  <div class="bet-form">
    <p class="bet-ask">{t('long.stakeAsk')}</p>
    <div class="outcomes" data-kind="long">
      {#each bet.options as o (o.id)}
        <button class="outcome" type="button" aria-pressed={selected === o.id} onclick={() => (selected = o.id)}>
          <span class="outcome-name">{optionName(o)}</span>
        </button>
      {/each}
    </div>
    <div class="stake">
      <button class="round-btn" type="button" onclick={() => (amount = clamp(stake - step))} aria-label="−{step}"><Minus size={18} /></button>
      <div class="stake-value">
        <span class="stake-num">{stake}</span>
        <span class="muted">{t('stake')}</span>
      </div>
      <button class="round-btn" type="button" onclick={() => (amount = clamp(stake + step))} aria-label="+{step}"><Plus size={18} /></button>
    </div>
    <input class="range" type="range" min={settings.minBet} max={cap} {step} bind:value={amount} aria-label={t('stake')} />
    <p class="muted hint">{t('long.stakeHint')}</p>
    <button class="btn btn-big" type="button" disabled={!selected} onclick={() => selected && onStake(selected, stake)}>
      {selected ? t('bet', { n: stake }) : t('chooseFirst')}
    </button>
    <button class="link bet-skip" type="button" onclick={onCancel}>{t('long.back')}</button>
  </div>
{/if}
