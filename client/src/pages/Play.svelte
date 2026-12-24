<script lang="ts">
  // The player's phone: join, then bet, watch, win or lose.
  import { Zap } from '@lucide/svelte';
  import type { GameState, Msg } from '../../../shared/types.ts';
  import Avatar from '../components/Avatar.svelte';
  import BetForm from '../components/BetForm.svelte';
  import Burst from '../components/Burst.svelte';
  import Chips from '../components/Chips.svelte';
  import GameFeed from '../components/GameFeed.svelte';
  import LongBetsPlayer from '../components/LongBetsPlayer.svelte';
  import Midnight from '../components/Midnight.svelte';
  import Podium from '../components/Podium.svelte';
  import Stage from '../components/Stage.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { clock } from '../lib/clock.svelte.ts';
  import { cue, unlockAudio } from '../lib/feedback.svelte.ts';
  import { forfeit, label, msg, outcomeName, t } from '../lib/i18n.svelte.ts';
  import { joinGame, leaveGame, online, placeBet, placeLongBet, resumePlayer, savedPlayer, skipBet } from '../lib/online.svelte.ts';
  import { navigate, route } from '../lib/router.svelte.ts';

  const linkCode = (route.query.get('code') || '').toUpperCase();
  let code = $state(linkCode);
  let name = $state(savedPlayer()?.name ?? '');
  let joining = $state(false);
  let error = $state('');
  const resumed = linkCode ? resumePlayer(linkCode) : false;

  const game = $derived(online.game);
  const you = $derived(game?.you ?? null);
  const round = $derived(game?.round ?? null);
  const players = $derived(game?.players ?? []);
  const ranked = $derived([...players].sort((a, b) => b.balance - a.balance));
  const left = $derived(round?.bettingEndsAt ? Math.max(0, Math.ceil((round.bettingEndsAt - (clock.now + online.offset)) / 1000)) : null);
  const myDelta = $derived(you && round?.deltas ? round.deltas[you.id] ?? 0 : 0);
  const onStage = $derived(!!you && !!round && round.actorIds.includes(you.id));
  const myTeam = $derived(
    round?.kind === 'teams' && you ? round.outcomes.find((o) => o.playerIds.includes(you.id))?.playerIds.filter((id) => id !== you.id) ?? [] : [],
  );
  const nameOf = (id: string): string => players.find((p) => p.id === id)?.name ?? '?';
  const myTarget = $derived.by(() => {
    const o = round?.outcomes.find((x) => x.id === you?.bet?.outcomeId);
    return o ? outcomeName(o, players) : '';
  });

  async function join(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    unlockAudio();
    joining = true;
    error = '';
    try {
      await joinGame(code, name);
      navigate(`/play?code=${code.toUpperCase()}`, true);
    } catch (e) {
      error = msg(e as Msg);
    } finally {
      joining = false;
    }
  }

  function leave(): void {
    if (!confirm(t('leaveConfirm'))) return;
    leaveGame();
    navigate('/');
  }

  // Sound and vibration when something happens to this player.
  let before: { round: string; state: string } | null = null;
  function react(g: GameState | null): void {
    if (!g?.you) return;
    const now = { round: `${g.round?.id}:${g.round?.status}`, state: g.you.state };
    if (before) {
      if (now.state === 'must_bet' && before.state !== 'must_bet') cue('turn');
      if (g.round?.status === 'revealed' && before.round === `${g.round.id}:betting`) cue('go');
      if (g.round?.status === 'resolved' && before.round !== now.round) {
        const delta = g.round.deltas?.[g.you.id] ?? 0;
        if (delta > 0) cue('win');
        else if (delta < 0) cue('lose');
      }
      if (now.state === 'broke' && before.state !== 'broke') cue('broke');
    }
    before = now;
  }
  $effect(() => react(online.game));
</script>

<svelte:window onpointerdown={unlockAudio} />

<div class="app">
  <div class="frame narrow">
    <TopBar withSound={!!you}>
      {#if game}<Midnight enabled={game.settings.countdown && game.status !== 'ended'} />{/if}
    </TopBar>

    {#if !you || !game}
      {#if resumed && !online.gone && !error}
        <div class="empty"><p class="muted">{t('connecting')}</p></div>
      {:else}
        <form class="form surface-block join-page" onsubmit={join}>
          <h1>{t('joinTitle')}</h1>
          {#if online.gone}<p class="form-error">{msg(online.gone)}</p>{/if}
          <label>
            <span>{t('gameCode')}</span>
            <input class="field code-field" bind:value={code} maxlength="4" placeholder="ABCD" autocomplete="off" autocapitalize="characters" spellcheck="false" />
          </label>
          <label>
            <span>{t('yourName')}</span>
            <input class="field" bind:value={name} maxlength="20" placeholder={t('namePlaceholder')} autocomplete="given-name" />
          </label>
          {#if error}<p class="form-error">{error}</p>{/if}
          <button class="btn btn-big" type="submit" disabled={joining || !name.trim() || code.trim().length !== 4}>{joining ? t('connecting') : t('join')}</button>
        </form>
      {/if}
    {:else if game.status === 'ended'}
      <Podium {game} youId={you.id} />
      <div class="end-actions"><button class="btn btn-quiet" type="button" onclick={() => { leaveGame(); navigate('/'); }}>{t('backHome')}</button></div>
      <GameFeed {game} />
    {:else}
      <div class="me">
        <Avatar name={you.name} large dim={you.balance <= 0} />
        <div class="me-main">
          <b>{you.name}</b>
          <span class="me-sub">
            {#if you.jokers > 0}<span class="me-jokers" title={t('joker')}><Zap size={13} />{you.jokers}</span>{/if}
            <button class="link" type="button" onclick={leave}>{t('leave')}</button>
          </span>
        </div>
        <div class="me-chips"><span class="muted">{t('balance')}</span><Chips value={you.balance} large /></div>
      </div>

      {#if round && round.status !== 'resolved'}
        <section class="phone-round">
          <div class="round-head">
            <span class="pill">{t('round', { n: round.number })} · {t(`kind.${round.kind}`)}</span>
            {#if round.status === 'betting' && left !== null}<span class="timer" class:urgent={left <= 10}><span class="num">{left}</span> s</span>{/if}
          </div>
          <div class="round-title"><span class="round-emoji">{round.emoji}</span><h2>{label(round)}</h2></div>
          <Stage {round} {players} />

          {#if round.status === 'revealed'}
            <div class="surface-block go">
              <h3>{t('go')}</h3>
              <p>{onStage ? t('goActor') : t('goBettor')}</p>
              <ul class="odds-list">
                {#each round.outcomes as o (o.id)}
                  <li class:mine={you.bet?.outcomeId === o.id}>
                    <span>{outcomeName(o, players)}</span>
                    <span class="num">{round.odds?.[o.id] == null ? '–' : `×${round.odds[o.id]!.toFixed(2)}`}</span>
                  </li>
                {/each}
              </ul>
              {#if you.bet}<p class="muted">{t('betPlacedSub', { n: you.bet.amount, target: myTarget })}{you.bet.joker ? ' · ×2' : ''}</p>{/if}
            </div>
          {:else if onStage}
            <div class="surface-block state-card">
              <h3>{t('youActor')}</h3>
              {#if myTeam.length}<p>{t('yourTeam', { names: myTeam.map(nameOf).join(' & ') })}</p>{/if}
              <p class="muted">{t('youActorSub', { n: game.settings.actorReward })}</p>
            </div>
          {:else if you.state === 'must_bet'}
            <div class="surface-block">
              <BetForm player={you} {round} {players} settings={game.settings} onBet={placeBet} onSkip={skipBet} />
            </div>
          {:else if you.state === 'has_bet'}
            <div class="surface-block state-card">
              <h3>{you.skipped ? t('betSkipped') : t('betPlaced')}</h3>
              {#if you.bet}<p>{t('betPlacedSub', { n: you.bet.amount, target: myTarget })}{you.bet.joker ? ' · ×2' : ''}</p>{/if}
              <p class="muted">{t('waitingOthers')} <span class="num">{round.bettorsPlaced}/{round.bettorsTotal}</span></p>
            </div>
          {/if}
        </section>
      {:else if round}
        {#key round.id}
          <section class="surface-block state-card result-card" data-delta={Math.sign(myDelta)}>
            {#if myDelta > 0}<Burst />{/if}
            <p class="muted">{round.emoji} {label(round)}</p>
            {#if round.actorIds.includes(you.id)}
              <h3>{myDelta > 0 ? t('stageWon', { n: myDelta }) : t('stageLost')}</h3>
            {:else if you.bet && round.refunded}
              <h3>{t('refundedYou')}</h3>
              <p class="muted">{t('refunded')}</p>
            {:else if you.bet}
              <h3>{myDelta > 0 ? t('won') : t('lost')}</h3>
              <p class="result-delta">{myDelta > 0 ? t('wonSub', { n: myDelta }) : t('lostSub', { n: Math.abs(myDelta) })}</p>
            {:else}
              <h3>{t('waiting')}</h3>
            {/if}
            <p class="muted">{t('waitingSub')}</p>
          </section>
        {/key}
      {:else}
        <section class="surface-block state-card">
          <h3>{t('lobbyTitle')}</h3>
          <p class="muted">{t('lobbySub')}</p>
        </section>
      {/if}

      {#if you.state === 'broke'}
        <section class="surface-block state-card broke-card">
          <h3>{t('brokeTitle')}</h3>
          {#if you.forfeit !== null}
            <p class="muted">{t('brokeSub')}</p>
            <p class="forfeit">{forfeit(you.forfeit)}</p>
          {/if}
          <p class="muted">{t('brokeAfter')}</p>
        </section>
      {/if}

      <LongBetsPlayer {game} {you} onStake={placeLongBet} />

      {#if players.length > 1}
        <h2 class="section-title">{t('ranking')}</h2>
        <ol class="ranking">
          {#each ranked as p, i (p.id)}
            <li class:me={p.id === you.id} class:away={!p.connected}>
              <span class="rank">{i + 1}</span><Avatar name={p.name} dim={p.balance <= 0} />
              <span class="rank-name">{p.name}{p.id === you.id ? ` (${t('you')})` : ''}{p.streak >= 2 ? ` 🔥${p.streak}` : ''}</span>
              <Chips value={p.balance} />
            </li>
          {/each}
        </ol>
      {/if}
    {/if}
  </div>
</div>
{#if you && !online.connected}<div class="offline-bar">{t('reconnecting')}</div>{/if}
