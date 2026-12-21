<script lang="ts">
  // The host's settings in a side sheet: chips, party options, and the host's own challenges.
  import { ClipboardPaste, Copy, Trash2, X } from '@lucide/svelte';
  import { keptToText, missingKept, parseKeptText } from '../../../shared/kept.ts';
  import { CATEGORIES, type Category, type Challenge, type ChallengeKind, type GameState, type Settings } from '../../../shared/types.ts';
  import type { HostApi } from '../lib/host-api.ts';
  import { label, t } from '../lib/i18n.svelte.ts';
  import { forget, keep } from '../lib/kept.svelte.ts';
  import { toast } from '../lib/toasts.svelte.ts';

  let { game, api, local = false, onClose }: { game: GameState; api: HostApi; local?: boolean; onClose: () => void } = $props();

  type NumKey = 'startingAmount' | 'rebuyAmount' | 'minBet' | 'maxBet' | 'actorReward' | 'houseBonusPct' | 'jokers' | 'bettingTimerSec';
  const fields: { key: NumKey; label: string; hint?: string }[] = [
    { key: 'startingAmount', label: 'set.start' },
    { key: 'rebuyAmount', label: 'set.rebuy' },
    { key: 'minBet', label: 'set.min' },
    { key: 'maxBet', label: 'set.max' },
    { key: 'actorReward', label: 'set.reward', hint: 'set.rewardHint' },
    { key: 'houseBonusPct', label: 'set.bonus', hint: 'set.bonusHint' },
    { key: 'jokers', label: 'set.jokers' },
    { key: 'bettingTimerSec', label: 'set.timer', hint: 'set.timerHint' },
  ];
  const shownFields = $derived(local ? fields.filter((f) => f.key !== 'bettingTimerSec') : fields);

  const s = $derived(game.settings);
  const setNum = (key: NumKey, event: Event): void => {
    api.updateSettings({ [key]: Number((event.currentTarget as HTMLInputElement).value) } as Partial<Settings>);
  };
  const toggleCategory = (c: Category): void => {
    api.updateSettings({ categories: s.categories.includes(c) ? s.categories.filter((x) => x !== c) : [...s.categories, c] });
  };

  const mine = $derived(game.challenges.filter((c) => c.category === 'custom'));
  let text = $state('');
  let kind = $state<ChallengeKind>('versus');
  let count = $state(2);
  const kinds: ChallengeKind[] = ['versus', 'solo', 'teams'];

  function addChallenge(event: SubmitEvent): void {
    event.preventDefault();
    if (!text.trim()) return;
    const added: Challenge = { id: '', emoji: '🎯', kind, players: kind === 'solo' ? 1 : count, category: 'custom', label: text.trim() };
    api.setChallenges([...game.challenges, added]);
    keep(added);
    text = '';
  }
  function remove(c: Challenge): void {
    api.setChallenges(game.challenges.filter((x) => x.id !== c.id));
    forget(c.label);
  }

  // The list as plain text, one challenge per line: to send to a friend, or to bring a list in.
  let listOpen = $state(false);
  let listText = $state('');
  let listField = $state<HTMLTextAreaElement | null>(null);
  const pasted = $derived(parseKeptText(listText));

  async function copyList(): Promise<void> {
    const all = keptToText(mine);
    try {
      await navigator.clipboard.writeText(all);
      toast('good', t('set.copied', { n: mine.length }));
    } catch {
      // No clipboard here (old browser, plain http): show the text, selected, to copy by hand.
      listText = all;
      listOpen = true;
      setTimeout(() => listField?.select());
    }
  }
  function addList(event: SubmitEvent): void {
    event.preventDefault();
    if (!pasted.length) return;
    const missing = missingKept(pasted, game.challenges);
    if (missing.length) api.setChallenges([...game.challenges, ...missing]);
    keep(...missing);
    toast('good', t('set.pasted', { n: missing.length }));
    listText = '';
    listOpen = false;
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onClose()} />

<div class="sheet-wrap">
  <button class="sheet-scrim" type="button" aria-label={t('close')} onclick={onClose}></button>
  <div class="sheet" role="dialog" aria-modal="true" aria-label={t('settings')}>
    <button class="sheet-close" type="button" aria-label={t('close')} onclick={onClose}><X size={18} /></button>
    <div class="sheet-head"><h2>{t('settings')}</h2></div>

    <section class="form">
      <h3>{t('set.party')}</h3>
      <label class="check"><input type="checkbox" checked={s.countdown} onchange={(e) => api.updateSettings({ countdown: e.currentTarget.checked })} /> <span>{t('set.countdown')}</span></label>
      <p class="muted hint">{t('set.countdownHint')}</p>
      <label class="check"><input type="checkbox" checked={s.drinks} onchange={(e) => api.updateSettings({ drinks: e.currentTarget.checked })} /> <span>{t('set.drinks')}</span></label>
      <fieldset>
        <legend>{t('set.categories')}</legend>
        <div class="chips">
          {#each CATEGORIES as c (c)}
            <button class="chip" type="button" aria-pressed={s.categories.includes(c)} onclick={() => toggleCategory(c)}>{t(`cat.${c}`)}</button>
          {/each}
        </div>
      </fieldset>
    </section>

    <section class="form">
      <h3>{t('set.money')}</h3>
      <div class="settings-grid">
        {#each shownFields as f (f.key)}
          <label>
            <span>{t(f.label)}</span>
            <input class="field" type="number" min="0" inputmode="numeric" value={s[f.key]} onchange={(e) => setNum(f.key, e)} />
            {#if f.hint}<small class="muted">{t(f.hint)}</small>{/if}
          </label>
        {/each}
      </div>
      {#if game.status !== 'lobby'}<p class="note">{t('set.lobbyOnly')}</p>{/if}
    </section>

    <section class="form">
      <h3>{t('set.challenges')}</h3>
      <p class="muted hint">{t('set.challengesHint')}</p>
      {#if mine.length}
        <ul class="my-challenges">
          {#each mine as c (c.id)}
            <li>
              <span>{label(c)}</span>
              <span class="pill kind-pill">{t(`kind.${c.kind}`)}</span>
              <button class="icon-btn" type="button" onclick={() => remove(c)} aria-label={t('set.remove')} title={t('set.remove')}><Trash2 size={16} /></button>
            </li>
          {/each}
        </ul>
      {/if}
      <form class="form" onsubmit={addChallenge}>
        <input class="field" bind:value={text} maxlength="120" placeholder={t('set.challengePlaceholder')} aria-label={t('question')} />
        <div class="seg">
          {#each kinds as k (k)}
            <button type="button" aria-pressed={kind === k} onclick={() => { kind = k; count = k === 'teams' ? 4 : 2; }}>{t(`kind.${k}`)}</button>
          {/each}
        </div>
        <div class="form-actions">
          {#if kind !== 'solo'}
            <label class="count-field"><span>{t('set.playersN')}</span><input class="field" type="number" min="2" max="12" step={kind === 'teams' ? 2 : 1} bind:value={count} /></label>
          {:else}<span></span>{/if}
          <button class="btn" type="submit" disabled={!text.trim()}>{t('add')}</button>
        </div>
      </form>
      <div class="list-actions">
        <button class="btn btn-quiet" type="button" disabled={!mine.length} onclick={copyList}><Copy size={16} /> {t('set.copyList')}</button>
        <button class="btn btn-quiet" type="button" aria-expanded={listOpen} onclick={() => (listOpen = !listOpen)}><ClipboardPaste size={16} /> {t('set.pasteList')}</button>
      </div>
      {#if listOpen}
        <form class="form" onsubmit={addList}>
          <textarea class="field list-field" rows="6" bind:value={listText} bind:this={listField} placeholder={t('set.listPlaceholder')} aria-label={t('set.pasteList')}></textarea>
          <p class="muted hint">{t('set.listHint')}</p>
          <button class="btn" type="submit" disabled={!pasted.length}>{t('set.addList', { n: pasted.length })}</button>
        </form>
      {/if}
    </section>
  </div>
</div>
