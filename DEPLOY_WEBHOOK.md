# GitHub Webhook Auto-Deploy

This repo includes a small GitHub webhook listener and deploy script so your Linux server updates itself whenever `main` receives a push.

## What it does

1. GitHub sends a signed `push` webhook to your server
2. The webhook verifies the signature and branch
3. The server runs `scripts/deploy.sh`
4. The deploy script:
   - fetches and fast-forwards `main`
   - runs `npm ci`
   - runs `npm test`
   - runs `npm run build`
   - restarts the `naval-warfare` service
   - performs a health check

## Important note

You do not need one webhook for "push from your Mac" and another for "push from GitHub".
If your Mac pushes to GitHub, GitHub fires the webhook.
That also covers merges and edits done directly on GitHub.

## Fast path

If the app is already running on the server, the fastest way to set up the webhook now is:

```bash
cd /opt/naval-warfare
sudo ./scripts/add-deploy-hook.sh \
  --public-host atlas.tail62dc5f.ts.net \
  --service naval-warfare \
  --repo /opt/naval-warfare \
  --app-port 3000 \
  --app-base-path /navalwarfare
```

That sets up the webhook env, installs the webhook systemd unit, installs the Caddy route, adds the sudoers permission needed for restart, reloads services, and prints the GitHub webhook values to copy.

## Files included in this repo

- `deploy/systemd/naval-warfare.service`
- `deploy/systemd/naval-warfare-webhook.service`
- `deploy/caddy/naval-warfare.caddy`
- `deploy/caddy/naval-warfare-webhook.caddy`
- `deploy/webhook.env.example`
- `scripts/deploy.sh`
- `scripts/deploy-webhook.mjs`

## Step-by-step setup

### 1. Install the app on the server

Log into the server and clone the repo into `/opt/naval-warfare`:

```bash
cd /opt
sudo git clone git@github.com:TalmagePotts/Naval-Warfare.git naval-warfare
sudo chown -R teapot:teapot /opt/naval-warfare
cd /opt/naval-warfare
```

If the repo is already there, just `cd /opt/naval-warfare`.

### 2. Install Node dependencies

```bash
cd /opt/naval-warfare
npm ci
```

### 3. Create the app environment file

Create `/opt/naval-warfare/.env`:

```env
PORT=3000
JWT_SECRET=put-a-long-random-secret-here
BASE_PATH=/navalwarfare
DB_PATH=./data/naval_warfare.db
```

If you want a new JWT secret:

```bash
openssl rand -hex 32
```

### 4. Create the webhook environment file

```bash
cd /opt/naval-warfare
cp deploy/webhook.env.example deploy/webhook.env
chmod +x scripts/deploy.sh
```

Edit `/opt/naval-warfare/deploy/webhook.env` so it looks like this:

```env
DEPLOY_WEBHOOK_PORT=3010
DEPLOY_WEBHOOK_HOST=127.0.0.1
DEPLOY_WEBHOOK_SECRET=put-another-long-random-secret-here
DEPLOY_BRANCH=main
DEPLOY_SCRIPT=/opt/naval-warfare/scripts/deploy.sh
DEPLOY_WEBHOOK_LOG=/opt/naval-warfare/logs/deploy-webhook.log

DEPLOY_REPO_DIR=/opt/naval-warfare
APP_SERVICE_NAME=naval-warfare
APP_RESTART_COMMAND=sudo systemctl restart naval-warfare
APP_HEALTHCHECK_URL=http://127.0.0.1:3000/navalwarfare
DEPLOY_LOG=/opt/naval-warfare/logs/deploy.log
```

You can generate the webhook secret with:

```bash
openssl rand -hex 32
```

### 5. Install the systemd service files

Copy the service files from the repo into systemd:

```bash
sudo cp /opt/naval-warfare/deploy/systemd/naval-warfare.service /etc/systemd/system/
sudo cp /opt/naval-warfare/deploy/systemd/naval-warfare-webhook.service /etc/systemd/system/
```

These service files assume:

- the Linux user is `teapot`
- the app directory is `/opt/naval-warfare`
- `npm` is at `/usr/bin/npm`

If any of those differ on your server, edit the files before starting them:

```bash
sudo nano /etc/systemd/system/naval-warfare.service
sudo nano /etc/systemd/system/naval-warfare-webhook.service
```

### 6. Allow the webhook service to restart the app service

Check where `systemctl` lives:

```bash
which systemctl
```

Then open sudoers:

```bash
sudo visudo
```

Add a line like this, using the correct path from `which systemctl`:

```sudoers
teapot ALL=NOPASSWD: /bin/systemctl restart naval-warfare
```

If `which systemctl` returns `/usr/bin/systemctl`, use that path instead.

### 7. Install the Caddy config files

Copy the included Caddy files:

```bash
sudo cp /opt/naval-warfare/deploy/caddy/naval-warfare.caddy /etc/caddy/apps/
sudo cp /opt/naval-warfare/deploy/caddy/naval-warfare-webhook.caddy /etc/caddy/apps/
```

Validate and reload Caddy:

```bash
caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Your URLs will be:

- App: `https://atlas.tail62dc5f.ts.net/navalwarfare`
- Webhook: `https://atlas.tail62dc5f.ts.net/hooks/naval-warfare/github`
- Webhook health check: `https://atlas.tail62dc5f.ts.net/hooks/naval-warfare/healthz`

### 8. Start the app service

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now naval-warfare
sudo systemctl status naval-warfare
```

Quick test:

```bash
curl http://127.0.0.1:3000/navalwarfare
```

### 9. Start the webhook service

```bash
sudo systemctl enable --now naval-warfare-webhook
sudo systemctl status naval-warfare-webhook
```

Quick test:

```bash
curl http://127.0.0.1:3010/healthz
```

### 10. Add the GitHub webhook

In GitHub:

1. Open your repository
2. Go to `Settings`
3. Go to `Webhooks`
4. Click `Add webhook`
5. Set `Payload URL` to:
   `https://atlas.tail62dc5f.ts.net/hooks/naval-warfare/github`
6. Set `Content type` to:
   `application/json`
7. Set `Secret` to the exact value from `DEPLOY_WEBHOOK_SECRET`
8. Choose:
   `Just the push event`
9. Save

GitHub should send a `ping` right away. That should succeed.

### 11. Run one manual deploy test on the server

This confirms the deploy script itself works before depending on GitHub:

```bash
cd /opt/naval-warfare
set -a
source deploy/webhook.env
set +a
./scripts/deploy.sh
```

If that succeeds, your automated deploy path is almost certainly correct.

### 12. Test the full flow

Make a small commit on your Mac, push it to `main`, and then watch the logs on the server:

```bash
sudo journalctl -u naval-warfare-webhook -f
```

In another terminal:

```bash
tail -f /opt/naval-warfare/logs/deploy.log
```

Then confirm the app is still healthy:

```bash
curl http://127.0.0.1:3000/navalwarfare
```

## Normal workflow after setup

1. Commit on your Mac
2. Push to GitHub
3. GitHub sends webhook to your server
4. Server pulls latest `main`
5. Server runs tests, builds, restarts, and health-checks

## Troubleshooting

### GitHub webhook says 401

The GitHub secret and `DEPLOY_WEBHOOK_SECRET` do not match.

### GitHub webhook says 202 but nothing changed

Check:

```bash
tail -n 100 /opt/naval-warfare/logs/deploy-webhook.log
tail -n 100 /opt/naval-warfare/logs/deploy.log
```

### Deploy fails on `git pull --ff-only`

The server repo has local changes. The server checkout should stay clean and deploy-only.

### `npm ci` or `npm test` fails during deploy

The new commit is broken for production. The service should remain on the previous running version until restart time, so fix the repo and push again.

### Restart fails

The webhook user likely does not have sudo permission to restart `naval-warfare`.

### Caddy route does not work

Validate your config and inspect logs:

```bash
caddy validate --config /etc/caddy/Caddyfile
sudo journalctl -u caddy -n 100
```
