// ==============================================================================
// INSTASITE (اینستاسایت) — PM2 ECOSYSTEM CONFIGURATION
// ==============================================================================
// Manage production services with PM2:
//   pm2 start deploy/ecosystem.config.cjs
//   pm2 save
//   pm2 startup
// ==============================================================================

module.exports = {
  apps: [
    {
      name: 'instasite-pwa',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3000',
      cwd: './apps/pwa',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_restarts: 10,
      min_uptime: '5s',
      restart_delay: 3000,
      exp_backoff_restart_delay: 100,
      max_memory_restart: '1G',
      kill_timeout: 5000,
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
      error_file: '../../storage/logs/pwa-error.log',
      out_file: '../../storage/logs/pwa-out.log',
      time: true,
    },
    {
      name: 'instasite-renderer',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -p 3001',
      cwd: './apps/renderer',
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      watch: false,
      max_restarts: 10,
      min_uptime: '5s',
      restart_delay: 3000,
      exp_backoff_restart_delay: 100,
      max_memory_restart: '1G',
      kill_timeout: 5000,
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
      },
      error_file: '../../storage/logs/renderer-error.log',
      out_file: '../../storage/logs/renderer-out.log',
      time: true,
    },
  ],
};
