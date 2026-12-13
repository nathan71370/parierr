<script lang="ts">
  import HostBoard from '../components/HostBoard.svelte';
  import TopBar from '../components/TopBar.svelte';
  import { msg, t } from '../lib/i18n.svelte.ts';
  import { forgetHost, hostApi, online, resumeHost } from '../lib/online.svelte.ts';
  import { navigate, route } from '../lib/router.svelte.ts';

  const code = (route.query.get('code') || '').toUpperCase();
  // The host screen belongs to the device that opened the game.
  const mine = code ? resumeHost(code) : false;
</script>

{#if online.game && online.game.isHost}
  <HostBoard game={online.game} api={hostApi} offset={online.offset} onLeave={forgetHost} />
  {#if !online.connected}<div class="offline-bar">{t('reconnecting')}</div>{/if}
{:else}
  <div class="app">
    <div class="frame">
      <TopBar />
      <div class="empty">
        {#if !mine || online.gone}
          <p>{msg(online.gone ?? { code: 'gameNotFound' })}</p>
          <button class="btn" type="button" onclick={() => navigate('/')}>{t('backHome')}</button>
        {:else}
          <p class="muted">{t('connecting')}</p>
        {/if}
      </div>
    </div>
  </div>
{/if}
