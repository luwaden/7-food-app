import mongoose from 'mongoose';
import { app } from './app';
import { connectDatabase } from './config/database';
import { env } from './config/env';
import { startOrderExpiry } from './features/orders/order.routes';

// The very first file that runs.
async function start(): Promise<void> {
  await connectDatabase(); // 1. connect to the database
  const server = app.listen(env.PORT, () => {
    // 2. start listening for requests
    console.log(`Server running on http://localhost:${env.PORT}/api/health`);
  });
  const expiryTimer = startOrderExpiry(); // 3. in the background, cancel orders nobody paid for

  // 4. GRACEFUL SHUTDOWN. "docker stop" and every host send SIGTERM before killing us.
  // We stop taking NEW requests, let the running ones finish, close the database, then leave.
  const shutdown = (signal: string) => {
    console.log(`${signal} received: finishing current requests, then stopping`);
    clearInterval(expiryTimer);
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref(); // safety: never hang forever
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((error) => {
  console.error('Could not start the server:', error); // show what went wrong
  process.exit(1); // stop the program
});
