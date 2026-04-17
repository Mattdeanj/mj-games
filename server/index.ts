import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { init as initDb } from './db';
import { attachRoomManager } from './roomManager';

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server);
const port = Number(process.env.PORT ?? 3000);
const rootDir = path.join(__dirname, '..');

initDb();

app.use(express.json());
app.use(express.static(path.join(rootDir, 'client')));
app.use('/rules', express.static(path.join(rootDir, 'rules')));

attachRoomManager(io);

server.listen(port, () => {
  console.log(`Naval Warfare server listening on http://localhost:${port}`);
});
