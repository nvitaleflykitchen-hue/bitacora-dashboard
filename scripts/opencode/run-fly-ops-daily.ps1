# Ejecuta el corte operativo diario con el agente fly-ops de OpenCode
# y publica el resultado en AppGestión (bitacora.copiloto_briefings).

$ErrorActionPreference = 'Continue'
$logDir = Join-Path $env:LOCALAPPDATA 'FlyGestion'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
$logFile = Join-Path $logDir 'fly-ops-daily.log'

$hoy = Get-Date -Format 'dd/MM/yyyy'
$prompt = @"
Ejecutá el corte operativo diario ($hoy) para Nicolás usando tus herramientas MCP (supabase proyecto mixyhfdlzjarvszinytk y google_workspace). Analizá reportes recientes, escalamientos activos, tickets críticos/flota sin responsable, tareas vencidas y vencimientos próximos (capacitaciones, matafuegos, documentación). Luego publicá el corte en bitacora.copiloto_briefings (owner_email='nicolasvitale8@gmail.com', titulo='Corte operativo diario $hoy', agente='Fly-Ops', modelo='Nemotron 3 Ultra 550B', resumen, prioridades, indicadores, proximos_cortes, contenido_md).
"@

"=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') Inicio corte diario ===" | Out-File -FilePath $logFile -Append -Encoding utf8
& opencode run --agent fly-ops --title "Corte operativo diario $hoy" $prompt *>> $logFile
"=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') Fin (exit $LASTEXITCODE) ===" | Out-File -FilePath $logFile -Append -Encoding utf8
