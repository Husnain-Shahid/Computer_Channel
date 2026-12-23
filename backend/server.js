const { config } = require('./config/env');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');

async function startServer() {
  await connectDB(config.mongodbUri);
  console.log('Successfully connected to MongoDB!');

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`Server running on port ${config.port} (${config.nodeEnv})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
