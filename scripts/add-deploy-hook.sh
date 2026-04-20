#!/usr/bin/env bash

set -euo pipefail

usage() {
  cat <<'EOF'
Usage:
  sudo ./scripts/add-deploy-hook.sh --public-host <host> [options]

Required:
  --public-host <host>        Public host GitHub will call, e.g. atlas.tail62dc5f.ts.net

Optional:
  --service <name>            App systemd service name. Default: naval-warfare
  --repo <path>               Repo directory. Default: current working directory
  --user <name>               Linux user that runs the app/webhook. Default: SUDO_USER or current user
  --branch <name>             Deploy branch. Default: main
  --app-port <port>           Local app port. Default: 3000
  --app-base-path <path>      Public app path prefix. Default: /navalwarfare
  --webhook-port <port>       Local webhook port. Default: 3010
  --webhook-path <path>       Public webhook path prefix. Default: /hooks/<service>
  --secret <value>            Explicit webhook secret. Default: generated automatically
  --skip-start                Write files but do not start/restart services
  --force                     Overwrite an existing deploy/webhook.env
  -h, --help                  Show this help text
EOF
}

require_root() {
  if [[ "${EUID}" -ne 0 ]]; then
    echo "This script must be run with sudo/root." >&2
    exit 1
  fi
}

normalize_path_prefix() {
  local value="$1"
  if [[ -z "$value" ]]; then
    echo ""
    return
  fi

  if [[ "${value}" != /* ]]; then
    value="/${value}"
  fi

  if [[ "${value}" != "/" && "${value}" == */ ]]; then
    value="${value%/}"
  fi

  echo "$value"
}

json_escape() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'
}

SERVICE_NAME="naval-warfare"
REPO_DIR="$(pwd)"
APP_USER="${SUDO_USER:-$(id -un)}"
DEPLOY_BRANCH="main"
APP_PORT="3000"
APP_BASE_PATH="/navalwarfare"
WEBHOOK_PORT="3010"
PUBLIC_HOST=""
WEBHOOK_PATH=""
WEBHOOK_SECRET=""
SKIP_START="false"
FORCE="false"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --service)
      SERVICE_NAME="$2"
      shift 2
      ;;
    --repo)
      REPO_DIR="$2"
      shift 2
      ;;
    --user)
      APP_USER="$2"
      shift 2
      ;;
    --branch)
      DEPLOY_BRANCH="$2"
      shift 2
      ;;
    --app-port)
      APP_PORT="$2"
      shift 2
      ;;
    --app-base-path)
      APP_BASE_PATH="$2"
      shift 2
      ;;
    --webhook-port)
      WEBHOOK_PORT="$2"
      shift 2
      ;;
    --public-host)
      PUBLIC_HOST="$2"
      shift 2
      ;;
    --webhook-path)
      WEBHOOK_PATH="$2"
      shift 2
      ;;
    --secret)
      WEBHOOK_SECRET="$2"
      shift 2
      ;;
    --skip-start)
      SKIP_START="true"
      shift
      ;;
    --force)
      FORCE="true"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage
      exit 1
      ;;
  esac
done

require_root

if [[ -z "$PUBLIC_HOST" ]]; then
  echo "--public-host is required." >&2
  usage
  exit 1
fi

REPO_DIR="$(cd "$REPO_DIR" && pwd)"
APP_BASE_PATH="$(normalize_path_prefix "$APP_BASE_PATH")"
if [[ -z "$WEBHOOK_PATH" ]]; then
  WEBHOOK_PATH="/hooks/${SERVICE_NAME}"
fi
WEBHOOK_PATH="$(normalize_path_prefix "$WEBHOOK_PATH")"

if [[ -z "$WEBHOOK_SECRET" ]]; then
  if [[ -f "${REPO_DIR}/deploy/webhook.env" && "$FORCE" != "true" ]]; then
    EXISTING_SECRET="$(awk -F= '/^DEPLOY_WEBHOOK_SECRET=/{print $2}' "${REPO_DIR}/deploy/webhook.env" | tail -n 1)"
    if [[ -n "$EXISTING_SECRET" ]]; then
      WEBHOOK_SECRET="$EXISTING_SECRET"
    fi
  fi
fi

if [[ -z "$WEBHOOK_SECRET" ]]; then
  WEBHOOK_SECRET="$(openssl rand -hex 32)"
fi

SYSTEMCTL_PATH="$(command -v systemctl)"
NPM_PATH="$(command -v npm)"
ENV_FILE="${REPO_DIR}/deploy/webhook.env"
WEBHOOK_SERVICE_NAME="${SERVICE_NAME}-webhook"
WEBHOOK_SERVICE_FILE="/etc/systemd/system/${WEBHOOK_SERVICE_NAME}.service"
CADDY_FILE="/etc/caddy/apps/${WEBHOOK_SERVICE_NAME}.caddy"
SUDOERS_FILE="/etc/sudoers.d/${WEBHOOK_SERVICE_NAME}"
DEPLOY_SCRIPT_PATH="${REPO_DIR}/scripts/deploy.sh"
WEBHOOK_LOG="${REPO_DIR}/logs/deploy-webhook.log"
DEPLOY_LOG="${REPO_DIR}/logs/deploy.log"
APP_HEALTHCHECK_URL="http://127.0.0.1:${APP_PORT}${APP_BASE_PATH}"
WEBHOOK_PUBLIC_URL="https://${PUBLIC_HOST}${WEBHOOK_PATH}/github"
WEBHOOK_HEALTH_URL="https://${PUBLIC_HOST}${WEBHOOK_PATH}/healthz"

mkdir -p "${REPO_DIR}/deploy" "${REPO_DIR}/logs" /etc/caddy/apps
chown -R "${APP_USER}:${APP_USER}" "${REPO_DIR}/logs"
chmod +x "${DEPLOY_SCRIPT_PATH}"

if [[ -f "$ENV_FILE" && "$FORCE" != "true" ]]; then
  echo "Keeping existing ${ENV_FILE}"
else
  cat > "$ENV_FILE" <<EOF
DEPLOY_WEBHOOK_PORT=${WEBHOOK_PORT}
DEPLOY_WEBHOOK_HOST=127.0.0.1
DEPLOY_WEBHOOK_SECRET=${WEBHOOK_SECRET}
DEPLOY_BRANCH=${DEPLOY_BRANCH}
DEPLOY_SCRIPT=${DEPLOY_SCRIPT_PATH}
DEPLOY_WEBHOOK_LOG=${WEBHOOK_LOG}

DEPLOY_REPO_DIR=${REPO_DIR}
APP_SERVICE_NAME=${SERVICE_NAME}
APP_RESTART_COMMAND=sudo ${SYSTEMCTL_PATH} restart ${SERVICE_NAME}
APP_HEALTHCHECK_URL=${APP_HEALTHCHECK_URL}
DEPLOY_LOG=${DEPLOY_LOG}
EOF
  chown "${APP_USER}:${APP_USER}" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
fi

cat > "$WEBHOOK_SERVICE_FILE" <<EOF
[Unit]
Description=${SERVICE_NAME} Deploy Webhook
After=network.target

[Service]
Type=simple
User=${APP_USER}
WorkingDirectory=${REPO_DIR}
EnvironmentFile=${ENV_FILE}
ExecStart=${NPM_PATH} run deploy:webhook
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

cat > "$CADDY_FILE" <<EOF
handle ${WEBHOOK_PATH}* {
    uri strip_prefix ${WEBHOOK_PATH}
    reverse_proxy 127.0.0.1:${WEBHOOK_PORT}
}
EOF

cat > "$SUDOERS_FILE" <<EOF
${APP_USER} ALL=NOPASSWD: ${SYSTEMCTL_PATH} restart ${SERVICE_NAME}
EOF
chmod 440 "$SUDOERS_FILE"

echo "Validating Caddy config..."
caddy validate --config /etc/caddy/Caddyfile >/dev/null

echo "Reloading systemd and Caddy..."
systemctl daemon-reload
systemctl reload caddy

if [[ "$SKIP_START" != "true" ]]; then
  echo "Enabling and starting ${WEBHOOK_SERVICE_NAME}..."
  systemctl enable --now "${WEBHOOK_SERVICE_NAME}"
  echo "Restarting ${SERVICE_NAME} to ensure current config is healthy..."
  systemctl restart "${SERVICE_NAME}"
fi

echo
echo "Webhook helper setup complete."
echo
echo "Files written:"
echo "  Env:           ${ENV_FILE}"
echo "  Systemd:       ${WEBHOOK_SERVICE_FILE}"
echo "  Caddy:         ${CADDY_FILE}"
echo "  Sudoers:       ${SUDOERS_FILE}"
echo
echo "GitHub settings:"
echo "  Payload URL:   ${WEBHOOK_PUBLIC_URL}"
echo "  Content type:  application/json"
echo "  Secret:        ${WEBHOOK_SECRET}"
echo "  Events:        Just the push event"
echo
echo "Health checks:"
echo "  Local:         curl http://127.0.0.1:${WEBHOOK_PORT}/healthz"
echo "  Public:        curl ${WEBHOOK_HEALTH_URL}"
echo
echo "Useful commands:"
echo "  sudo systemctl status ${WEBHOOK_SERVICE_NAME}"
echo "  sudo journalctl -u ${WEBHOOK_SERVICE_NAME} -f"
echo "  tail -f ${DEPLOY_LOG}"
echo
echo "If GitHub is not configured yet, add a webhook with the values above."
