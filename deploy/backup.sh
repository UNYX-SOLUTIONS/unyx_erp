
#!/usr/bin/env bash
set -Eeuo pipefail

BACKUP_DIR="${1:-/backups}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

COMPOSE_FILE="${COMPOSE_FILE:-$REPO_DIR/docker-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-$REPO_DIR/.env.production}"

STAMP="$(date -u +%Y%m%d_%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/unyx_${STAMP}_$$.sql"
TEMP_FILE="${BACKUP_FILE}.tmp"

log() {
  printf '\n==> %s\n' "$*"
}

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

cleanup() {
  rm -f "$TEMP_FILE"
}

trap cleanup EXIT

[ -f "$ENV_FILE" ] || fail "No existe $ENV_FILE"
[ -f "$COMPOSE_FILE" ] || fail "No existe $COMPOSE_FILE"

set -a
source "$ENV_FILE"
set +a

: "${POSTGRES_USER:?Falta POSTGRES_USER}"
: "${POSTGRES_DB:?Falta POSTGRES_DB}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

log "Iniciando backup de PostgreSQL..."

docker compose \
  --env-file "$ENV_FILE" \
  -f "$COMPOSE_FILE" \
  exec -T unyx-postgres \
  pg_dump \
  -U "$POSTGRES_USER" \
  -d "$POSTGRES_DB" \
  > "$TEMP_FILE" || fail "Falló pg_dump"

[ -s "$TEMP_FILE" ] ||
  fail "El respaldo está vacío."

# Verificar encabezado del dump SQL
head -n 10 "$TEMP_FILE" |
  grep -q "PostgreSQL database dump" ||
  fail "El archivo no parece ser un dump válido."

chmod 600 "$TEMP_FILE"
mv -n "$TEMP_FILE" "$BACKUP_FILE"

[ -s "$BACKUP_FILE" ] ||
  fail "No se pudo guardar el respaldo."

log "Backup creado correctamente:"
echo "$BACKUP_FILE"

log "Tamaño:"
du -h "$BACKUP_FILE"

# Retención de 30 días
find "$BACKUP_DIR" \
  -maxdepth 1 \
  -type f \
  -name 'unyx_*.sql' \
  -mtime +30 \
  -delete

log "Limpieza de backups antiguos finalizada."
