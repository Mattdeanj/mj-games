// Rig Hero online convoy rooms as one small always-on server (a free web service on Render, see render.yaml).
// The MJ Games site is static files on Vercel, and a Vercel Function is the wrong home for rooms: Vercel runs several
// copies of a function and a reconnect can reach another copy, so a friend's code was "not found" in a room that was
// open (owner, 2026-12-27: "it won't find hosted rooms"). Here there is one process, so one list of rooms.
// It serves nothing but the rooms: Socket.IO at /socket.io, namespace /rig, WebSocket only. Everyone is a guest with a
// typed name (the site's accounts live with the Naval Warfare server, not here).
//   node -r ts-node/register/transpile-only server/rigServer.ts        (PORT, default 3100)
import http from 'node:http';
import { Server } from 'socket.io';
import { attachRigRooms, type RigNamespace } from './rigRooms';

export const rigServer = http.createServer((req, res) => {
  // the game asks /healthz as soon as its "Drive with friends" sheet opens, to wake a server that has gone to sleep
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
  res.end((req.url || '').startsWith('/healthz') ? 'ok' : 'Rig Hero convoy rooms');
});
const io = new Server(rigServer, { serveClient: false, transports: ['websocket'], maxHttpBufferSize: 16 * 1024, cors: { origin: true } });
attachRigRooms(io.of('/rig') as unknown as RigNamespace);

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3100);
  rigServer.listen(port, () => console.log(`Rig Hero convoy rooms listening on ${port}`));
}
