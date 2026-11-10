
#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

BACKUP_DIR="${1:-/backups}"
REPO="/docker/unyx_erp"
ENV_FILE="${ENV_FILE:-$REPO/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-$REPO/docker-compose.prod.yml}"

STAMP="$(date -u +%Y%m%d_%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/unyx_${STAMP}_$$.dump"
TEMP_FILE="${BACKUP_FILE}.tmp"

trap 'rm -f "$TEMP_FILE"' EXIT

[ -f "$ENV_FILE" ] || exit 1
[ -f "$COMPOSE_FILE" ] || exit 1

set -a
source "$ENV_FILE"
set +a

: "${POSTGRES_USER:?}"
: "${POSTGRES_DB:?}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

COMPOSE=(
  docker compose
  --env-file "$ENV_FILE"
  -f "$COMPOSE_FILE"
)

echo "Iniciando respaldo PostgreSQL..."

# Formato personalizado de PostgreSQL
"${COMPOSE[@]}" exec -T unyx-postgres \
  pg_dump \
  -Fc \
  -U "$POSTGRES_USER" \
  -d "$POSTGRES_DB" \
  > "$TEMP_FILE"

[ -s "$TEMP_FILE" ] || {
  echo "Backup vacío."
  exit 1
}

# Validación estructural
"${COMPOSE[@]}" exec -T unyx-postgres \
  pg_restore --list < "$TEMP_FILE" > /dev/null

[ ! -e "$BACKUP_FILE" ] || {
  echo "Backup duplicado."
  exit 1
}

mv "$TEMP_FILE" "$BACKUP_FILE"

echo "Backup creado:"
echo "$BACKUP_FILE"

du -h "$BACKUP_FILE"

# Retención de 30 días
find "$BACKUP_DIR" \
  -maxdepth 1 \
  -type f \
  -name 'unyx_*.dump' \
  -mtime +30 \
  -delete

echo "Respaldo finalizado."
