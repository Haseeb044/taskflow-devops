import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { createApp } from './app.js';

const config = loadConfig(process.env);
const db = createPool(config.DATABASE_URL);
const app = createApp({ db, config });

const server = app.listen(config.PORT, '0.0.0.0', () => {
  console.log(`TaskFlow backend listening on port ${config.PORT}`);
});

let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`${signal} received, shutting down gracefully`);

  server.close(async () => {
    try {
      await db.end();
    } catch {
      // Ignore pool shutdown errors during exit.
    }
    process.exit(0);
  });

  // Do not hang forever if an in-flight request never finishes.
  const forceExit = setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
  forceExit.unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
