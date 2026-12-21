// The end of a game as a picture to send to the group: the podium, the ranking and the trophies,
// drawn on a canvas in the colours of the current theme. Nothing leaves the device until the
// player picks where to send it.
import { podiumCard, type Ranked } from '../../../shared/podium.ts';
import type { GameState } from '../../../shared/types.ts';
import { t } from './i18n.svelte.ts';

const W = 1080;
const PAD = 72;
const AWARD_ICONS: Record<string, string> = { oracle: '🔮', highRoller: '💸', star: '🌟', jackpot: '🎰', onFire: '🔥', broke: '🪙' };

interface Look {
  paper: string;
  ink: string;
  surface: string;
  sunk: string;
  muted: string;
  line: string;
  sticker: string;
  stickerInk: string;
  display: string;
  body: string;
}

function look(): Look {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  const sticker = document.querySelector('.sticker');
  const stickerCss = sticker ? getComputedStyle(sticker) : null;
  return {
    paper: v('--paper', '#ffffff'),
    ink: v('--ink', '#0a0a0a'),
    surface: v('--surface', '#f3f3f3'),
    sunk: v('--sunk', '#e8e8e8'),
    muted: v('--muted', '#666666'),
    line: v('--line', '#dcdcdc'),
    sticker: stickerCss?.backgroundColor || '#ffc21a',
    stickerInk: stickerCss?.color || '#0a0a0a',
    display: v('--display', 'system-ui, sans-serif'),
    body: v('--body', 'system-ui, sans-serif'),
  };
}

/** Cuts a text with an ellipsis so it fits a width, with the font already set. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let cut = [...text];
  while (cut.length > 1 && ctx.measureText(`${cut.join('')}…`).width > max) cut = cut.slice(0, -1);
  return `${cut.join('').trimEnd()}…`;
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[], fill: string): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function avatar(ctx: CanvasRenderingContext2D, k: Look, name: string, cx: number, cy: number, size: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, size / 2, 0, Math.PI * 2);
  ctx.fillStyle = k.sunk;
  ctx.fill();
  ctx.fillStyle = k.ink;
  ctx.font = `700 ${Math.round(size * 0.4)}px ${k.display}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.trim().slice(0, 2).toUpperCase(), cx, cy + size * 0.03);
}

/** The yellow chip count. `align` says which side of the sticker `x` is. Returns its width. */
function chips(ctx: CanvasRenderingContext2D, k: Look, value: number, x: number, cy: number, size: number, align: 'center' | 'right'): number {
  ctx.font = `800 ${size}px ${k.display}`;
  const text = String(value);
  const w = Math.max(size * 2, ctx.measureText(text).width + size * 0.9);
  const h = size * 1.6;
  const left = align === 'center' ? x - w / 2 : x - w;
  const r = h * 0.3;
  box(ctx, left, cy - h / 2, w, h, [r, r, r, r * 0.35], k.sticker);
  ctx.fillStyle = k.stickerInk;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + w / 2, cy + size * 0.05);
  return w;
}

const STEP_HEIGHT: Record<number, number> = { 1: 300, 2: 210, 3: 150 };

export async function podiumImage(game: GameState): Promise<Blob> {
  const k = look();
  const card = podiumCard(game.players);
  const awards = game.awards ?? [];
  // The page fonts are loaded already; this only waits for a weight that was never shown.
  await Promise.all([`800 40px ${k.display}`, `700 40px ${k.display}`, `600 40px ${k.body}`, `500 40px ${k.body}`].map((f) => document.fonts.load(f).catch(() => [])));

  const ROW = 76;
  const AWARD_H = 132;
  const GAP = 20;
  const podiumTop = 330;
  const podiumH = 620;
  const restTop = podiumTop + podiumH + 36;
  const restH = card.rest.length ? card.rest.length * ROW + (card.more ? 56 : 0) + 36 : 0;
  const awardRows = Math.ceil(awards.length / 2);
  const awardsTop = restTop + restH;
  const awardsH = awards.length ? 76 + awardRows * (AWARD_H + GAP) - GAP + 36 : 0;
  const H = awardsTop + awardsH + 96;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = k.paper;
  ctx.fillRect(0, 0, W, H);

  // Head: the name of the game, the day, the title.
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = k.ink;
  ctx.font = `800 52px ${k.display}`;
  ctx.fillText('Parierr', PAD, 118);
  ctx.textAlign = 'right';
  ctx.fillStyle = k.muted;
  ctx.font = `500 30px ${k.body}`;
  ctx.fillText(new Date().toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric' }), W - PAD, 114);
  ctx.textAlign = 'left';
  ctx.font = `700 26px ${k.body}`;
  ctx.letterSpacing = '2px';
  ctx.fillText(t('ended').toUpperCase(), PAD, 206);
  ctx.letterSpacing = '0px';
  ctx.fillStyle = k.ink;
  ctx.font = `800 88px ${k.display}`;
  ctx.fillText(t('podium'), PAD, 294);

  // The podium: blocks stand on the same line, the people on top of them.
  const colGap = 24;
  const colW = (W - PAD * 2 - colGap * 2) / 3;
  const floor = podiumTop + podiumH;
  const offset = ((3 - card.steps.length) * (colW + colGap)) / 2;
  card.steps.forEach((p: Ranked, i: number) => {
    const x = PAD + offset + i * (colW + colGap);
    const cx = x + colW / 2;
    const h = STEP_HEIGHT[p.place];
    const top = floor - h;
    box(ctx, x, top, colW, h, [28, 28, 0, 0], p.place === 1 ? k.ink : k.surface);
    ctx.fillStyle = p.place === 1 ? k.paper : k.muted;
    ctx.font = `800 ${p.place === 1 ? 96 : 72}px ${k.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(p.place), cx, top + h / 2 + 4);
    chips(ctx, k, p.balance, cx, top - 58, p.place === 1 ? 46 : 38, 'center');
    ctx.fillStyle = k.ink;
    ctx.font = `800 ${p.place === 1 ? 46 : 40}px ${k.display}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(fit(ctx, p.name, colW - 16), cx, top - 118);
    avatar(ctx, k, p.name, cx, top - 226, p.place === 1 ? 116 : 96);
  });

  // Everybody else, one line each.
  let y = restTop;
  for (const p of card.rest) {
    const cy = y + ROW / 2;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = k.muted;
    ctx.font = `700 32px ${k.body}`;
    ctx.fillText(String(p.place), PAD + 28, cy + 2);
    avatar(ctx, k, p.name, PAD + 104, cy, 56);
    const w = chips(ctx, k, p.balance, W - PAD, cy, 30, 'right');
    ctx.fillStyle = k.ink;
    ctx.font = `600 36px ${k.body}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fit(ctx, p.name, W - PAD * 2 - 156 - w - 24), PAD + 156, cy + 2);
    y += ROW;
  }
  if (card.more) {
    ctx.fillStyle = k.muted;
    ctx.font = `500 30px ${k.body}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(t('shareMore', { n: card.more }), PAD + 156, y + 28);
  }

  // The trophies, two by two.
  if (awards.length) {
    ctx.fillStyle = k.ink;
    ctx.font = `800 44px ${k.display}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(t('awards'), PAD, awardsTop + 44);
    const w = (W - PAD * 2 - GAP) / 2;
    awards.forEach((a, i) => {
      const alone = i === awards.length - 1 && awards.length % 2 === 1;
      const cardW = alone ? W - PAD * 2 : w;
      const x = PAD + (i % 2) * (w + GAP);
      const top = awardsTop + 76 + Math.floor(i / 2) * (AWARD_H + GAP);
      box(ctx, x, top, cardW, AWARD_H, 24, k.surface);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = k.ink;
      ctx.font = `60px ${k.body}`;
      ctx.fillText(AWARD_ICONS[a.id] ?? '🏆', x + 66, top + AWARD_H / 2 + 4);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      const textW = cardW - 124 - 24;
      ctx.font = `800 32px ${k.display}`;
      ctx.fillText(fit(ctx, t(`award.${a.id}`), textW), x + 124, top + 46);
      ctx.font = `600 30px ${k.body}`;
      ctx.fillText(fit(ctx, a.player, textW), x + 124, top + 84);
      ctx.fillStyle = k.muted;
      ctx.font = `500 25px ${k.body}`;
      ctx.fillText(fit(ctx, t(`award.${a.id}.sub`, { n: a.value }), textW), x + 124, top + 116);
    });
  }

  // Foot: where to play.
  ctx.fillStyle = k.muted;
  ctx.font = `500 28px ${k.body}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(location.host, W / 2, H - 44);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no image'))), 'image/png');
  });
}

/**
 * Hands the picture to the phone's share sheet, or saves it where there is none (a computer).
 * Says what happened: shared, saved, or given up by the player.
 */
export async function sharePodium(game: GameState): Promise<'shared' | 'saved' | 'cancelled'> {
  const blob = await podiumImage(game);
  const file = new File([blob], 'parierr-podium.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Parierr', text: t('shareText') });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      // The share sheet refused (too slow, not allowed here): save the picture instead.
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
