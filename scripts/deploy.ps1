<#.SYNOPSIS
  Script UNICO de despliegue de Unyx ERP (produccion y pruebas).

.DESCRIPTION
  Sube el codigo al VPS por SSH y ejecuta el despliegue del ambiente elegido.
  El ambiente decide TODO: docker compose, archivo de entorno, servicio a
  verificar y modo de integracion con Altosa.

  | Ambiente | Rama  | Compose                 | Entorno en el VPS | Altosa                          |
  |----------|-------|-------------------------|-------------------|---------------------------------|
  | prod     | main  | docker-compose.prod.yml | .env.production   | altosa (HTTP a altosa-api)      |
  | test     | dev   | docker-compose.test.yml | .env.deploy       | local (BD propia, sin Altosa)   |

  - prod exige rama main y arbol git limpio (usa -Force para saltarlo).
  - test permite cualquier rama (avisa si no es dev).
  - Al terminar verifica el modo ALTOSA_INTEGRATION_MODE dentro del contenedor.
  - Los archivos .env* NUNCA se suben: se conservan/generan en el VPS.

.EXAMPLE
  .\scripts\deploy.ps1 prod -VpsHost 203.0.113.10
  .\scripts\deploy.ps1 test -VpsHost 203.0.113.20
  .\scripts\deploy.ps1 prod -VpsHost 203.0.113.10 -Seed
  .\scripts\deploy.ps1 test -VpsHost 203.0.113.20 -PublicUrl https://dev.erp.unyxsolutions.com -NoSeed
  .\scripts\deploy.ps1 prod -VpsHost 203.0.113.10 -DryRun      # solo valida y muestra el plan

  Para no escribir la IP cada vez, define una vez (PowerShell):
    setx UNYX_PROD_HOST 203.0.113.10
    setx UNYX_TEST_HOST 203.0.113.20
  y ejecuta simplemente:  .\scripts\deploy.ps1 prod

  Requisitos locales: OpenSSH (ssh, scp) y tar (vienen con Windows 10/11).
  Requisitos remotos: Docker + Traefik; en prod ademas /opt/unyx-erp/.env.production.
#>

param(
  [Parameter(Mandatory = $true, Position = 0)]
  [ValidateSet('prod', 'test')]
  [string]$Environment,

  [string]$VpsHost = '',
  [string]$VpsUser = 'root',
  [int]$SshPort = 22,
  [string]$RemoteDir = '/opt/unyx-erp',

  # Solo test: dominio/URL publica o IP del VPS de pruebas.
  [string]$PublicUrl = '',

  [switch]$SkipUpload,

  # Solo prod (opcionales, mismas banderas que deploy-prod.sh).
  [switch]$Seed,
  [switch]$Demo,
  [switch]$NoBackup,
  [switch]$SkipBuild,

  # Solo test.
  [switch]$NoSeed,

  # Salta las guardas de rama/arbol limpio de prod.
  [switch]$Force,

  # Valida y muestra el plan sin subir ni ejecutar nada en el VPS.
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'

# ---------------------------------------------------------------------------
# 1. Configuracion por ambiente
# ---------------------------------------------------------------------------
$configs = @{
  prod = @{
    Label        = 'PRODUCCION'
    Branch       = 'main'
    ComposeFile  = 'docker-compose.prod.yml'
    EnvFile      = '.env.production'
    DeployScript = 'deploy-prod.sh'
    Service      = 'unyx-backend'
    ExpectedMode = 'altosa'
    StrictMode   = $true
    HostVar      = 'UNYX_PROD_HOST'
  }
  test = @{
    Label        = 'PRUEBAS'
    Branch       = 'dev'
    ComposeFile  = 'docker-compose.test.yml'
    EnvFile      = '.env.deploy'
    DeployScript = 'deploy-test.sh'
    Service      = 'backend'
    ExpectedMode = 'local'
    StrictMode   = $false
    HostVar      = 'UNYX_TEST_HOST'
  }
}
$cfg = $configs[$Environment]

# ---------------------------------------------------------------------------
# 2. Validaciones de parametros
# ---------------------------------------------------------------------------
if ($Environment -eq 'prod') {
  if ($NoSeed) { throw '-NoSeed solo aplica a test (en prod el seed es opt-in con -Seed).' }
  if ($PublicUrl) { throw '-PublicUrl solo aplica a test (prod usa UNYX_DOMAIN de .env.production).' }
} else {
  if ($Seed -or $Demo -or $NoBackup -or $SkipBuild) {
    throw '-Seed, -Demo, -NoBackup y -SkipBuild solo aplican a prod.'
  }
}

if (-not $VpsHost) {
  $VpsHost = [Environment]::GetEnvironmentVariable($cfg.HostVar)
}
if (-not $VpsHost) {
  throw "Falta -VpsHost (o define la variable de entorno $($cfg.HostVar))."
}
if ($VpsHost -notmatch '^[A-Za-z0-9._:-]+$') { throw "VpsHost invalido: $VpsHost" }
if ($VpsUser -notmatch '^[A-Za-z0-9._-]+$') { throw "VpsUser invalido: $VpsUser" }
if ($RemoteDir -notmatch '^/[A-Za-z0-9._/-]+$') { throw "RemoteDir invalido: $RemoteDir" }
if ($PublicUrl -and $PublicUrl -notmatch '^[A-Za-z0-9:/._-]+$') { throw "PublicUrl invalida: $PublicUrl" }

foreach ($cmd in 'ssh', 'scp', 'tar') {
  if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
    throw "No se encontro '$cmd' en PATH. Instala el cliente OpenSSH (Configuracion > Aplicaciones > Caracteristicas opcionales > Cliente OpenSSH)."
  }
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$target = "$VpsUser@$VpsHost"
$sshArgs = @('-p', "$SshPort", '-o', 'StrictHostKeyChecking=accept-new')
$scpArgs = @('-P', "$SshPort", '-o', 'StrictHostKeyChecking=accept-new')

# ---------------------------------------------------------------------------
# 3. Guardas de git (rama y arbol limpio)
# ---------------------------------------------------------------------------
$branch = ''
if (Get-Command git -ErrorAction SilentlyContinue) {
  $branch = "$(& git -C $repoRoot branch --show-current)".Trim()
  $dirty = @(& git -C $repoRoot status --porcelain)

  if ($Environment -eq 'prod') {
    if ($branch -ne $cfg.Branch -and -not $Force) {
      throw "Produccion solo se despliega desde la rama '$($cfg.Branch)' (actual: '$branch'). Usa -Force para saltarlo."
    }
    if ($dirty.Count -gt 0 -and -not $Force) {
      throw "Hay $($dirty.Count) cambio(s) sin commitear: se subirian a produccion. Haz commit o usa -Force."
    }
  } else {
    if ($branch -ne $cfg.Branch) {
      Write-Host "AVISO: pruebas se despliega normalmente desde '$($cfg.Branch)' (actual: '$branch')." -ForegroundColor Yellow
    }
    if ($dirty.Count -gt 0) {
      Write-Host "AVISO: hay $($dirty.Count) cambio(s) sin commitear que tambien se subiran." -ForegroundColor Yellow
    }
  }
} else {
  Write-Host 'AVISO: git no esta disponible; se omiten las guardas de rama.' -ForegroundColor Yellow
}

# ---------------------------------------------------------------------------
# 4. Script remoto (se genera segun el ambiente y se ejecuta como archivo)
# ---------------------------------------------------------------------------
if ($Environment -eq 'prod') {
  $flagList = @()
  if ($Seed) { $flagList += '--seed' }
  if ($Demo) { $flagList += '--demo' }
  if ($NoBackup) { $flagList += '--no-backup' }
  if ($SkipBuild) { $flagList += '--skip-build' }
  $deployArgs = ($flagList -join ' ')
} else {
  $deployArgs = ''
  if ($PublicUrl) { $deployArgs += "'$PublicUrl'" }
  if ($NoSeed) { $deployArgs += ' --no-seed' }
  $deployArgs = $deployArgs.Trim()
}

$remote = New-Object System.Collections.Generic.List[string]
$remote.Add('set -e')
$remote.Add("cd '$RemoteDir'")
if ($Environment -eq 'prod') {
  $remote.Add("test -f $($cfg.EnvFile) || { echo 'ERROR: falta $RemoteDir/$($cfg.EnvFile). Crealo desde .env.production.example antes de desplegar.'; exit 1; }")
}
$remote.Add("sed -i 's/\r`$//' deploy/*.sh")
$remote.Add('chmod +x deploy/*.sh')
$remote.Add('SUDO=""')
if ($Environment -eq 'prod') {
  $remote.Add('[ "$(id -u)" -eq 0 ] || SUDO=sudo')
}
$remote.Add("`$SUDO bash deploy/$($cfg.DeployScript) $deployArgs")

$modeCheck = @'
MODE="$($SUDO docker compose --env-file @ENVFILE@ -f @COMPOSEFILE@ exec -T @SERVICE@ printenv ALTOSA_INTEGRATION_MODE | tr -d '\r')"
echo "Modo de integracion Altosa activo: ${MODE:-desconocido} (esperado: @MODE@)"
'@
$modeCheck = $modeCheck.Replace('@ENVFILE@', $cfg.EnvFile).Replace('@COMPOSEFILE@', $cfg.ComposeFile).Replace('@SERVICE@', $cfg.Service).Replace('@MODE@', $cfg.ExpectedMode)
$remote.Add($modeCheck)
if ($cfg.StrictMode) {
  $remote.Add("[ `"`$MODE`" = '$($cfg.ExpectedMode)' ] || { echo 'ERROR: modo de integracion inesperado en produccion.'; exit 1; }")
}
$remoteScript = (($remote -join "`n") -replace "`r", '') + "`n"

# ---------------------------------------------------------------------------
# 5. Resumen / DryRun
# ---------------------------------------------------------------------------
Write-Host ''
Write-Host "==> Despliegue de $($cfg.Label)" -ForegroundColor Cyan
Write-Host "    VPS:       $target (puerto $SshPort)"
Write-Host "    Directorio: $RemoteDir"
Write-Host "    Rama:      $(if ($branch) { $branch } else { 'desconocida' })"
Write-Host "    Compose:   $($cfg.ComposeFile)  |  Entorno: $($cfg.EnvFile)"
Write-Host "    Altosa:    modo '$($cfg.ExpectedMode)'"
Write-Host "    Comando:   deploy/$($cfg.DeployScript) $deployArgs"

if ($DryRun) {
  Write-Host ''
  Write-Host '--- Script remoto que se ejecutaria ---' -ForegroundColor Yellow
  Write-Host $remoteScript
  Write-Host '(DryRun: no se subio ni ejecuto nada)' -ForegroundColor Yellow
  return
}

# ---------------------------------------------------------------------------
# 6. Subida del codigo
# ---------------------------------------------------------------------------
$remoteArchive = "/tmp/unyx-erp-$Environment.tar.gz"
if (-not $SkipUpload) {
  $archive = Join-Path $env:TEMP "unyx-erp-$Environment.tar.gz"
  if (Test-Path $archive) { Remove-Item $archive -Force }

  Write-Host '==> Empaquetando proyecto (sin node_modules, .next, dist, .git, .env* ni backups)...' -ForegroundColor Cyan
  Push-Location $repoRoot
  try {
    tar --exclude=node_modules --exclude=.next --exclude=.git --exclude=.kilo --exclude=dist `
      --exclude=backups --exclude=.env --exclude=.env.local --exclude=.env.production `
      --exclude=.env.deploy -czf $archive .
    if ($LASTEXITCODE -ne 0) { throw 'tar fallo al empaquetar el proyecto.' }
  } finally {
    Pop-Location
  }

  $sizeMb = [math]::Round((Get-Item $archive).Length / 1MB, 1)
  Write-Host "==> Paquete listo ($sizeMb MB). Subiendo a ${target}..." -ForegroundColor Cyan
  & scp @scpArgs $archive "${target}:${remoteArchive}"
  if ($LASTEXITCODE -ne 0) { throw 'scp fallo al subir el paquete.' }

  Write-Host "==> Extrayendo en $RemoteDir ..." -ForegroundColor Cyan
  $extractCmd = "mkdir -p '$RemoteDir' && tar -xzf $remoteArchive -C '$RemoteDir' && rm -f $remoteArchive"
  & ssh @sshArgs $target $extractCmd
  if ($LASTEXITCODE -ne 0) { throw 'La extraccion remota fallo.' }
}

# ---------------------------------------------------------------------------
# 7. Ejecucion remota
# ---------------------------------------------------------------------------
$localScript = Join-Path $env:TEMP "unyx-deploy-$Environment.sh"
[System.IO.File]::WriteAllText($localScript, $remoteScript, (New-Object System.Text.UTF8Encoding($false)))
$remoteScriptPath = "/tmp/unyx-deploy-$Environment.sh"
try {
  & scp @scpArgs $localScript "${target}:${remoteScriptPath}"
  if ($LASTEXITCODE -ne 0) { throw 'scp fallo al subir el script de despliegue.' }

  Write-Host "==> Ejecutando despliegue de $($cfg.Label) en el VPS (SSH)..." -ForegroundColor Cyan
  $runCmd = ('bash {0}; rc=$?; rm -f {0}; exit $rc' -f $remoteScriptPath)
  & ssh @sshArgs $target $runCmd
  if ($LASTEXITCODE -ne 0) { throw 'El despliegue remoto fallo. Revisa la salida de arriba.' }
} finally {
  Remove-Item $localScript -Force -ErrorAction SilentlyContinue
}

Write-Host ''
Write-Host "Despliegue de $($cfg.Label) completado." -ForegroundColor Green
if ($Environment -eq 'test') {
  $finalUrl = if ($PublicUrl) { $PublicUrl } else { 'https://dev.erp.unyxsolutions.com' }
  Write-Host "Link de pruebas: $finalUrl" -ForegroundColor Green
  Write-Host "Fallback por IP: http://${VpsHost}:3000" -ForegroundColor Green
}
