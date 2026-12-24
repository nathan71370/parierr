<script lang="ts">
  // The host screen, shared by the online game and the one-device game.
  import { Flag, SlidersHorizontal } from '@lucide/svelte';
  import { untrack } from 'svelte';
  import { missingKept } from '../../../shared/kept.ts';
  import type { GameState } from '../../../shared/types.ts';
  import type { HostApi } from '../lib/host-api.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { kept } from '../lib/kept.svelte.ts';
  import { navigate } from '../lib/router.svelte.ts';
  import GameFeed from './GameFeed.svelte';
  import HistoryList from './HistoryList.svelte';
  import JoinCard from './JoinCard.svelte';
  import Launcher from './Launcher.svelte';
  import LongBetsHost from './LongBetsHost.svelte';
  import Midnight from './Midnight.svelte';
  import PlayerList from './PlayerList.svelte';
  import Podium from './Podium.svelte';
  import RoundPanel from './RoundPanel.svelte';
  import SettingsSheet from './SettingsSheet.svelte';
  import TopBar from './TopBar.svelte';

  let { game, api, offset = 0, local = false, onLeave }: {
    game: GameState;
    api: HostApi;
    offset?: number;
    local?: boolean;
    onLeave: () => void;
  } = $props();

  let settingsOpen = $state(false);
  const round = $derived(game.round);
  const live = $derived(!!round && round.status !== 'resolved');

  // A game that opens (or starts over) gets the challenges this device kept from earlier games.
  const lobby = $derived(game.status === 'lobby' ? game.code : null);
  $effect(() => {
    if (!lobby) return;
    untrack(() => {
      const missing = missingKept(kept.list, game.challenges);
      if (missing.length) api.setChallenges([...game.challenges, ...missing]);
    });
  });

  function end(): void {
    const open = game.longBets.some((b) => b.status === 'open');
    if (confirm(open ? `${t('endGameConfirm')}\n${t('long.endHint')}` : t('endGameConfirm'))) api.endGame();
  }
</script>

<div class="app">
  <div class="frame wide">
    <TopBar withSound>
      <Midnight enabled={game.settings.countdown && game.status !== 'ended'} onMidnight={api.gift} />
    </TopBar>

    {#if game.status === 'ended'}
      <Podium {game} />
      <div class="end-actions">
        <button class="btn btn-big" type="button" onclick={api.restart}>{t('playAgain')}</button>
        <button class="btn btn-quiet" type="button" onclick={() => { onLeave(); navigate('/'); }}>{t('backHome')}</button>
      </div>
      <GameFeed {game} />
    {:else}
      <div class="board" data-status={game.status}>
        <div class="board-main">
          {#if round}
            <RoundPanel {game} {round} {api} {offset} />
          {/if}
          {#if !live}
            <Launcher {game} {api} />
          {/if}
          <LongBetsHost {game} {api} />
          <HistoryList history={game.history} />
        </div>
        <aside class="board-side">
          {#if !local}<JoinCard code={game.code} compact={game.status !== 'lobby'} />{/if}
          <PlayerList players={game.players} {round} onKick={api.kick} onRebuy={api.rebuy} onAdd={api.addPlayer} />
          <div class="side-actions">
            <button class="btn btn-quiet" type="button" onclick={() => (settingsOpen = true)}><SlidersHorizontal size={16} /> {t('settings')}</button>
            {#if game.status === 'running'}
              <button class="btn btn-quiet" type="button" onclick={end}><Flag size={16} /> {t('endGame')}</button>
            {/if}
          </div>
        </aside>
      </div>
    {/if}
  </div>
</div>

{#if settingsOpen}
  <SettingsSheet {game} {api} {local} onClose={() => (settingsOpen = false)} />
{/if}
