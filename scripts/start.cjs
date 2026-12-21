const { spawnSync } = require('node:child_process');

if (process.env.MIGRATE_ON_START === 'true') {
  const directUrl = process.env.MIGRATION_DATABASE_URL;
  if (!directUrl) {
    console.error('MIGRATION_DATABASE_URL ausente');
    process.exit(1);
  }
  const result = spawnSync(
    process.execPath,
    [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'],
    {
      env: { ...process.env, DATABASE_URL: directUrl },
      stdio: 'inherit',
    },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}

require('../dist/main.js');
