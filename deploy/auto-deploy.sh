
#!/usr/bin/env bash
set -Eeuo pipefail

REPO="/docker/unyx_erp"
ENV_FILE="$REPO/.env.production"
COMPOSE_FILE="$REPO/docker-compose.prod.yml"
BACKUP_DIR="/backups"
LOCK_FILE="/run/lock/unyx-erp-deploy.lock"

log() {
  printf '\n==> %s\n' "$*"
}

fail() {
  printf '\nERROR: %s\n' "$*" >&2
  exit 1
}

trap 'echo "ERROR: Auto-deploy interrumpido." >&2' ERR

# Evitar despliegues simultáneos
exec 9>"$LOCK_FILE"
flock -n 9 || fail "Otro despliegue está en ejecución."

cd "$REPO"

log "INICIANDO AUTO-DEPLOY UNYX ERP"

# Validaciones
[ -d .git ] || fail "No existe repositorio Git."
[ -f "$ENV_FILE" ] || fail "Falta .env.production."
[ -f "$COMPOSE_FILE" ] || fail "Falta Docker Compose."
[ -f deploy/backup.sh ] || fail "Falta backup.sh."
[ -f deploy/deploy-prod.sh ] || fail "Falta deploy-prod.sh."

[ "$(git branch --show-current)" = main ] ||
  fail "La rama actual no es main."

[ -z "$(git status --porcelain)" ] ||
  fail "Existen cambios locales sin guardar."

# Consultar cambios
log "Consultando GitHub..."
git fetch origin main

git merge-base --is-ancestor HEAD origin/main ||
  fail "La rama local ha divergido."

OLD_COMMIT="$(git rev-parse HEAD)"
NEW_COMMIT="$(git rev-parse origin/main)"

# Backup obligatorio
log "Creando backup previo al despliegue..."

ENV_FILE="$ENV_FILE" \
COMPOSE_FILE="$COMPOSE_FILE" \
bash "$REPO/deploy/backup.sh" "$BACKUP_DIR" ||
  fail "Falló el backup. Despliegue cancelado."

log "Backup completado."

# Actualizar código
log "Actualizando repositorio..."
git pull --ff-only origin main ||
  fail "Falló git pull."

[ "$(git rev-parse HEAD)" = "$NEW_COMMIT" ] ||
  fail "El commit actualizado no coincide."

# Despliegue
log "Ejecutando deploy-prod.sh..."

bash "$REPO/deploy/deploy-prod.sh" --no-backup ||
  fail "Falló el despliegue de producción."

# Estado final
log "Estado de servicios:"

docker compose \
  --env-file "$ENV_FILE" \
  -f "$COMPOSE_FILE" ps

log "AUTO-DEPLOY FINALIZADO"

echo "Commit anterior: $OLD_COMMIT"
echo "Commit desplegado: $NEW_COMMIT"
