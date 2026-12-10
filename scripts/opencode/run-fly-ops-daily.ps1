# Ejecuta el corte operativo diario con el agente fly-ops de OpenCode
# y publica el resultado desde PowerShell hacia /api/copiloto-briefing.

$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$logDir = Join-Path $env:LOCALAPPDATA 'FlyGestion'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
$logFile = Join-Path $logDir 'fly-ops-daily.log'

$hoy = Get-Date -Format 'dd/MM/yyyy'
$prompt = @"
Ejecutá el corte operativo diario ($hoy) para Nicolás usando ÚNICAMENTE tus herramientas MCP (supabase proyecto mixyhfdlzjarvszinytk y google_workspace). NO ejecutes comandos de shell ni escribas archivos locales.

Analizá reportes recientes (bitacora.registros), escalamientos activos, tickets críticos/flota sin responsable, tareas vencidas y vencimientos próximos (matafuegos, flota, capacitaciones).

Devolvé ÚNICAMENTE un bloque JSON válido (sin texto adicional ni punto final después de la llave de cierre) con esta estructura exacta:
{
  "titulo": "Corte operativo $hoy",
  "agente": "Fly-Ops",
  "modelo": "Nemotron 3 Ultra 550B",
  "resumen": "Resumen ejecutivo conciso del día",
  "prioridades": [{"titulo":"...","origen":"...","responsable":"...","plazo":"..."}],
  "indicadores": [{"indicador":"...","anterior":"...","actual":"...","tendencia":"..."}],
  "proximos_cortes": ["..."],
  "contenido_md": "Informe completo en markdown"
}
"@

"=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') Inicio corte diario ===" | Out-File -FilePath $logFile -Append -Encoding utf8
$rawOutput = (& opencode run --agent fly-ops --title "Corte operativo diario $hoy" $prompt 2>&1 | Out-String)
$rawOutput | Out-File -FilePath $logFile -Append -Encoding utf8

# Limpiar códigos ANSI y ubicar el objeto JSON raíz por "titulo": "Corte operativo
$clean = [regex]::Replace($rawOutput, '\x1B\[[0-9;?]*[ -/]*[@-~]', '')
$matchesTitulo = [regex]::Matches($clean, '"titulo"\s*:\s*"Corte')
if ($matchesTitulo.Count -eq 0) {
  "ERROR: No se encontró 'titulo: Corte' en la salida de fly-ops." | Out-File -FilePath $logFile -Append -Encoding utf8
  exit 1
}

$idx = $matchesTitulo[$matchesTitulo.Count - 1].Index
$start = $clean.LastIndexOf('{', $idx)
$end = $clean.LastIndexOf('}')
if ($start -lt 0 -or $end -le $start) {
  "ERROR: No se pudo delimitar el objeto JSON." | Out-File -FilePath $logFile -Append -Encoding utf8
  exit 1
}

try {
  $payloadText = $clean.Substring($start, $end - $start + 1)
  $obj = $payloadText | ConvertFrom-Json
  $jsonBody = $obj | ConvertTo-Json -Depth 12 -Compress
  $res = Invoke-RestMethod -Method Post -Uri 'https://bitacora-dashboard.vercel.app/api/copiloto-briefing' `
    -Headers @{ Authorization = 'Bearer fk-drive-sync-2026-9xM4qP7wR2vL8nK5' } `
    -ContentType 'application/json; charset=utf-8' `
    -Body ([System.Text.Encoding]::UTF8.GetBytes($jsonBody))
  "Publicado OK en AppGestión: $($res | ConvertTo-Json -Compress)" | Out-File -FilePath $logFile -Append -Encoding utf8
} catch {
  "ERROR publicando en /api/copiloto-briefing: $_" | Out-File -FilePath $logFile -Append -Encoding utf8
  exit 1
}

"=== $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') Fin OK ===" | Out-File -FilePath $logFile -Append -Encoding utf8
