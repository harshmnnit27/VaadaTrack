#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export BACKEND_ENV_FILE=./backend/.env.example
export WEB_PORT="${WEB_PORT:-13060}"
export TEST_JWT_SECRET="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")"
project="vaadatrack-smoke-$$"
compose() {
  docker compose -p "$project" -f docker-compose.yml -f ops/compose.smoke.yml "$@"
}
cleanup() {
  compose down -v --timeout 15
}
trap cleanup EXIT
compose up --build --wait --wait-timeout 120
compose exec -T backend node < ops/issue-smoke-code.cjs | node ops/smoke.mjs
