<script lang="ts">
  // The round on the host screen: bets coming in, then the odds and the winner to name,
  // then the result.
  import { Clock } from '@lucide/svelte';
  import type { GameState, RoundView } from '../../../shared/types.ts';
  import { clock } from '../lib/clock.svelte.ts';
  import { cue } from '../lib/feedback.svelte.ts';
  import type { HostApi } from '../lib/host-api.ts';
  import { label, outcomeName, t, winSentence } from '../lib/i18n.svelte.ts';
  import Burst from './Burst.svelte';
  import HotSeat from './HotSeat.svelte';
  import Stage from './Stage.svelte';

  let { game, round, api, offset = 0 }: { game: GameState; round: RoundView; api: HostApi; offset?: number } = $props();

  const players = $derived(game.players);
  const left = $derived(round.bettingEndsAt ? Math.max(0, Math.ceil((round.bettingEndsAt - (clock.now + offset)) / 1000)) : null);
  const progress = $derived(round.bettorsTotal ? (100 * round.bettorsPlaced) / round.bettorsTotal : 0);
  const fmtOdds = (o: number | null | undefined): string => (o == null ? t('noOdds') : `×${o.toFixed(2)}`);
  const share = (id: string): number => (round.totalPot ? (100 * (round.totalByOutcome?.[id] ?? 0)) / round.totalPot : 0);

  const winner = $derived(round.outcomes.find((o) => o.id === round.winnerId));
  const winnerRef = $derived(
    winner
      ? { id: round.kind === 'versus' ? 'player' : winner.id, names: (winner.playerIds.length ? winner.playerIds : round.actorIds).map((id) => players.find((p) => p.id === id)?.name ?? '?') }
      : null,
  );
  const deltas = $derived(
    Object.entries(round.deltas ?? {})
      .map(([id, delta]) => ({ name: players.find((p) => p.id === id)?.name ?? '?', delta }))
      .filter((d) => d.delta !== 0)
      .sort((a, b) => b.delta - a.delta),
  );

  // Sounds on the shared screen: bets closed, result.
  let lastStatus = '';
  $effect(() => {
    const now = `${round.id}:${round.status}`;
    if (lastStatus && lastStatus !== now) {
      if (round.status === 'revealed') cue('go');
      if (round.status === 'resolved') cue('win');
    }
    lastStatus = now;
  });

  function change(): void {
    api.cancelRound();
    api.startRound({ mode: 'random' });
  }
</script>

<section class="round" data-status={round.status}>
  <div class="round-head">
    <span class="pill">{t('round', { n: round.number })} · {t(`kind.${round.kind}`)}</span>
    {#if round.status === 'betting' && left !== null}
      <span class="timer" class:urgent={left <= 10}><Clock size={16} /> <span class="num">{left}</span> s</span>
    {/if}
  </div>
  {#key round.id}
    <div class="round-title">
      <span class="round-emoji">{round.emoji}</span>
      <h2>{label(round)}</h2>
    </div>
  {/key}
  <Stage {round} {players} />

  {#if round.status === 'betting'}
    <div class="surface-block">
      <div class="bets-head">
        <h3>{t('betsOpen')}</h3>
        <span class="bets-count num">{round.bettorsPlaced}/{round.bettorsTotal}</span>
      </div>
      <div class="bar"><span style:width="{progress}%"></span></div>
      {#if api.placeBet && api.skip}
        <HotSeat {round} {players} settings={game.settings} onBet={api.placeBet} onSkip={api.skip} />
      {:else}
        <ul class="chips bettors">
          {#each round.betStatus as b (b.id)}
            <li class="chip" data-done={b.done}>{b.done ? (b.skipped ? '–' : '✓') : '…'} {b.name}{b.skipped ? ` (${t('passed')})` : ''}</li>
          {/each}
        </ul>
        <p class="muted hint">{t('betsHidden')}</p>
      {/if}
      <div class="round-actions">
        {#if !api.placeBet}<button class="btn" type="button" onclick={api.forceReveal}>{t('closeBets')}</button>{/if}
        {#if round.mode === 'random' && round.bettorsPlaced === 0}
          <button class="btn btn-quiet" type="button" onclick={change}>{t('changeChallenge')}</button>
        {/if}
        <button class="link" type="button" onclick={api.cancelRound}>{t('cancelRound')}</button>
      </div>
    </div>
  {:else if round.status === 'revealed'}
    <div class="surface-block">
      <div class="bets-head">
        <h3>{t(round.kind === 'solo' ? 'whoWonSolo' : 'whoWon')}</h3>
        <span class="muted">{t('totalBet', { n: round.totalPot ?? 0 })}</span>
      </div>
      <div class="winners" data-kind={round.kind}>
        {#each round.outcomes as o (o.id)}
          <button class="winner-btn" type="button" onclick={() => api.pickWinner(o.id)}>
            <span class="winner-name">{round.kind === 'teams' ? `${t('team', { id: o.id })} · ` : ''}{outcomeName(o, players)}</span>
            <span class="winner-odds num">{fmtOdds(round.odds?.[o.id])}</span>
            <span class="bar"><span style:width="{share(o.id)}%"></span></span>
            <span class="muted">{t('staked', { n: round.totalByOutcome?.[o.id] ?? 0 })}</span>
          </button>
        {/each}
      </div>
      <div class="round-actions"><button class="link" type="button" onclick={api.cancelRound}>{t('cancelRound')}</button></div>
    </div>
  {:else if winnerRef}
    <div class="surface-block result">
      <Burst />
      <h3 class="result-title">{winSentence(winnerRef)}</h3>
      <p>
        {[
          round.reward ? t('reward', { n: round.reward }) : '',
          round.refunded ? t('refunded') : round.pot ? t('potMoved', { n: round.pot }) : round.totalPot ? '' : t('noBets'),
        ].filter(Boolean).join(' · ')}
      </p>
      {#if deltas.length}
        <ul class="chips deltas">
          {#each deltas as d}
            <li class="chip" data-won={d.delta > 0}>{d.name} <strong>{d.delta > 0 ? '+' : '−'}{Math.abs(d.delta)}</strong></li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
</section>
