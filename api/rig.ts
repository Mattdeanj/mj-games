// Rig Hero online convoy rooms as a Vercel Function (the MJ Games site on Vercel has no long-running server).
// The same room code as the Node server uses (server/rigRooms.ts), on a WebSocket at /api/rig itself
// (Vercel routes only that exact path here; /api/rig/socket.io answered 404 on the live site).
// Vercel closes a connection when the function reaches its time limit (five minutes on the free plan); the game
// takes its seat again by itself and re-opens the room if it was the last one in it. Rooms live in this copy's
// memory: if Vercel ever starts a second copy, two friends could land apart. A shared store (Redis) is the fix then.
import http from 'node:http';
import { Server } from 'socket.io';
import { attachRigRooms, type RigNamespace } from '../server/rigRooms';

const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
  res.end('Rig Hero convoy rooms');
});
const io = new Server(server, { path: '/api/rig', addTrailingSlash: false, serveClient: false, transports: ['websocket'], maxHttpBufferSize: 16 * 1024 });
attachRigRooms(io.of('/rig') as unknown as RigNamespace);

export default server;
