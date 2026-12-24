<script lang="ts">
  // Bets of the night on the host screen: open a question for the evening, see who has staked,
  // settle it when the answer is known. In one-device mode the players stake here too.
  import { Plus } from '@lucide/svelte';
  import type { GameState, LongBetKind, LongBetView } from '../../../shared/types.ts';
  import type { HostApi } from '../lib/host-api.ts';
  import { optionName, stakesLine, t } from '../lib/i18n.svelte.ts';
  import Avatar from './Avatar.svelte';
  import LongBetForm from './LongBetForm.svelte';

  let { game, api }: { game: GameState; api: HostApi } = $props();

  const open = $derived(game.longBets.filter((b) => b.status === 'open'));
  const settled = $derived(game.longBets.filter((b) => b.status === 'resolved').reverse());
  const live = $derived(!!game.round && game.round.status !== 'resolved');
  const nameOf = (id: string): string => game.players.find((p) => p.id === id)?.name ?? '?';

  let formOpen = $state(false);
  let question = $state('');
  let kind = $state<LongBetKind>('yesno');
  let answers = $state('');
  const kinds: LongBetKind[] = ['yesno', 'players', 'custom'];
  const options = $derived(answers.split('\n').map((x) => x.trim()).filter(Boolean));
  const canCreate = $derived(
    question.trim().length > 0 && (kind === 'yesno' || (kind === 'players' ? game.players.length >= 2 : new Set(options.map((x) => x.toLowerCase())).size >= 2)),
  );

  function create(event: SubmitEvent): void {
    event.preventDefault();
    if (!canCreate) return;
    api.openLongBet({ question, kind, ...(kind === 'custom' ? { options } : {}) });
    question = '';
    answers = '';
    formOpen = false;
  }

  /** The bet being settled, and (one device) the bet and the player staking. */
  let settling = $state<string | null>(null);
  let staking = $state<{ bet: string; player: string | null } | null>(null);
  const stakingPlayer = $derived(staking?.player ? game.players.find((p) => p.id === staking!.player) ?? null : null);
  const canStake = (b: LongBetView): boolean => !!api.placeLongBet && !live && game.players.some((p) => !b.stakerIds.includes(p.id));

  function cancel(b: LongBetView): void {
    if (b.stakerIds.length === 0 || confirm(t('long.cancelConfirm'))) api.cancelLongBet(b.id);
  }
  function resultLine(b: LongBetView): string {
    return t('long.answer', { target: optionName(b.options.find((o) => o.id === b.winnerId)) });
  }
</script>

<section class="long-bets">
  <div class="long-head">
    <h2 class="section-title">{t('long.title')}</h2>
    <button class="btn btn-quiet" type="button" aria-expanded={formOpen} onclick={() => (formOpen = !formOpen)}><Plus size={16} /> {t('long.open')}</button>
  </div>
  {#if !open.length && !settled.length && !formOpen}<p class="muted hint">{t('long.intro')}</p>{/if}

  {#if formOpen}
    <form class="form surface-block custom-form" onsubmit={create}>
      <label>
        <span>{t('long.question')}</span>
        <input class="field" bind:value={question} maxlength="120" placeholder={t('long.questionPlaceholder')} />
      </label>
      <fieldset>
        <legend>{t('long.answers')}</legend>
        <div class="seg">
          {#each kinds as k (k)}
            <button type="button" aria-pressed={kind === k} onclick={() => (kind = k)}>{t(`long.kind.${k}`)}</button>
          {/each}
        </div>
        <p class="muted hint">{t(`long.kindHint.${kind}`)}</p>
      </fieldset>
      {#if kind === 'custom'}
        <textarea class="field list-field long-answers" bind:value={answers} rows="3" placeholder={t('long.customPlaceholder')} aria-label={t('long.answers')}></textarea>
      {/if}
      <button class="btn" type="submit" disabled={!canCreate}>{t('long.create')}</button>
    </form>
  {/if}

  {#if open.length}
    <ul class="long-list">
      {#each open as b (b.id)}
        <li class="surface-block long-card">
          <h3 class="long-question">{b.question}</h3>
          <p class="muted">{stakesLine(b)}</p>
          {#if b.stakerIds.length}
            <ul class="chips">
              {#each b.stakerIds as id (id)}<li class="chip">✓ {nameOf(id)}</li>{/each}
            </ul>
          {/if}

          {#if settling === b.id}
            <p class="bet-ask">{t('long.settleAsk')}</p>
            <div class="outcomes" data-kind="long">
              {#each b.options as o (o.id)}
                <button class="outcome" type="button" onclick={() => { settling = null; api.resolveLongBet(b.id, o.id); }}>
                  <span class="outcome-name">{optionName(o)}</span>
                </button>
              {/each}
            </div>
            <div class="round-actions">
              <button class="btn btn-quiet" type="button" onclick={() => (settling = null)}>{t('long.back')}</button>
            </div>
          {:else if staking?.bet === b.id}
            <div class="long-stake">
              {#if stakingPlayer}
                <div class="hot-seat-who"><Avatar name={stakingPlayer.name} /><b>{stakingPlayer.name}</b><span class="sticker">{stakingPlayer.balance}</span></div>
                <LongBetForm bet={b} player={stakingPlayer} settings={game.settings}
                  onStake={(optionId, amount) => { api.placeLongBet?.(stakingPlayer.id, b.id, optionId, amount); staking = null; }}
                  onCancel={() => (staking = null)} />
              {:else}
                <p class="bet-ask">{t('long.stakeWho')}</p>
                <div class="chips">
                  {#each game.players.filter((p) => !b.stakerIds.includes(p.id)) as p (p.id)}
                    <button class="chip pick-chip" type="button" onclick={() => (staking = { bet: b.id, player: p.id })}><Avatar name={p.name} />{p.name}</button>
                  {/each}
                </div>
                <div class="round-actions"><button class="link" type="button" onclick={() => (staking = null)}>{t('close')}</button></div>
              {/if}
            </div>
          {:else}
            <div class="round-actions">
              {#if canStake(b)}<button class="btn" type="button" onclick={() => (staking = { bet: b.id, player: null })}>{t('long.stake')}</button>{/if}
              <button class="btn" class:btn-quiet={canStake(b)} type="button" onclick={() => (settling = b.id)}>{t('long.settle')}</button>
              <button class="link" type="button" onclick={() => cancel(b)}>{t('long.cancel')}</button>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  {#if settled.length}
    <ul class="history long-settled" aria-label={t('long.settled')}>
      {#each settled as b (b.id)}
        <li class="history-row">
          <div class="history-head"><span class="history-label">{b.question}</span></div>
          <p><b>{resultLine(b)}</b></p>
          {#if b.refunded}
            <p class="muted">{t('long.refunded')}</p>
          {:else if !b.results?.length}
            <p class="muted">{t('long.noStakes')}</p>
          {:else}
            <ul class="chips">
              {#each b.results as r}
                <li class="chip history-bet" data-won={r.delta > 0}>{r.player} → {optionName(b.options.find((o) => o.id === r.optionId))} · {r.amount} <strong>{r.delta > 0 ? '+' : r.delta < 0 ? '−' : ''}{Math.abs(r.delta)}</strong></li>
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>
