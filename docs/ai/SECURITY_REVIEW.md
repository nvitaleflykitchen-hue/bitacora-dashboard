# Revisión de seguridad del onboarding

Fecha: 2026-12-04. Lectura de API GitHub, git ls-files y escaneo local por patrones; sin cambios remotos críticos.

| Hallazgo | Evidencia | Acción pendiente |
|---|---|---|
| Repositorio público | API repo: visibility=public | Decidir con propietario privacidad; no modificada |
| main desprotegida | API branches/main/protection: Branch not protected; rulesets: [] | Aprobar y aplicar protección con PR y check calidad, restricciones de force-push/borrado y revisión |
| CLI del usuario es administradora | gh API muestra admin=true; conector GitHub de Codex declara solo lectura | Usar identidad separada/restringida para Antigravity; capacidades del conector no limitan CLI |
| Datos personales en documentación histórica | HANDOFF.md contiene referencias identificables a personal y asuntos laborales | Revisar/sanear con propietario; no reproducir valores ni reescribir historial unilateralmente |
| Claves públicas anon en scripts oneoff | check_constraint.mjs, get_sedes.mjs, insert_capas.mjs, línea 4; payload indica anon del proyecto correcto | No son claves privilegiadas; retirar hardcode en tarea separada y revisar RLS. No ejecutar scripts oneoff como pruebas |
| Ignorados incompletos | .env y archivos MCP no cubiertos antes | Se amplió .gitignore en esta rama para entornos, MCP local y formatos de claves. No elimina archivos ya rastreados ni historial |
| Workflows ignorados | .github/workflows/ en .gitignore, aunque ci.yml ya está rastreado | Conservar por ahora; revisar antes de añadir CI para no creer que un archivo nuevo quedó versionado |
| Sin staging | README/AGENTS/.env.example | Preparar entorno aislado separado antes de escrituras de pruebas |

Secret Scanning y Push Protection están habilitados; API de alertas devolvió [] al corte. Dependabot security updates está deshabilitado. No se modificaron esas opciones. El escaneo de archivos rastreados detectó tres JWT anon, sin coincidencias de claves privadas, PAT de GitHub ni sb_secret con los patrones usados. No es auditoría completa del historial ni detecta toda contraseña embebida, formatos binarios o secretos revocados. Gitignore no impide git add -f ni publicación accidental de datos en documentos.

No rotar claves públicas automáticamente ni prometer seguridad porque no hay alertas. Si aparece un secreto privilegiado real, parar su reproducción, registrar ubicación sin valor, pedir revocación/rotación al propietario y coordinar saneamiento histórico autorizado. No alterar controles de producción ni usar credenciales existentes para evitar bloqueos de acceso.
