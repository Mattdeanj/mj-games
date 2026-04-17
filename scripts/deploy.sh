#!/usr/bin/env bash

set -euo pipefail

REPO_DIR="${DEPLOY_REPO_DIR:-$(cd "$(dirname "$0")/.." && pwd)}"
DEPLOY_BRANCH="${DEPLOY_BRANCH:-main}"
APP_SERVICE_NAME="${APP_SERVICE_NAME:-naval-warfare}"
APP_RESTART_COMMAND="${APP_RESTART_COMMAND:-sudo systemctl restart ${APP_SERVICE_NAME}}"
APP_HEALTHCHECK_URL="${APP_HEALTHCHECK_URL:-http://127.0.0.1:3000/navalwarfare}"
DEPLOY_LOG="${DEPLOY_LOG:-${REPO_DIR}/logs/deploy.log}"
DEPLOY_LOCK_DIR="${DEPLOY_LOCK_DIR:-${REPO_DIR}/.deploy-lock}"

mkdir -p "$(dirname "$DEPLOY_LOG")"

log() {
  printf '[%s] %s\n' "$(date -u +'%Y-%m-%dT%H:%M:%SZ')" "$*" | tee -a "$DEPLOY_LOG"
}

cleanup() {
  rmdir "$DEPLOY_LOCK_DIR" 2>/dev/null || true
}

if ! mkdir "$DEPLOY_LOCK_DIR" 2>/dev/null; then
  log "Deploy skipped because another deploy is already running."
  exit 0
fi

trap cleanup EXIT

log "Starting deploy for ref ${DEPLOY_REF:-unknown} at commit ${DEPLOY_AFTER:-unknown}."

cd "$REPO_DIR"

log "Fetching latest changes from origin."
git fetch origin "$DEPLOY_BRANCH"

CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [[ "$CURRENT_BRANCH" != "$DEPLOY_BRANCH" ]]; then
  log "Checking out branch $DEPLOY_BRANCH from $CURRENT_BRANCH."
  git checkout "$DEPLOY_BRANCH"
fi

log "Pulling latest commit with fast-forward only."
git pull --ff-only origin "$DEPLOY_BRANCH"

log "Installing dependencies."
npm ci

log "Running test suite."
npm test

log "Building production bundle."
npm run build

log "Restarting app with: $APP_RESTART_COMMAND"
bash -lc "$APP_RESTART_COMMAND"

if [[ -n "$APP_HEALTHCHECK_URL" ]]; then
  log "Running health check against $APP_HEALTHCHECK_URL"
  curl --fail --silent --show-error "$APP_HEALTHCHECK_URL" >/dev/null
fi

log "Deploy completed successfully."
