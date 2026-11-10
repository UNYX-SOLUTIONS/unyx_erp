
#!/usr/bin/env bash
set -Eeuo pipefail

REPO="/docker/unyx_erp"
ENV_FILE="$REPO/.env.production"
COMPOSE_FILE="$REPO/docker-compose.prod.yml"
BACKUP_SCRIPT="/opt/unyx-deploy/backup.sh"
BACKUP_DIR="/backups"
LOCK_FILE="/run/lock/unyx-erp-deploy.lock"

log() {
  printf '\n==> %s\n' "$*"
}

fail() {
  printf '\nERROR: %s\n' "$*" >&2
  exit 1
}

trap 'echo "Despliegue fallido" >&2' ERR

# Evitar ejecuciones simultáneas
exec 9>"$LOCK_FILE"
flock -n 9 || fail "Otro despliegue está activo."

cd "$REPO"

# Validaciones
[ "$(id -u)" -eq 0 ] ||
  fail "Requiere ejecución privilegiada."

[ -f "$ENV_FILE" ] ||
  fail "Falta configuración de producción."

[ -f "$COMPOSE_FILE" ] ||
  fail "Falta Docker Compose."

[ -f "$BACKUP_SCRIPT" ] ||
  fail "Falta script de respaldo."

[ "$(git branch --show-current)" = main ] ||
  fail "La rama actual no es main."

[ -z "$(git status --porcelain)" ] ||
  fail "Existen cambios locales."

# Consultar GitHub
log "Consultando rama main..."
git fetch origin main

git merge-base --is-ancestor HEAD origin/main ||
  fail "Historial Git divergente."

OLD_COMMIT="$(git rev-parse HEAD)"
NEW_COMMIT="$(git rev-parse origin/main)"

# Respaldo obligatorio
log "Creando respaldo previo..."

ENV_FILE="$ENV_FILE" \
COMPOSE_FILE="$COMPOSE_FILE" \
bash "$BACKUP_SCRIPT" "$BACKUP_DIR" ||
  fail "Backup fallido. Despliegue cancelado."

log "Backup completado."

# Actualizar repositorio
log "Actualizando código..."

git pull --ff-only origin main ||
  fail "Error actualizando Git."

[ "$(git rev-parse HEAD)" = "$NEW_COMMIT" ] ||
  fail "Commit inesperado."

# Despliegue existente
log "Desplegando UNYX ERP..."

bash "$REPO/deploy/deploy-prod.sh" --no-backup ||
  fail "Error en despliegue."

# Estado final
docker compose \
  --env-file "$ENV_FILE" \
  -f "$COMPOSE_FILE" ps

log "Despliegue finalizado."
echo "Anterior: $OLD_COMMIT"
echo "Actual: $NEW_COMMIT"
