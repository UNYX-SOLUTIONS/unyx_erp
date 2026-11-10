
#!/usr/bin/env bash
set -Eeuo pipefail

REPO_DIR="/docker/unyx_erp"
ENV_FILE="$REPO_DIR/.env.production"
COMPOSE_FILE="$REPO_DIR/docker-compose.prod.yml"
BACKUP_DIR="/backups"
LOCK_FILE="/var/lock/unyx-erp-deploy.lock"

log() {
  printf '\n==> %s\n' "$*"
}

fail() {
  printf '\nERROR: %s\n' "$*" >&2
  exit 1
}

trap 'echo "ERROR: Despliegue interrumpido en línea $LINENO" >&2' ERR

# 1. Bloquear ejecuciones simultáneas
exec 9>"$LOCK_FILE"
flock -n 9 || fail "Ya existe un despliegue en ejecución."

cd "$REPO_DIR"

log "INICIANDO AUTO-DEPLOY UNYX ERP"

# 2. Verificaciones iniciales
[ -d ".git" ] || fail "No existe repositorio Git."
[ -f "$ENV_FILE" ] || fail "Falta .env.production."
[ -f "$COMPOSE_FILE" ] || fail "Falta docker-compose.prod.yml."
[ -f "deploy/backup.sh" ] || fail "Falta deploy/backup.sh."
[ -f "deploy/deploy-prod.sh" ] || fail "Falta deploy-prod.sh."

[ "$(git branch --show-current)" = "main" ] ||
  fail "La rama actual no es main."

if [ -n "$(git status --porcelain)" ]; then
  fail "Existen cambios locales sin guardar."
fi

# 3. Consultar GitHub sin modificar archivos
log "Consultando cambios en GitHub..."
git fetch origin main

git merge-base --is-ancestor HEAD origin/main ||
  fail "La rama local ha divergido de origin/main."

LOCAL_COMMIT="$(git rev-parse HEAD)"
REMOTE_COMMIT="$(git rev-parse origin/main)"

if [ "$LOCAL_COMMIT" = "$REMOTE_COMMIT" ]; then
  log "No existen cambios nuevos. Despliegue omitido."
  exit 0
fi

# 4. Backup ANTES de actualizar el código
log "Creando backup obligatorio de PostgreSQL..."

mkdir -p "$BACKUP_DIR"

ENV_FILE="$ENV_FILE" \
COMPOSE_FILE="$COMPOSE_FILE" \
bash "$REPO_DIR/deploy/backup.sh" "$BACKUP_DIR" ||
  fail "Falló el backup. Despliegue cancelado."

log "Backup finalizado correctamente."

# 5. Actualizar código
log "Actualizando rama main..."

git pull --ff-only origin main ||
  fail "Falló git pull. No se ejecutará Docker."

log "Código actualizado."

# 6. Ejecutar despliegue existente
# El backup ya se realizó antes del git pull.
log "Ejecutando despliegue de producción..."

bash "$REPO_DIR/deploy/deploy-prod.sh" --no-backup ||
  fail "Falló deploy-prod.sh."

# 7. Mostrar estado final
log "Estado de servicios:"

docker compose \
  --env-file "$ENV_FILE" \
  -f "$COMPOSE_FILE" ps

log "AUTO-DEPLOY FINALIZADO CORRECTAMENTE"

echo "Commit anterior: $LOCAL_COMMIT"
echo "Commit desplegado: $(git rev-parse HEAD)"
