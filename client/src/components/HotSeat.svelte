<script lang="ts">
  // One-device mode: players bet one after the other on the shared screen.
  // A "that's me" step in between keeps the previous bet out of sight.
  import type { PlayerView, RoundView, Settings } from '../../../shared/types.ts';
  import { cue } from '../lib/feedback.svelte.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import Avatar from './Avatar.svelte';
  import BetForm from './BetForm.svelte';

  let { round, players, settings, onBet, onSkip }: {
    round: RoundView;
    players: PlayerView[];
    settings: Settings;
    onBet: (playerId: string, amount: number, outcomeId: string, joker: boolean) => void;
    onSkip: (playerId: string) => void;
  } = $props();

  const current = $derived.by(() => {
    const next = round.betStatus.find((b) => !b.done);
    return next ? players.find((p) => p.id === next.id) ?? null : null;
  });
  let readyFor = $state<string | null>(null);
</script>

{#if current}
  {#if readyFor !== current.id}
    <div class="hot-seat">
      <Avatar name={current.name} large />
      <h3>{t('hotSeat', { name: current.name })}</h3>
      <p class="muted">{t('hotSeatSub')}</p>
      <button class="btn btn-big" type="button" onclick={() => { readyFor = current.id; cue('turn'); }}>{t('hotSeatReady')}</button>
    </div>
  {:else}
    <div class="hot-seat-form">
      <div class="hot-seat-who"><Avatar name={current.name} /><b>{current.name}</b><span class="sticker">{current.balance}</span></div>
      <BetForm player={current} {round} {players} {settings}
        onBet={(amount, outcomeId, joker) => onBet(current.id, amount, outcomeId, joker)}
        onSkip={() => onSkip(current.id)} />
    </div>
  {/if}
{/if}
