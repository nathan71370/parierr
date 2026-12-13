<script lang="ts">
  // Confetti (a win) or fireworks (midnight) on a canvas above the page. Nothing under reduced motion.
  import { onMount } from 'svelte';

  let { mode = 'confetti', seconds = 3 }: { mode?: 'confetti' | 'fireworks'; seconds?: number } = $props();
  let canvas: HTMLCanvasElement;

  interface Bit { x: number; y: number; vx: number; vy: number; size: number; spin: number; angle: number; life: number; colour: string }
  const COLOURS = ['#f5b921', '#ffffff', '#f5b921', '#9a9a9a', '#ffd76a'];

  onMount(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const g = canvas.getContext('2d')!;
    const dpr = Math.min(2, devicePixelRatio || 1);
    let w = 0;
    let h = 0;
    const resize = (): void => {
      w = canvas.width = innerWidth * dpr;
      h = canvas.height = innerHeight * dpr;
    };
    resize();
    addEventListener('resize', resize);

    const bits: Bit[] = [];
    const pick = (): string => COLOURS[Math.floor(Math.random() * COLOURS.length)];
    const rocket = (): void => {
      const x = w * (0.15 + Math.random() * 0.7);
      const y = h * (0.15 + Math.random() * 0.4);
      const colour = pick();
      for (let i = 0; i < 70; i++) {
        const a = (Math.PI * 2 * i) / 70;
        const speed = (2 + Math.random() * 5) * dpr;
        bits.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, size: 2.5 * dpr, spin: 0, angle: 0, life: 1, colour });
      }
    };
    if (mode === 'confetti') {
      for (let i = 0; i < 140; i++) {
        bits.push({
          x: w * Math.random(), y: -h * 0.3 * Math.random(), vx: (Math.random() - 0.5) * 3 * dpr, vy: (2 + Math.random() * 4) * dpr,
          size: (5 + Math.random() * 6) * dpr, spin: (Math.random() - 0.5) * 0.3, angle: Math.random() * 6, life: 1, colour: pick(),
        });
      }
    }

    const start = performance.now();
    let frame = 0;
    let lastRocket = 0;
    const tick = (now: number): void => {
      const elapsed = (now - start) / 1000;
      g.clearRect(0, 0, w, h);
      if (mode === 'fireworks' && elapsed < seconds && now - lastRocket > 380) {
        rocket();
        lastRocket = now;
      }
      for (const b of bits) {
        b.x += b.vx;
        b.y += b.vy;
        b.angle += b.spin;
        if (mode === 'fireworks') {
          b.vy += 0.05 * dpr;
          b.vx *= 0.985;
          b.vy *= 0.985;
          b.life -= 0.012;
        } else if (elapsed > seconds - 1) {
          b.life -= 0.02;
        }
        if (b.life <= 0) continue;
        g.globalAlpha = Math.max(0, b.life);
        g.fillStyle = b.colour;
        if (mode === 'fireworks') {
          g.beginPath();
          g.arc(b.x, b.y, b.size, 0, Math.PI * 2);
          g.fill();
        } else {
          g.save();
          g.translate(b.x, b.y);
          g.rotate(b.angle);
          g.fillRect(-b.size / 2, -b.size / 4, b.size, b.size / 2);
          g.restore();
        }
      }
      if (elapsed < seconds + 2) frame = requestAnimationFrame(tick);
      else g.clearRect(0, 0, w, h);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener('resize', resize);
    };
  });
</script>

<canvas bind:this={canvas} class="burst" aria-hidden="true"></canvas>
