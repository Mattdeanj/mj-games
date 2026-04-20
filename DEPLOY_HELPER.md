# Deploy Helper

This repo includes `scripts/add-deploy-hook.sh` to automate almost all server-side webhook setup.

It creates:

- `deploy/webhook.env`
- `/etc/systemd/system/<service>-webhook.service`
- `/etc/caddy/apps/<service>-webhook.caddy`
- `/etc/sudoers.d/<service>-webhook`

It also:

- validates and reloads Caddy
- reloads systemd
- starts the webhook service
- prints the exact GitHub webhook URL and secret

## Recommended command

Run this on the Linux server from the repo root:

```bash
cd /opt/naval-warfare
sudo ./scripts/add-deploy-hook.sh \
  --public-host atlas.tail62dc5f.ts.net \
  --service naval-warfare \
  --repo /opt/naval-warfare \
  --app-port 3000 \
  --app-base-path /navalwarfare
```

That assumes:

- app service name: `naval-warfare`
- repo path: `/opt/naval-warfare`
- app port: `3000`
- public app path: `/navalwarfare`
- webhook port: `3010`
- branch: `main`
- webhook path: `/hooks/naval-warfare`

## What to do after the script runs

1. Copy the printed `Payload URL`
2. Copy the printed `Secret`
3. In GitHub, add a webhook with:
   - Content type: `application/json`
   - Events: `Just the push event`
4. Push a test commit to `main`

## Useful options

```bash
sudo ./scripts/add-deploy-hook.sh --help
```

Examples:

```bash
sudo ./scripts/add-deploy-hook.sh \
  --public-host atlas.tail62dc5f.ts.net \
  --service naval-warfare \
  --repo /opt/naval-warfare \
  --app-port 3000 \
  --app-base-path /navalwarfare \
  --webhook-port 3015
```

```bash
sudo ./scripts/add-deploy-hook.sh \
  --public-host atlas.tail62dc5f.ts.net \
  --service naval-warfare \
  --repo /opt/naval-warfare \
  --app-port 3000 \
  --app-base-path /navalwarfare \
  --force
```
