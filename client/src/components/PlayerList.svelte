<script lang="ts">
  import { Check, Coins, Flame, UserMinus } from '@lucide/svelte';
  import type { Msg, PlayerView, RoundView } from '../../../shared/types.ts';
  import { forfeit, msg, t } from '../lib/i18n.svelte.ts';
  import Avatar from './Avatar.svelte';
  import Chips from './Chips.svelte';

  let { players, round, onKick, onRebuy, onAdd }: {
    players: PlayerView[];
    round: RoundView | null;
    onKick: (id: string) => void;
    onRebuy: (id: string) => void;
    onAdd?: (name: string) => Msg | null;
  } = $props();

  const ranked = $derived([...players].sort((a, b) => b.balance - a.balance));
  const betting = $derived(round?.status === 'betting');
  const acted = $derived(new Set((round?.betStatus ?? []).filter((b) => b.done).map((b) => b.id)));

  let newName = $state('');
  let addError = $state('');
  function add(event: SubmitEvent): void {
    event.preventDefault();
    if (!onAdd || !newName.trim()) return;
    const error = onAdd(newName);
    addError = error ? msg(error) : '';
    if (!error) newName = '';
  }
</script>

<section class="surface-block">
  <h3 class="block-title">{t('players')} <span class="count">{players.length}</span></h3>
  {#if players.length === 0}
    <p class="muted">{onAdd ? t('addPlayer') : t('noPlayers')}</p>
  {:else}
    <ul class="player-rows">
      {#each ranked as p (p.id)}
        <li class="player-row" class:away={!p.connected}>
          <Avatar name={p.name} dim={p.balance <= 0} />
          <div class="player-main">
            <span class="player-name">
              {p.name}
              {#if p.streak >= 2}<span class="streak" title={t('streak', { n: p.streak })}><Flame size={13} />{p.streak}</span>{/if}
            </span>
            <span class="player-sub">
              {#if !p.connected}{t('offline')}
              {:else if p.state === 'actor'}{t('onStage')}
              {:else if p.state === 'broke'}{t('brokeTag')}{p.forfeit !== null ? ` · ${forfeit(p.forfeit)}` : ''}
              {/if}
            </span>
          </div>
          {#if betting && p.state !== 'actor' && p.connected && p.balance > 0 && acted.has(p.id)}
            <Check size={16} />
          {/if}
          {#if p.balance <= 0 && p.state !== 'actor'}
            <button class="icon-btn" type="button" onclick={() => onRebuy(p.id)} aria-label={t('rebuy', { name: p.name })} title={t('rebuy', { name: p.name })}><Coins size={16} /></button>
          {/if}
          <Chips value={p.balance} />
          <button class="icon-btn" type="button" onclick={() => onKick(p.id)} aria-label={t('kick', { name: p.name })} title={t('kick', { name: p.name })}><UserMinus size={16} /></button>
        </li>
      {/each}
    </ul>
  {/if}
  {#if onAdd}
    <form class="add-player" onsubmit={add}>
      <input class="field" bind:value={newName} maxlength="20" placeholder={t('yourName')} aria-label={t('addPlayer')} />
      <button class="btn" type="submit" disabled={!newName.trim()}>{t('add')}</button>
    </form>
    {#if addError}<p class="form-error">{addError}</p>{/if}
  {/if}
</section>
