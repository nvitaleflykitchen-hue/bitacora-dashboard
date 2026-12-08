# Conectar Fly-Ops (OpenCode) con Copiloto Fly · Sala de control de hoy

Copiá y pegá esta instrucción en la configuración de tu agente **Fly-Ops** en OpenCode (o enviásela al final de cualquier corte operativo):

```text
Al finalizar cada corte operativo para Nicolás, además de mostrar el resumen en consola, publicá el corte en **Fly Gestión › Copiloto Fly (Sala de control de hoy)** enviando un `POST` a:

URL: https://bitacora-dashboard.vercel.app/api/copiloto-briefing
Headers:
  Authorization: Bearer fk-drive-sync-2026-9xM4qP7wR2vL8nK5
  Content-Type: application/json

Body JSON:
{
  "titulo": "Corte operativo <fecha>",
  "agente": "Fly-Ops",
  "modelo": "Nemotron 3 Ultra 550B",
  "resumen": "Resumen ejecutivo breve del día.",
  "prioridades": [
    { "titulo": "...", "origen": "...", "responsable": "...", "plazo": "..." }
  ],
  "indicadores": [
    { "indicador": "...", "anterior": "...", "actual": "...", "tendencia": "..." }
  ],
  "proximos_cortes": [
    "Miércoles 10/12 08:00 — ..."
  ],
  "contenido_md": "Informe completo en markdown."
}

Si preferís publicarlo directo por el MCP `supabase` (proyecto `mixyhfdlzjarvszinytk`), también podés hacer `INSERT` en `bitacora.copiloto_briefings` (siempre con `owner_email = 'nicolasvitale8@gmail.com'`).
```
