import express from 'express';
import { createApp } from './app.js';
import { seedDatabase } from './db/seed.js';

const serverApp = express();
const coreApp = createApp();

let seedPromise: Promise<void> | null = null;
function ensureSeeded() {
  if (!seedPromise) {
    seedPromise = seedDatabase().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

serverApp.use(async (_req, _res, next) => {
  try {
    await ensureSeeded();
    next();
  } catch (err) {
    next(err);
  }
});

serverApp.use(coreApp);

export default serverApp;
