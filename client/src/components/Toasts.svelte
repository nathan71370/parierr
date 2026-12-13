<script lang="ts">
  import { toasts } from '../lib/toasts.svelte.ts';
</script>

<div class="toasts" aria-live="polite">
  {#each toasts.list as item (item.id)}
    <div class="toast-item" data-type={item.type}>{item.text}</div>
  {/each}
</div>
