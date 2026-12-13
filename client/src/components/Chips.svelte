<script lang="ts">
  // A chip count: the one yellow element of the app. The number rolls to its new value.
  import { Tween } from 'svelte/motion';
  import { cubicOut } from 'svelte/easing';

  let { value, large = false }: { value: number; large?: boolean } = $props();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const shown = Tween.of(() => value, { duration: calm ? 0 : 600, easing: cubicOut });
</script>

<span class="sticker chips" class:chips-lg={large}>{Math.round(shown.current)}</span>
