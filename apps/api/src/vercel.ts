import { createApp } from './app.js';
import { seedDatabase } from './db/seed.js';

const app = createApp();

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

// Wrap Express handler so serverless cold starts initialize & seed before serving
export default async function handler(req: Parameters<typeof app>[0], res: Parameters<typeof app>[1]) {
  await ensureSeeded();
  return app(req, res);
}
