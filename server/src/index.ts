// Paris Villa server: Socket.io for the game, and in production the built web app on the
// same port (set STATIC_DIR), so one host name is enough.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import sirv from 'sirv';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents, SocketData } from '../../shared/types.ts';
import { dropOldGames, loadGames, saveNow } from './persist.ts';
import { registerSocketHandlers } from './socket.ts';

const PORT = Number(process.env.PORT) || 3001;
const STATIC_DIR = process.env.STATIC_DIR;

const serve = STATIC_DIR
  ? sirv(STATIC_DIR, {
      single: true,
      gzip: true,
      brotli: true,
      setHeaders(res, pathname) {
        // Built files carry a hash in their name; everything else (page, service worker) is always checked again.
        res.setHeader('Cache-Control', pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    })
  : null;

function handler(req: IncomingMessage, res: ServerResponse): void {
  if (req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"ok":true}');
    return;
  }
  if (serve) {
    serve(req, res, () => {
      res.statusCode = 404;
      res.end('Not found');
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Paris Villa server. The web app runs on the Vite dev server.');
}

const httpServer = createServer(handler);

// Open CORS only matters in development, where the web app is served from another port.
const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(httpServer, {
  cors: process.env.NODE_ENV === 'production' ? undefined : { origin: true },
  maxHttpBufferSize: 200_000,
});

const restored = loadGames();
dropOldGames();
registerSocketHandlers(io);
setInterval(dropOldGames, 3600 * 1000).unref();

httpServer.listen(PORT, () => {
  console.log(`[paris-villa] listening on :${PORT}${restored ? `, ${restored} game(s) restored` : ''}`);
});

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    saveNow();
    process.exit(0);
  });
}
