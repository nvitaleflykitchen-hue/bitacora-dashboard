import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { readConfig, readOnlyFetch } from '../mcp/handler.js'
import { createOAuthStore, oauthConfig } from '../mcp/oauth.js'
import { createIntegrationService, IntegrationError } from './service.js'
import { createRateLimiter } from './rate-limit.js'

export const REST_OPERATIONS = Object.freeze({
  auditorias: 'get_auditorias',
  'acciones-capa': 'get_capa_acciones',
  'novedades-cadena-frio': 'get_registros_temperatura',
  checklists: 'get_checklists',
})

export function isPublicSupabaseKey(key) {
  if (typeof key !== 'string') return false
  if (key.startsWith('sb_publishable_') && key.length > 15) return true
  try { return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString('utf8')).role === 'anon' }
  catch { return false }
}

export function openApiDocument() {
  const catalog = createIntegrationService(null, { sedes: [1], tools: Object.values(REST_OPERATIONS) }).list()
  const paths = Object.fromEntries(Object.entries(REST_OPERATIONS).map(([route, name]) => {
    const operation = catalog.find(item => item.name === name)
    const schema = z.toJSONSchema(operation.schema)
    return [`/api/v1/${route}`, { get: {
      operationId: name, description: operation.description,
      parameters: Object.entries(schema.properties).map(([key, value]) => ({ name: key, in: 'query', required: false, schema: value })),
      responses: {
        200: { description: 'Página autorizada, orden descendente por fecha e ID', content: { 'application/json': { schema: { type: 'object', required: ['request_id', 'data'], properties: { request_id: { type: 'string', format: 'uuid' }, data: { type: 'object', properties: { datos: { type: 'array', items: { type: 'object' } }, has_more: { type: 'boolean' }, next_offset: { type: ['integer', 'null'] } } } } } } } },
        ...Object.fromEntries([400, 401, 403, 404, 405, 429, 502, 503].map(status => [status, { description: 'Error normalizado; sin datos internos', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } }])),
      },
    } }]
  }))
  return {
    openapi: '3.1.0', info: { title: 'Fly Gestión API', version: '1.0.0', description: 'Primera etapa de consultas. Sesión individual de Fly Gestión, habilitación explícita y RLS. No acepta tokens MCP ni claves compartidas.' },
    security: [{ flySession: [] }], paths,
    components: {
      securitySchemes: { flySession: { type: 'http', scheme: 'bearer', bearerFormat: 'Supabase access JWT' } },
      schemas: { Error: { type: 'object', required: ['request_id', 'error'], properties: { request_id: { type: 'string' }, error: { type: 'object', required: ['code', 'message'], properties: { code: { type: 'string' }, message: { type: 'string' } } } } } },
    },
  }
}

export function parseQuery(searchParams) {
  const result = {}
  for (const [key, value] of searchParams) {
    if (Object.hasOwn(result, key)) throw new IntegrationError('invalid_parameters', 400, 'Parámetro duplicado')
    if (['escala_id', 'limite', 'offset'].includes(key)) {
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value))) throw new IntegrationError('invalid_parameters', 400, 'Parámetro numérico inválido')
      result[key] = Number(value)
    } else Object.defineProperty(result, key, { value, enumerable: true })
  }
  return result
}

export function createRestHandler({
  env = process.env,
  storeFactory = createOAuthStore,
  limiter = createRateLimiter(),
  clientFactory = (config, token) => createClient(env.SUPABASE_URL, config.publicKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` }, fetch: readOnlyFetch() },
  }),
} = {}) {
  return async (req, res) => {
    const requestId = randomUUID()
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Request-Id', requestId)
    const send = (status, value) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ request_id: requestId, ...value })) }
    try {
      if (env.INTEGRATIONS_REST_ENABLED !== 'true') throw new IntegrationError('not_enabled', 503, 'API de integraciones no habilitada')
      let config
      try {
        config = oauthConfig(env, readConfig(env))
        config.publicKey = env.SUPABASE_PUBLISHABLE_KEY
        if (!isPublicSupabaseKey(config.publicKey) || config.publicKey === config.secret) throw new Error('Public key required')
      } catch { throw new IntegrationError('not_configured', 503, 'API no configurada') }
      if (req.headers.host !== config.url.host || (req.headers.origin && req.headers.origin !== config.url.origin)) throw new IntegrationError('invalid_origin', 403, 'Origen no permitido')
      if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); throw new IntegrationError('method_not_allowed', 405, 'Solo consultas GET') }
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1]
      if (!token) { res.setHeader('WWW-Authenticate', 'Bearer'); throw new IntegrationError('unauthorized', 401, 'Sesión individual requerida') }
      const store = storeFactory(config)
      const user = await store.user(token)
      if (!user) { res.setHeader('WWW-Authenticate', 'Bearer'); throw new IntegrationError('unauthorized', 401, 'Sesión no válida') }
      if (!config.owners.includes(user.id)) throw new IntegrationError('forbidden', 403, 'Usuario no habilitado')
      const context = await store.access(user.id, config.sedes)
      if (!context) throw new IntegrationError('forbidden', 403, 'Sin permisos vigentes')
      if (!limiter(user.id)) { res.setHeader('Retry-After', '60'); throw new IntegrationError('rate_limited', 429, 'Límite de consultas alcanzado') }
      const url = new URL(req.url, config.url.origin)
      if (url.pathname === '/api/v1/openapi') return send(200, { data: openApiDocument() })
      const route = /^\/api\/v1\/([a-z-]+)$/.exec(url.pathname)?.[1]
      if (!Object.hasOwn(REST_OPERATIONS, route ?? '')) throw new IntegrationError('not_found', 404, 'Endpoint no disponible')
      const service = createIntegrationService(clientFactory(config, token), { ...context, audit: event => store.audit({ ...event, userId: user.id, requestId, channel: 'api' }) })
      const result = await service.execute(REST_OPERATIONS[route], parseQuery(url.searchParams))
      return send(200, { data: result })
    } catch (error) {
      const known = error instanceof IntegrationError
      return send(known ? error.status : 503, { error: { code: known ? error.code : 'service_unavailable', message: known ? error.message : 'Servicio no disponible' } })
    }
  }
}
