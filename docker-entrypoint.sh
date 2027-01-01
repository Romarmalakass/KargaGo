#!/bin/sh
set -e

if [ -z "${APP_KEY:-}" ]; then
  export APP_KEY="$(php artisan key:generate --show)"
elif [ "${APP_KEY#base64:}" = "${APP_KEY}" ] && [ "${#APP_KEY}" -ne 32 ]; then
  export APP_KEY="base64:$(printf '%s' "${APP_KEY}" | openssl dgst -sha256 -binary | base64)"
fi

if [ -z "${DB_URL:-}" ] && [ -n "${DATABASE_URL:-}" ]; then
  export DB_URL="${DATABASE_URL}"
fi

if [ -z "${DB_CONNECTION:-}" ]; then
  if [ -n "${DB_URL:-}" ] || [ -n "${DB_HOST:-}" ]; then
    export DB_CONNECTION="pgsql"
  else
    export DB_CONNECTION="sqlite"
    export DB_DATABASE="${DB_DATABASE:-/tmp/kargago.sqlite}"
  fi
fi

if [ "${DB_CONNECTION}" = "sqlite" ]; then
  DB_FILE="${DB_DATABASE:-/tmp/kargago.sqlite}"
  mkdir -p "$(dirname "$DB_FILE")"
  touch "$DB_FILE"
fi

mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs storage/app/public storage/app/private bootstrap/cache
chmod -R 775 storage bootstrap/cache || true

php artisan storage:link || true
php artisan config:clear || true
php artisan route:clear || true
php artisan migrate --force
php artisan db:seed --force
php artisan config:cache || true

export PHP_CLI_SERVER_WORKERS="${PHP_CLI_SERVER_WORKERS:-6}"
exec php artisan serve --host=0.0.0.0 --port="${PORT:-8080}"
