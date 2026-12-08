/**
 * Google Apps Script — Sincronizador automático de Correos desde Google Drive a Fly Gestión
 *
 * Carpetas configuradas:
 * - RECIBIDOS: https://drive.google.com/drive/folders/1uXX38rMUw_BaAxwDBMJJr2HIKQcr8RaA
 * - ENVIADOS:  https://drive.google.com/drive/folders/1Yvlrgu0wmS1cgPQpklcFAIsncBF8E6V0
 *
 * Pasos de instalación (una sola vez, 2 minutos):
 * 1. Entrá a https://script.google.com con la cuenta de Google que tiene acceso a esas dos carpetas.
 * 2. Creá un proyecto nuevo, pegá este archivo completo y verificá `SYNC_TOKEN`.
 * 3. Ejecutá `sincronizarCorreosDrive` una vez para autorizar permisos de Google Drive.
 * 4. En "Activadores" (ícono de reloj a la izquierda), creá un activador por tiempo para `sincronizarCorreosDrive` cada 10 minutos.
 */

const FLY_GESTION_SYNC_URL = 'https://bitacora-dashboard.vercel.app/api/correo-drive-sync'
const SYNC_TOKEN = 'PEGAR_AQUI_CORREO_DRIVE_SYNC_TOKEN'

const CARPETAS_DRIVE = [
  { id: '1uXX38rMUw_BaAxwDBMJJr2HIKQcr8RaA', carpeta: 'recibidos' },
  { id: '1Yvlrgu0wmS1cgPQpklcFAIsncBF8E6V0', carpeta: 'enviados' },
]

// Límite seguro por ejecución (Google Apps Script corta a los 6 min);
// si hay mucho historial, retoma automáticamente en la próxima corrida de 10 min.
const MAX_EXECUTION_MS = 260000

function sincronizarCorreosDrive() {
  const startedAt = Date.now()
  const props = PropertiesService.getScriptProperties()
  const stats = { encontrados: 0, yaSincronizados: 0, enviados: 0, errores: 0, carpetasRecorridas: 0, cortadoPorTiempo: false }

  for (const item of CARPETAS_DRIVE) {
    if (Date.now() - startedAt > MAX_EXECUTION_MS) {
      stats.cortadoPorTiempo = true
      break
    }
    const rootFolder = DriveApp.getFolderById(item.id)
    const queue = [rootFolder]

    while (queue.length > 0) {
      if (Date.now() - startedAt > MAX_EXECUTION_MS) {
        stats.cortadoPorTiempo = true
        break
      }

      const folder = queue.shift()
      stats.carpetasRecorridas += 1

      const subFolders = folder.getFolders()
      while (subFolders.hasNext()) {
        queue.push(subFolders.next())
      }

      const files = folder.getFiles()
      while (files.hasNext()) {
        if (Date.now() - startedAt > MAX_EXECUTION_MS) {
          stats.cortadoPorTiempo = true
          break
        }

        const rawFile = files.next()
        const file = resolverArchivo_(rawFile)
        if (!file) continue

        stats.encontrados += 1
        const fileId = file.getId()
        const propKey = `synced_${item.carpeta}_${fileId}`
        if (props.getProperty(propKey)) {
          stats.yaSincronizados += 1
          continue
        }

        const payload = extraerCorreoDesdeArchivo_(file, item.carpeta)
        const res = UrlFetchApp.fetch(FLY_GESTION_SYNC_URL, {
          method: 'post',
          contentType: 'application/json',
          headers: { Authorization: `Bearer ${SYNC_TOKEN}` },
          payload: JSON.stringify(payload),
          muteHttpExceptions: true,
        })

        const code = res.getResponseCode()
        if (code >= 200 && code < 300) {
          props.setProperty(propKey, new Date().toISOString())
          stats.enviados += 1
        } else {
          stats.errores += 1
          Logger.log(`Error sincronizando ${file.getName()} (${code}): ${res.getContentText()}`)
        }
      }
    }
  }

  Logger.log(`Resumen Drive Sync: ${JSON.stringify(stats)}`)
}

function resolverArchivo_(file) {
  try {
    if (file.getMimeType() === 'application/vnd.google-apps.shortcut') {
      const targetId = file.getTargetId && file.getTargetId()
      return targetId ? DriveApp.getFileById(targetId) : null
    }
    return file
  } catch (err) {
    Logger.log(`No se pudo resolver acceso directo ${file.getName()}: ${err}`)
    return null
  }
}

function extraerCorreoDesdeArchivo_(file, carpeta) {
  const name = file.getName()
  const mime = file.getMimeType()
  let text = ''
  if (mime === MimeType.GOOGLE_DOCS) {
    text = DocumentApp.openById(file.getId()).getBody().getText()
  } else if (mime.indexOf('text/') === 0 || /\.eml$/i.test(name) || mime === 'message/rfc822') {
    text = file.getBlob().getDataAsString('UTF-8')
  }

  const header = (key, fallback = '') => {
    const m = new RegExp(`^${key}:\\s*(.+)$`, 'im').exec(text)
    return m ? m[1].trim() : fallback
  }

  const asunto = header('Subject', name.replace(/\.(eml|txt|pdf)$/i, ''))
  const remitente = header('From', carpeta === 'enviados' ? 'Enviado desde Fly Kitchen' : 'Correo en Drive')
  const destinatarios = header('To', '')
  const fechaHeader = header('Date', '')
  const fechaCorreo = fechaHeader && !Number.isNaN(Date.parse(fechaHeader))
    ? new Date(fechaHeader).toISOString()
    : file.getDateCreated().toISOString()

  const sep = text.indexOf('\n\n')
  const cuerpo = (sep > 0 ? text.slice(sep + 2) : text).slice(0, 30000)

  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, `${carpeta}|${file.getId()}|${name}`)
  const sha256 = digest.map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('')

  return {
    carpeta,
    archivoNombre: name,
    driveFileId: file.getId(),
    driveUrl: file.getUrl(),
    sha256,
    asunto,
    remitente,
    destinatarios,
    fechaCorreo,
    cuerpo,
    adjuntos: [],
  }
}
