module.exports = {
  apps: [{
    name: "rekapbaris-web",
    script: "server.js",
    cwd: __dirname,
    instances: 1,
    exec_mode: "fork",
    autorestart: true,
    watch: false,
    max_memory_restart: "512M",
    env_production: {
      NODE_ENV: "production",
      PORT: 5000
    }
  }],
  deploy: {
    production: {
      user: "root",
      host: "139.190.103.51",
      ref: "origin/main",
      repo: "git@github.com:maximumaziz-pixel/RekapBarisWeb.git",
      path: "/var/www/rekapbaris-web",
      "post-deploy": "npm install && npx prisma generate && npm run build && pm2 reload ecosystem.config.js --env production"
    }
  }
};