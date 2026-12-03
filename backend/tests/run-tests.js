import { spawn } from 'node:child_process';
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongo = await MongoMemoryServer.create();

try {
  const exitCode = await new Promise((resolve, reject) => {
    const testRunner = spawn(
      process.execPath,
      ['--import', './tests/setup.js', '--test', ...process.argv.slice(2)],
      {
        env: { ...process.env, MONGO_URI: mongo.getUri() },
        stdio: 'inherit',
      },
    );

    testRunner.once('error', reject);
    testRunner.once('close', (code) => resolve(code ?? 1));
  });
  process.exitCode = exitCode;
} finally {
  await mongo.stop();
}
