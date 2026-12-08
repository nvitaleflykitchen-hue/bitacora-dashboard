import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

function timingSafeMatch(a, b) {
  const left = Buffer.from(String(a || ''))
  const right = Buffer.from(String(b || ''))
  if (!left.length || left.length !== right.length) return false
  return crypto.timingSafeEqual(left, right)
}

export function classifyDriveEmail({ asunto = '', cuerpo = '' }) {
  const text = `${asunto} ${cuerpo}`.toLowerCase()
  let tipo = 'otro'
  if (/presupuesto|cotizaci[oó]n|factura|orden de compra/.test(text)) tipo = 'presupuesto'
  else if (/aprobaci[oó]n|aprobado|autorizad/.test(text)) tipo = 'aprobacion'
  else if (/cierre|finalizad|resuelto|completad/.test(text)) tipo = 'cierre'
  else if (/seguimiento|avance|revisi[oó]n|recordatorio/.test(text)) tipo = 'seguimiento'
  else if (/solicitud|reclamo|pedido|urgente|reparaci[oó]n|cobertura/.test(text)) tipo = 'solicitud'

  const cleanBody = String(cuerpo || '')
    .replace(/\s+/g, ' ')
    .trim()
  const resumen = cleanBody
    ? cleanBody.slice(0, 180) + (cleanBody.length > 180 ? '…' : '')
    : String(asunto || 'Correo importado desde Google Drive').slice(0, 180)
  return { tipo, resumen }
}

function normalizeEmailPayload(body = {}) {
  const carpeta = String(body.carpeta || '').toLowerCase() === 'enviados' ? 'enviados' : 'recibidos'
  const asunto = String(body.asunto || body.archivoNombre || 'Sin asunto').trim().slice(0, 500)
  const remitente = String(body.remitente || 'Remitente en Drive').trim().slice(0, 300)
  const destinatarios = Array.isArray(body.destinatarios)
    ? body.destinatarios.map(d => String(d).trim()).filter(Boolean).slice(0, 50)
    : String(body.destinatarios || '').split(',').map(d => d.trim()).filter(Boolean).slice(0, 50)
  const cuerpo = String(body.cuerpo || '').slice(0, 50000)
  const originalPath = String(body.driveUrl || (body.driveFileId ? `https://drive.google.com/file/d/${body.driveFileId}/view` : body.archivoNombre || 'drive')).trim().slice(0, 1000)
  const rawHash = String(body.sha256 || '').toLowerCase()
  const sha256 = /^[a-f0-9]{64}$/.test(rawHash)
    ? rawHash
    : crypto.createHash('sha256').update(`${carpeta}|${originalPath}|${asunto}|${remitente}`).digest('hex')
  const fechaCorreo = body.fechaCorreo && !Number.isNaN(Date.parse(body.fechaCorreo))
    ? new Date(body.fechaCorreo).toISOString()
    : new Date().toISOString()
  const adjuntos = Array.isArray(body.adjuntos) ? body.adjuntos.slice(0, 20) : []
  return {
    carpeta,
    sha256,
    message_id: String(body.messageId || body.driveFileId || '').slice(0, 300),
    asunto,
    remitente,
    destinatarios,
    fecha_correo: fechaCorreo,
    cuerpo,
    original_path: originalPath,
    adjuntos,
    buzonNombre: String(body.buzonNombre || '').trim(),
  }
}

export function createDriveSyncHandler({ env = process.env, supabaseFactory } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Método no permitido' })
      return
    }
    const expectedToken = env.CORREO_DRIVE_SYNC_TOKEN
    const authHeader = req.headers?.authorization || ''
    const token = /^Bearer\s+(\S+)$/i.exec(authHeader)?.[1] || ''
    if (!expectedToken || !timingSafeMatch(token, expectedToken)) {
      res.status(401).json({ error: 'No autorizado' })
      return
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
    const normalized = normalizeEmailPayload(body)
    const { tipo, resumen } = classifyDriveEmail(normalized)

    const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL
    const serviceKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceKey) {
      res.status(503).json({ error: 'Faltan credenciales de Supabase en el servidor' })
      return
    }

    const client = supabaseFactory
      ? supabaseFactory(supabaseUrl, serviceKey)
      : createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const db = client.schema('bitacora')

    const { data: buzones, error: buzonErr } = await db
      .from('correo_buzones')
      .select('id,nombre')
      .eq('activo', true)
      .order('nombre')
    if (buzonErr || !buzones?.length) {
      res.status(500).json({ error: 'No hay buzones activos configurados' })
      return
    }

    const targetBuzon = (normalized.buzonNombre && buzones.find(b => b.nombre.toLowerCase().includes(normalized.buzonNombre.toLowerCase()))) || buzones[0]
    const { data: existing } = await db
      .from('correos')
      .select('id')
      .eq('buzon_id', targetBuzon.id)
      .eq('sha256', normalized.sha256)
      .maybeSingle()

    if (existing?.id) {
      res.status(200).json({ ok: true, deduplicated: true, id: existing.id })
      return
    }

    const correoId = crypto.randomUUID()
    const storagePath = `${targetBuzon.id}/${correoId}/original.eml`
    const driveRefs = /^https:\/\//i.test(normalized.original_path) ? [normalized.original_path] : []

    const { data: inserted, error: insertErr } = await db
      .from('correos')
      .insert({
        id: correoId,
        buzon_id: targetBuzon.id,
        carpeta: normalized.carpeta,
        sha256: normalized.sha256,
        message_id: normalized.message_id,
        referencias: driveRefs,
        asunto: normalized.asunto,
        remitente: normalized.remitente,
        destinatarios: normalized.destinatarios,
        fecha_correo: normalized.fecha_correo,
        cuerpo: normalized.cuerpo,
        original_path: storagePath,
        adjuntos: normalized.adjuntos,
        estado: 'pendiente',
        tipo,
        resumen,
        ai_estado: 'lista',
        ai_modelo: 'drive-sync',
      })
      .select('id,carpeta,tipo')
      .single()

    if (insertErr) {
      res.status(500).json({ error: insertErr.message || 'No se pudo guardar el correo' })
      return
    }
    res.status(201).json({ ok: true, id: inserted.id, carpeta: inserted.carpeta, tipo: inserted.tipo })
  }
}
