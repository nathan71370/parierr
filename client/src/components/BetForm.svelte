<script lang="ts">
  // The betting form of one player: what to bet on, how much, with or without a joker.
  // Used on each phone online, and in turn on the shared screen in one-device mode.
  import { Minus, Plus, Zap } from '@lucide/svelte';
  import type { PlayerView, RoundView, Settings } from '../../../shared/types.ts';
  import { outcomeName, t } from '../lib/i18n.svelte.ts';
  import Avatar from './Avatar.svelte';

  let { player, round, players, settings, onBet, onSkip }: {
    player: PlayerView;
    round: RoundView;
    players: PlayerView[];
    settings: Settings;
    onBet: (amount: number, outcomeId: string, joker: boolean) => void;
    onSkip: () => void;
  } = $props();

  const cap = $derived(Math.min(settings.maxBet, player.balance));
  const allIn = $derived(player.balance < settings.minBet);
  const step = $derived(cap - settings.minBet >= 40 ? 5 : 1);

  let selected = $state<string | null>(null);
  let amount = $state(0);
  let joker = $state(false);

  // A new round or a new player in the seat starts from a clean form.
  $effect(() => {
    void round.id;
    void player.id;
    selected = null;
    joker = false;
    amount = Math.min(cap, Math.max(settings.minBet, Math.round(cap / 4 / step) * step));
  });

  const clamp = (n: number): number => Math.max(settings.minBet, Math.min(cap, n));
  const stake = $derived(allIn ? player.balance : clamp(amount));
  const names = (ids: string[]): string => ids.map((id) => players.find((p) => p.id === id)?.name ?? '?').join(' & ');
</script>

<div class="bet-form">
  <p class="bet-ask">{t(round.kind === 'solo' ? 'betOnSolo' : 'betOn')}</p>
  <div class="outcomes" data-kind={round.kind}>
    {#each round.outcomes as o (o.id)}
      <button class="outcome" type="button" aria-pressed={selected === o.id} onclick={() => (selected = o.id)}>
        {#if round.kind === 'versus'}
          <Avatar name={outcomeName(o, players)} />
          <span class="outcome-name">{outcomeName(o, players)}</span>
        {:else if round.kind === 'teams'}
          <span class="outcome-tag">{t('team', { id: o.id })}</span>
          <span class="outcome-name">{names(o.playerIds)}</span>
        {:else}
          <span class="outcome-name">{o.id === 'yes' ? '✅' : '❌'} {t(o.id)}</span>
        {/if}
      </button>
    {/each}
  </div>

  {#if allIn}
    <p class="note">{t('allIn', { n: player.balance })}</p>
  {:else}
    <div class="stake">
      <button class="round-btn" type="button" onclick={() => (amount = clamp(amount - step))} aria-label="−{step}"><Minus size={18} /></button>
      <div class="stake-value">
        <span class="stake-num">{stake}</span>
        <span class="muted">{t('stake')}</span>
      </div>
      <button class="round-btn" type="button" onclick={() => (amount = clamp(amount + step))} aria-label="+{step}"><Plus size={18} /></button>
    </div>
    <input class="range" type="range" min={settings.minBet} max={cap} {step} bind:value={amount} aria-label={t('stake')} />
    <div class="chips stake-quick">
      <button class="chip" type="button" onclick={() => (amount = settings.minBet)}>{t('min')} · {settings.minBet}</button>
      <button class="chip" type="button" onclick={() => (amount = clamp(Math.round(cap / 2)))}>{t('half')}</button>
      <button class="chip" type="button" onclick={() => (amount = cap)}>{t('max')} · {cap}</button>
    </div>
  {/if}

  {#if player.jokers > 0}
    <button class="joker" type="button" aria-pressed={joker} onclick={() => (joker = !joker)}>
      <Zap size={18} />
      <span><b>{t('joker')}</b><small>{t('jokerSub', { n: player.jokers })}</small></span>
    </button>
  {/if}

  <button class="btn btn-big" type="button" disabled={!selected} onclick={() => selected && onBet(stake, selected, joker)}>
    {selected ? t('bet', { n: stake }) : t('chooseFirst')}{joker && selected ? ' ×2' : ''}
  </button>
  <button class="link bet-skip" type="button" onclick={onSkip}>{t('skip')}</button>
</div>
