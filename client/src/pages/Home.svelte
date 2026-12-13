<script lang="ts">
  import { ArrowRight, MonitorSmartphone, Smartphone, Tv } from '@lucide/svelte';
  import type { Msg } from '../../../shared/types.ts';
  import TopBar from '../components/TopBar.svelte';
  import { unlockAudio } from '../lib/feedback.svelte.ts';
  import { msg, t } from '../lib/i18n.svelte.ts';
  import { createGame, savedHost, savedPlayer } from '../lib/online.svelte.ts';
  import { navigate } from '../lib/router.svelte.ts';

  const host = savedHost();
  let code = $state(savedPlayer()?.code ?? '');
  let creating = $state(false);
  let error = $state('');

  async function create(): Promise<void> {
    unlockAudio();
    creating = true;
    error = '';
    try {
      navigate(`/host?code=${await createGame()}`);
    } catch (e) {
      error = msg(e as Msg);
    } finally {
      creating = false;
    }
  }

  function join(event: SubmitEvent): void {
    event.preventDefault();
    const clean = code.trim().toUpperCase();
    if (clean.length === 4) navigate(`/play?code=${clean}`);
  }
</script>

<div class="app">
  <div class="frame">
    <TopBar />
    <div class="hero">
      <h1>{t('tagline')}</h1>
      <p class="muted">{t('intro')}</p>
    </div>

    <div class="home-grid">
      <section class="surface-block home-card">
        <Tv size={22} />
        <h2>{t('hostTitle')}</h2>
        <p class="muted">{t('hostSub')}</p>
        <button class="btn btn-big" type="button" disabled={creating} onclick={create}>{creating ? t('connecting') : t('hostTitle')} <ArrowRight size={18} /></button>
        {#if host}
          <button class="link" type="button" onclick={() => navigate(`/host?code=${host.code}`)}>{t('hostResume', { code: host.code })}</button>
        {/if}
        {#if error}<p class="form-error">{error}</p>{/if}
      </section>

      <section class="surface-block home-card">
        <Smartphone size={22} />
        <h2>{t('joinTitle')}</h2>
        <p class="muted">{t('joinSub')}</p>
        <form class="join-form" onsubmit={join}>
          <input class="field code-field" bind:value={code} maxlength="4" placeholder="ABCD" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label={t('code')} />
          <button class="btn btn-big" type="submit" disabled={code.trim().length !== 4}>{t('join')}</button>
        </form>
      </section>

      <section class="surface-block home-card">
        <MonitorSmartphone size={22} />
        <h2>{t('localTitle')}</h2>
        <p class="muted">{t('localSub')}</p>
        <button class="btn btn-quiet btn-big" type="button" onclick={() => { unlockAudio(); navigate('/local'); }}>{t('localTitle')} <ArrowRight size={18} /></button>
      </section>
    </div>

    <h2 class="section-title">{t('howTitle')}</h2>
    <ol class="how">
      <li>{t('how1')}</li>
      <li>{t('how2')}</li>
      <li>{t('how3')}</li>
      <li>{t('how4')}</li>
    </ol>
  </div>
</div>
