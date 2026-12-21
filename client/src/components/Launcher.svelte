<script lang="ts">
  // Starting a round: a random challenge, the same one again, one from the library, or your own.
  import { Dices, ListChecks, PencilLine, RotateCcw } from '@lucide/svelte';
  import type { ChallengeKind, GameState } from '../../../shared/types.ts';
  import type { HostApi } from '../lib/host-api.ts';
  import { cue } from '../lib/feedback.svelte.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { keep } from '../lib/kept.svelte.ts';
  import Avatar from './Avatar.svelte';
  import LibrarySheet from './LibrarySheet.svelte';

  let { game, api }: { game: GameState; api: HostApi } = $props();

  const connected = $derived(game.players.filter((p) => p.connected));
  const canPlay = $derived(connected.length >= 2);
  const canReplay = $derived(game.history.length > 0);

  let libraryOpen = $state(false);
  let customOpen = $state(false);
  let question = $state('');
  let kind = $state<ChallengeKind>('versus');
  let byHand = $state(false);
  let count = $state(2);
  let chosen = $state<string[]>([]);

  const kinds: ChallengeKind[] = ['versus', 'solo', 'teams'];
  const chosenOk = $derived(
    kind === 'solo' ? chosen.length === 1 : kind === 'teams' ? chosen.length >= 2 && chosen.length % 2 === 0 : chosen.length >= 2,
  );
  const canLaunch = $derived(canPlay && question.trim().length > 0 && (!byHand || chosenOk));

  function toggle(id: string): void {
    chosen = chosen.includes(id) ? chosen.filter((x) => x !== id) : kind === 'solo' ? [id] : [...chosen, id];
  }
  function setKind(k: ChallengeKind): void {
    kind = k;
    chosen = [];
    count = k === 'teams' ? 4 : 2;
  }
  function start(opts: Parameters<HostApi['startRound']>[0]): void {
    cue('draw');
    api.startRound(opts);
  }
  function launchCustom(event: SubmitEvent): void {
    event.preventDefault();
    if (!canLaunch) return;
    start({ mode: 'custom', question, kind, ...(byHand ? { actorIds: chosen } : { count }) });
    // Kept on this device: it will be in the library of the next game.
    keep({ label: question, kind, players: byHand ? chosen.length : count });
    question = '';
    chosen = [];
    customOpen = false;
  }
</script>

<section class="launcher">
  <h2 class="section-title">{t('newRound')}</h2>
  {#if !canPlay}<p class="note">{t('needPlayersHint')}</p>{/if}
  <div class="launch-grid">
    <button class="launch launch-main" type="button" disabled={!canPlay} onclick={() => start({ mode: 'random' })}>
      <Dices size={26} /><b>{t('random')}</b><small>{t('randomSub')}</small>
    </button>
    <button class="launch" type="button" disabled={!canPlay || !canReplay} onclick={() => start({ mode: 'replay' })}>
      <RotateCcw size={22} /><b>{t('replay')}</b><small>{t('replaySub')}</small>
    </button>
    <button class="launch" type="button" disabled={!canPlay} onclick={() => (libraryOpen = true)}>
      <ListChecks size={22} /><b>{t('pick')}</b><small>{t('pickSub')}</small>
    </button>
    <button class="launch" type="button" disabled={!canPlay} aria-expanded={customOpen} onclick={() => (customOpen = !customOpen)}>
      <PencilLine size={22} /><b>{t('custom')}</b><small>{t('customSub')}</small>
    </button>
  </div>

  {#if customOpen}
    <form class="form surface-block custom-form" onsubmit={launchCustom}>
      <label>
        <span>{t('question')}</span>
        <input class="field" bind:value={question} maxlength="120" placeholder={t('questionPlaceholder')} />
      </label>
      <fieldset>
        <legend>{t('format')}</legend>
        <div class="seg">
          {#each kinds as k (k)}
            <button type="button" aria-pressed={kind === k} onclick={() => setKind(k)}>{t(`kind.${k}`)}</button>
          {/each}
        </div>
        <p class="muted hint">{t(`kindHint.${kind}`)}</p>
      </fieldset>
      <fieldset>
        <legend>{t('actors')}</legend>
        <div class="seg">
          <button type="button" aria-pressed={!byHand} onclick={() => (byHand = false)}>{t('drawActors')}</button>
          <button type="button" aria-pressed={byHand} onclick={() => (byHand = true)}>{t('chooseActors')}</button>
        </div>
      </fieldset>
      {#if byHand}
        <div>
          <p class="muted hint">{t(kind === 'teams' ? 'chooseHintTeams' : 'chooseHint')}</p>
          <div class="chips">
            {#each connected as p (p.id)}
              <button class="chip pick-chip" type="button" aria-pressed={chosen.includes(p.id)} onclick={() => toggle(p.id)}>
                <Avatar name={p.name} />{p.name}{#if kind === 'teams' && chosen.includes(p.id)}&nbsp;· {chosen.indexOf(p.id) < chosen.length / 2 ? 'A' : 'B'}{/if}
              </button>
            {/each}
          </div>
        </div>
      {:else if kind !== 'solo'}
        <label class="count-field">
          <span>{t('howMany')}</span>
          <input class="field" type="number" min="2" max="12" step={kind === 'teams' ? 2 : 1} bind:value={count} />
        </label>
      {/if}
      <p class="muted hint">{t('keptHint')}</p>
      <button class="btn" type="submit" disabled={!canLaunch}>{t('launch')}</button>
    </form>
  {/if}
</section>

{#if libraryOpen}
  <LibrarySheet challenges={game.challenges} connected={connected.length}
    onPick={(c) => { libraryOpen = false; start({ mode: 'pick', challengeId: c.id }); }}
    onClose={() => (libraryOpen = false)} />
{/if}
