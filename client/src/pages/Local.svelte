<script lang="ts">
  import HostBoard from '../components/HostBoard.svelte';
  import { local, localApi, newLocalGame, openLocalGame } from '../lib/local.svelte.ts';

  openLocalGame();
</script>

{#if local.game}
  <HostBoard game={local.game} api={localApi} local onLeave={newLocalGame} />
{/if}
