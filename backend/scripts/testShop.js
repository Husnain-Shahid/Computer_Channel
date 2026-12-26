// Never run the destructive route suites against a developer or production database.
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const { spawn } = require('node:child_process');
async function main() {
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  try {
    const uri = db.getUri('isolated_tests');
    const env = {
      ...process.env,
      SKIP_DOTENV: 'true',
      NODE_ENV: 'test',
      TEST_MONGODB_URI: uri,
      MONGODB_URI: uri,
      CLIENT_URL: 'http://localhost:3000',
      JWT_ACCESS_SECRET: 'a'.repeat(70),
      JWT_REFRESH_SECRET: 'b'.repeat(70),
      CLOUDINARY_API_KEY: 'test',
      CLOUDINARY_API_SECRET: 'only-a-private-test-placeholder',
      CLOUDINARY_CLOUD_NAME: 'test',
    };
    const names = [
      'auth_step3_5',
      'routes_step6_7',
      'adminOffers',
      'saleService',
      'swaggerAndApi',
      'shop',
    ];
    const child = spawn(
      process.execPath,
      [
        '--test',
        '--test-concurrency=1',
        ...names.map((n) => 'tests/' + n + '.test.js'),
      ],
      {
        cwd: require('node:path').join(__dirname, '..'),
        stdio: 'inherit',
        env,
      },
    );
    process.exitCode = await new Promise((resolve, reject) =>
      child.once('error', reject).once('exit', (code) => resolve(code ?? 1)),
    );
  } finally {
    await db.stop();
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
