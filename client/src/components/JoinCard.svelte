<script lang="ts">
  // The invitation: the game code in large type and a QR code that opens the join page.
  import QRCode from 'qrcode';
  import { t } from '../lib/i18n.svelte.ts';

  let { code, compact = false }: { code: string; compact?: boolean } = $props();
  const url = $derived(`${location.origin}/play?code=${code}`);
  let qr = $state('');
  $effect(() => {
    // Always black on white: a QR code must stay readable in dark mode.
    QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#000000', light: '#ffffff' } }).then((d) => (qr = d)).catch(() => (qr = ''));
  });
</script>

<section class="surface-block join-card" class:compact>
  <div>
    <p class="eyebrow">{t('gameCode')}</p>
    <p class="join-code">{code}</p>
    <p class="muted join-url">{url.replace(/^https?:\/\//, '')}</p>
  </div>
  {#if qr}
    <figure class="join-qr">
      <img src={qr} alt={t('scan')} width="150" height="150" />
      <figcaption>{t('scan')}</figcaption>
    </figure>
  {/if}
</section>
