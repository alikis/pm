#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

docker build -t pm-app .
docker rm -f pm-app >/dev/null 2>&1 || true

ENV_ARGS=()
if [ -f .env ]; then
  ENV_ARGS=(--env-file .env)
fi

mkdir -p backend/data
docker run -d --name pm-app -p 8000:8000 \
  ${ENV_ARGS[@]+"${ENV_ARGS[@]}"} \
  -v "$(pwd)/backend/data:/app/backend/data" \
  pm-app

echo "Running at http://localhost:8000"
