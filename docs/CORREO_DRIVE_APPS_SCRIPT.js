/**
 * Google Apps Script — Sincronizador automático de Correos desde Google Drive a Fly Gestión
 *
 * Carpetas configuradas:
 * - RECIBIDOS: https://drive.google.com/drive/folders/1uXX38rMUw_BaAxwDBMJJr2HIKQcr8RaA
 * - ENVIADOS:  https://drive.google.com/drive/folders/1Yvlrgu0wmS1cgPQpklcFAIsncBF8E6V0
 *
 * Pasos de instalación (una sola vez, 2 minutos):
 * 1. Entrá a https://script.google.com con la cuenta de Google que tiene acceso a esas dos carpetas.
 * 2. Creá un proyecto nuevo, pegá este archivo completo y reemplazá `SYNC_TOKEN` por el valor de `CORREO_DRIVE_SYNC_TOKEN` configurado en Vercel.
 * 3. Ejecutá `sincronizarCorreosDrive()` una vez para autorizar permisos de Google Drive.
 * 4. En "Activadores" (ícono de reloj a la izquierda), creá un activador por tiempo para `sincronizarCorreosDrive` cada 5 o 10 minutos.
 */

const FLY_GESTION_SYNC_URL = 'https://bitacora-dashboard.vercel.app/api/correo-drive-sync'
const SYNC_TOKEN = 'PEGAR_AQUI_CORREO_DRIVE_SYNC_TOKEN'

const CARPETAS_DRIVE = [
  { id: '1uXX38rMUw_BaAxwDBMJJr2HIKQcr8RaA', carpeta: 'recibidos' },
  { id: '1Yvlrgu0wmS1cgPQpklcFAIsncBF8E6V0', carpeta: 'enviados' },
]

function sincronizarCorreosDrive() {
  const props = PropertiesService.getScriptProperties()
  for (const item of CARPETAS_DRIVE) {
    const folder = DriveApp.getFolderById(item.id)
    const files = folder.getFiles()
    while (files.hasNext()) {
      const file = files.next()
      const fileId = file.getId()
      const propKey = `synced_${item.carpeta}_${fileId}`
      if (props.getProperty(propKey)) continue

      const payload = extraerCorreoDesdeArchivo_(file, item.carpeta)
      const res = UrlFetchApp.fetch(FLY_GESTION_SYNC_URL, {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: `Bearer ${SYNC_TOKEN}` },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true,
      })

      if (res.getResponseCode() >= 200 && res.getResponseCode() < 300) {
        props.setProperty(propKey, new Date().toISOString())
      } else {
        Logger.log(`Error sincronizando ${file.getName()}: ${res.getResponseCode()} ${res.getContentText()}`)
      }
    }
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
