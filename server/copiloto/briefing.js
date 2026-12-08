import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const OWNER_EMAIL = 'nicolasvitale8@gmail.com'

function timingSafeMatch(a, b) {
  const left = Buffer.from(String(a || ''))
  const right = Buffer.from(String(b || ''))
  if (!left.length || left.length !== right.length) return false
  return crypto.timingSafeEqual(left, right)
}

function normalizeList(value, max = 30) {
  return Array.isArray(value) ? value.slice(0, max) : []
}

export function normalizeBriefingPayload(body = {}) {
  const titulo = String(body.titulo || 'Corte operativo Fly-Ops').trim().slice(0, 240)
  const agente = String(body.agente || 'Fly-Ops').trim().slice(0, 80)
  const modelo = String(body.modelo || 'OpenCode').trim().slice(0, 120)
  const resumen = String(body.resumen || '').trim().slice(0, 4000)
  const contenidoMd = String(body.contenido_md || body.contenidoMd || '').slice(0, 50000)
  const corteAt = body.corte_at && !Number.isNaN(Date.parse(body.corte_at))
    ? new Date(body.corte_at).toISOString()
    : new Date().toISOString()

  return {
    owner_email: OWNER_EMAIL,
    titulo,
    agente,
    modelo,
    resumen,
    prioridades: normalizeList(body.prioridades, 40),
    indicadores: normalizeList(body.indicadores, 30),
    proximos_cortes: normalizeList(body.proximos_cortes || body.proximosCortes, 20),
    contenido_md: contenidoMd,
    corte_at: corteAt,
  }
}

export function createCopilotoBriefingHandler({ env = process.env, supabaseFactory } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'Método no permitido' })
      return
    }

    const expectedToken = env.COPILOTO_SYNC_TOKEN || env.CORREO_DRIVE_SYNC_TOKEN
    const authHeader = req.headers?.authorization || ''
    const token = /^Bearer\s+(\S+)$/i.exec(authHeader)?.[1] || ''
    if (!expectedToken || !timingSafeMatch(token, expectedToken)) {
      res.status(401).json({ error: 'No autorizado' })
      return
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {})
    const row = normalizeBriefingPayload(body)
    if (!row.resumen && !row.contenido_md && !row.prioridades.length && !row.indicadores.length) {
      res.status(400).json({ error: 'El corte debe incluir resumen, indicadores, prioridades o contenido_md' })
      return
    }

    const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL
    const serviceKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceKey) {
      res.status(503).json({ error: 'Faltan credenciales de Supabase en el servidor' })
      return
    }

    const client = supabaseFactory
      ? supabaseFactory(supabaseUrl, serviceKey)
      : createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

    const { data, error } = await client
      .schema('bitacora')
      .from('copiloto_briefings')
      .insert({ id: crypto.randomUUID(), ...row })
      .select('id,titulo,corte_at')
      .single()

    if (error) {
      res.status(500).json({ error: error.message || 'No se pudo guardar el corte' })
      return
    }
    res.status(201).json({ ok: true, id: data.id, titulo: data.titulo, corte_at: data.corte_at })
  }
}
