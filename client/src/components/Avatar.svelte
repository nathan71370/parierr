<script lang="ts">
  let { name, large = false, dim = false }: { name: string; large?: boolean; dim?: boolean } = $props();
  const initials = $derived(name.trim().slice(0, 2).toUpperCase());
</script>

<span class="avatar" class:avatar-lg={large} class:dim aria-hidden="true">{initials}</span>
