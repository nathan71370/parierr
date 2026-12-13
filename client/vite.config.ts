import { inkrr } from '@azrodorza/inkrr/vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

// In development the game server runs on its own port; Socket.io is proxied so the web app
// talks to its own origin, exactly as in production.
export default defineConfig({
  plugins: [svelte(), inkrr({ app: 'paris-villa' })],
  server: {
    port: 5173,
    proxy: { '/socket.io': { target: `http://localhost:${process.env.SERVER_PORT || 3001}`, ws: true } },
  },
});
