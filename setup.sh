#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo "==> Installing dependencies..."
npm install

echo "==> Creating .env if missing..."
if [ ! -f .env ]; then
  JWT_SECRET=$(openssl rand -hex 32)
  cat > .env <<EOF
PORT=3000
JWT_SECRET=${JWT_SECRET}
BASE_PATH=/navalwarfare
DB_PATH=./data/naval_warfare.db
EOF
  echo "    Created .env with generated JWT_SECRET"
else
  echo "    .env already exists, skipping"
fi

echo "==> Building TypeScript..."
npm run build

echo "==> Verifying data directory..."
mkdir -p data

echo ""
echo "Setup complete! Run 'npm run dev' to start the dev server."
