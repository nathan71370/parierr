<script lang="ts">
  import Toasts from './components/Toasts.svelte';
  import { route } from './lib/router.svelte.ts';
  import Home from './pages/Home.svelte';
  import Host from './pages/Host.svelte';
  import Local from './pages/Local.svelte';
  import Play from './pages/Play.svelte';
</script>

{#if route.path === '/host' || route.path === '/admin'}
  <Host />
{:else if route.path === '/play'}
  <Play />
{:else if route.path === '/local'}
  <Local />
{:else}
  <Home />
{/if}
<Toasts />
