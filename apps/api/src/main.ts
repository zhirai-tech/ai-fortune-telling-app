import { createServer } from 'node:http';
import { createApp } from './app.js';
import { loadEnv } from '../../../infrastructure/src/config/env.js';

const env = loadEnv();
const app = createApp();
const server = createServer(app);

server.listen(env.PORT, () => {
  console.log(`[yijing-agent] listening on http://127.0.0.1:${env.PORT} (api stage)`);
});

const shutdown = () => {
  server.close(() => {
    process.exit(0);
  });
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
