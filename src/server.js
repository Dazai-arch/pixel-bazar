const { createApp } = require('./app');
const { pool, waitForDb, withStartupLock, migrate } = require('./db');
const { seedIfEmpty } = require('./seed');

async function main() {
  await waitForDb();
  await withStartupLock(async () => {
    await migrate();
    await seedIfEmpty();
  });

  const port = Number(process.env.PORT || 3000);
  const server = createApp().listen(port, () => console.log(`[server] Pixel Bazaar listening on :${port}`));

  const shutdown = (signal) => {
    console.log(`[server] ${signal} received, shutting down`);
    server.close(async () => {
      await pool.end().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
