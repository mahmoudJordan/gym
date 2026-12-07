#!/usr/bin/env node
// Deploy LiftDay to the droplet over SSH (password or key from the environment).
//
//   DROPLET_HOST=146.190.226.140 DROPLET_USER=root DROPLET_PASS=... node deploy/deploy.cjs
//   (or DROPLET_KEY=~/.ssh/id_ed25519 instead of DROPLET_PASS)
//
// Steps: build locally → upload dist/ + server/ as a tarball → install server deps
// on the droplet → write systemd unit + nginx config → restart liftday, reload nginx.
// Existing services on the droplet are not touched.
const { Client } = require('ssh2')
const { execSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const HOST = process.env.DROPLET_HOST || '146.190.226.140'
const USER = process.env.DROPLET_USER || 'root'
const REMOTE_DIR = '/opt/liftday'
const root = path.resolve(__dirname, '..')

function auth() {
  if (process.env.DROPLET_KEY) return { privateKey: fs.readFileSync(process.env.DROPLET_KEY.replace(/^~/, os.homedir())) }
  if (process.env.DROPLET_PASS) return { password: process.env.DROPLET_PASS }
  throw new Error('Set DROPLET_PASS or DROPLET_KEY')
}

function sh(cmd) {
  console.log('> ' + cmd)
  execSync(cmd, { cwd: root, stdio: 'inherit' })
}

function exec(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err)
      let out = ''
      stream.on('data', (d) => { out += d; process.stdout.write(d) })
      stream.stderr.on('data', (d) => { out += d; process.stderr.write(d) })
      stream.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`exit ${code}: ${cmd}`))))
    })
  })
}

function upload(conn, local, remote) {
  return new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err)
      sftp.fastPut(local, remote, (e) => (e ? reject(e) : resolve()))
    })
  })
}

async function main() {
  if (!process.env.SKIP_BUILD) sh('npm run build')
  // Relative path: Git Bash's tar treats "C:\..." as a remote host.
  const tarName = '.liftday-bundle.tar.gz'
  const tar = path.join(root, tarName)
  sh(`tar -czf ${tarName} dist server/index.js server/package.json server/package-lock.json deploy/liftday.service deploy/nginx-liftday.conf`)
  console.log(`bundle: ${(fs.statSync(tar).size / 1024 / 1024).toFixed(1)} MB`)

  const conn = new Client()
  await new Promise((resolve, reject) => conn.on('ready', resolve).on('error', reject).connect({ host: HOST, username: USER, readyTimeout: 20000, ...auth() }))
  try {
    await exec(conn, `mkdir -p ${REMOTE_DIR}/data ${REMOTE_DIR}/incoming`)
    await upload(conn, tar, `${REMOTE_DIR}/incoming/bundle.tar.gz`)
    await exec(conn, [
      'set -e',
      'export PATH=/opt/node24/bin:$PATH', // the npm shim otherwise runs with the system Node 10
      `cd ${REMOTE_DIR}`,
      'rm -rf incoming/unpacked && mkdir -p incoming/unpacked',
      'tar -xzf incoming/bundle.tar.gz -C incoming/unpacked',
      // Swap in the new build atomically enough for a single-user app.
      'rm -rf dist.new && mv incoming/unpacked/dist dist.new',
      'mkdir -p server && cp incoming/unpacked/server/index.js incoming/unpacked/server/package.json incoming/unpacked/server/package-lock.json server/',
      'cd server && npm ci --omit=dev --no-audit --no-fund 2>&1 | tail -2 && cd ..',
      'rm -rf dist.old; [ -d dist ] && mv dist dist.old; mv dist.new dist; rm -rf dist.old; chown -R root:root dist server',
      'cp incoming/unpacked/deploy/liftday.service /etc/systemd/system/liftday.service',
      // nginx: snippet for https://ma7moud.net/gym/ + plain-HTTP server for the IP.
      'mkdir -p /etc/nginx/snippets',
      `cat > /etc/nginx/snippets/liftday.conf <<'EOF'
location = /gym { return 301 /gym/; }
location /gym/ {
    proxy_pass http://127.0.0.1:3100/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 8m;
}
EOF`,
      // Add the include once, inside the 443 server block (its server_name line comes first in the file).
      'CONF=$(readlink -f /etc/nginx/sites-enabled/ma7moud.net)',
      `grep -q 'snippets/liftday.conf' "$CONF" || sed -i '0,/server_name ma7moud.net;/s//server_name ma7moud.net;\\n    include snippets\\/liftday.conf;/' "$CONF"`,
      `sed -n '/^server {$/,/^}$/p' incoming/unpacked/deploy/nginx-liftday.conf > /etc/nginx/sites-available/liftday-ip`,
      'ln -sf /etc/nginx/sites-available/liftday-ip /etc/nginx/sites-enabled/liftday-ip',
      'chown -R www-data:www-data data',
      'nginx -t',
      'systemctl daemon-reload',
      'systemctl enable liftday >/dev/null 2>&1 || true',
      'systemctl restart liftday',
      'systemctl reload nginx',
      'sleep 1',
      'systemctl is-active liftday nginx',
      'curl -s http://127.0.0.1:3100/api/health; echo',
      'rm -rf incoming',
    ].join('\n'))
  } finally {
    conn.end()
    fs.rmSync(tar, { force: true })
  }
  console.log('\nDeployed. https://ma7moud.net/gym/  and  http://' + HOST + '/')
}

main().catch((e) => {
  console.error(e.message || e)
  process.exit(1)
})
