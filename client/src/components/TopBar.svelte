<script lang="ts">
  import { bindLangToggle, bindThemeToggle } from '@azrodorza/inkrr';
  import { Volume2, VolumeX } from '@lucide/svelte';
  import type { Snippet } from 'svelte';
  import { sound, toggleMute } from '../lib/feedback.svelte.ts';
  import { i18n, langStore, t, themeStore } from '../lib/i18n.svelte.ts';
  import { navigate } from '../lib/router.svelte.ts';

  let { children, withSound = false }: { children?: Snippet; withSound?: boolean } = $props();

  const langButton = (el: HTMLElement) => bindLangToggle(langStore, el);
  const themeButton = (el: HTMLElement) => bindThemeToggle(themeStore, el, { lang: i18n.lang });

  function home(event: MouseEvent): void {
    event.preventDefault();
    navigate('/');
  }
</script>

<header class="top">
  <a class="wordmark" href="/" onclick={home}>Paris Villa</a>
  {@render children?.()}
  <div class="top-tools">
    {#if withSound}
      <button class="theme-toggle" type="button" onclick={toggleMute} aria-label={t(sound.muted ? 'soundOn' : 'soundOff')} title={t(sound.muted ? 'soundOn' : 'soundOff')}>
        {#if sound.muted}<VolumeX size={18} />{:else}<Volume2 size={18} />{/if}
      </button>
    {/if}
    <!-- Inkrr sets the label and title of these two buttons. -->
    <!-- svelte-ignore a11y_consider_explicit_label -->
    <button class="lang-toggle" type="button" {@attach langButton}></button>
    <!-- svelte-ignore a11y_consider_explicit_label -->
    <button class="theme-toggle" type="button" {@attach themeButton}></button>
  </div>
</header>
