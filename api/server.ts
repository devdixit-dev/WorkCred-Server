import 'dotenv/config';
import cluster from 'cluster';
import os from 'os';
import createServer from './app';
import connectDatabase from './config/db.config';

const shouldUseCluster = process.env.ENABLE_CLUSTER === 'true';
const configuredWorkers = Number(process.env.WEB_CONCURRENCY || 1);
const maxWorkers = Math.max(1, Math.min(configuredWorkers, os.cpus().length));

const startWorker = async () => {
  await connectDatabase();
  const app = await createServer();
  const port = Number(process.env.PORT || 4040);

  const server = app.listen(port, () => {
    console.log(`Worker ${process.pid} listening at http://localhost:${port}`);
  });

  const shutdown = async () => {
    console.log(`Worker ${process.pid} shutting down`);
    server.close(() => process.exit(0));
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
};

const startServer = async () => {
  if (shouldUseCluster && cluster.isPrimary) {
    console.log(`Master: ${process.pid}`);
    console.log(`Starting ${maxWorkers} workers...`);

    for (let i = 0; i < maxWorkers; i++) {
      cluster.fork();
    }

    cluster.on('exit', (worker, code, signal) => {
      console.info(`Worker ${worker.process.pid} exited. (code: ${code}, signal: ${signal})`);
      cluster.fork();
    });
    return;
  }

  await startWorker();
};

startServer().catch((error) => {
  console.error(`Server start failed: ${error}`);
  process.exit(1);
});
