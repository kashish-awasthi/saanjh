// PM2 keeps both apps running, restarts them if they crash, and starts them on boot.
//   pm2 start deploy/ecosystem.config.cjs && pm2 save && pm2 startup
module.exports = {
  apps: [
    {
      name: 'saanjh-api',
      cwd: './server',
      script: 'src/index.js',
      node_args: '--env-file=.env',
      instances: 1, // one instance: the cron jobs must not run twice
      max_memory_restart: '400M',
      env: { NODE_ENV: 'production', PORT: 4000 },
    },
    {
      name: 'saanjh-web',
      cwd: './web',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3000 -H 127.0.0.1',
      instances: 1,
      max_memory_restart: '600M',
      env: { NODE_ENV: 'production' },
    },
  ],
};
