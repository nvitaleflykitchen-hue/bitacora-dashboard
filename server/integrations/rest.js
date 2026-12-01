import { randomUUID } from 'node:crypto'
import { createGatewayClient } from './gateway.js'
import { CATALOG } from './catalog.js'
import { z } from 'zod'
import { readConfig } from '../mcp/handler.js'
import { createOAuthStore, oauthConfig, ownerAllowed } from '../mcp/oauth.js'
import { createIntegrationService, IntegrationError } from './service.js'
import { createRateLimiter } from './rate-limit.js'

export const REST_OPERATIONS = Object.freeze(Object.fromEntries(CATALOG.filter(d => d.operation === 'read').map(d => [d.route, d.name])))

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
  for (const operation of CATALOG.filter(d => d.operation !== 'read')) {
    paths['/api/v1/' + operation.route][operation.operation === 'create' ? 'post' : 'patch'] = {
      operationId: operation.name, description: operation.description + '. Requiere idempotency_key UUID; las escrituras están deshabilitadas por defecto.',
      requestBody: { required: true, content: { 'application/json': { schema: z.toJSONSchema(operation.schema) } } },
      responses: { 200: { description: 'Resultado autorizado e idempotente' }, 400: { description: 'Parámetros inválidos' }, 401: { description: 'Credencial inválida' }, 403: { description: 'Sin permiso o escrituras deshabilitadas' }, 409: { description: 'idempotency_key reutilizada con otro contenido' }, 429: { description: 'Límite global alcanzado' }, 502: { description: 'Fuente no disponible' } },
    }
  }
  return {
    openapi: '3.1.0', info: { title: 'Fly Gestión API', version: '2.0.0', description: 'Operaciones individuales con RLS, configuración vigente y claves API hash-only. Las escrituras requieren habilitación e idempotency_key. Tokens MCP no válidos en REST.' },
    security: [{ flySession: [] }], paths,
    components: {
      securitySchemes: { flySession: { type: 'http', scheme: 'bearer', bearerFormat: 'Supabase access JWT o clave API individual fly_live_'  } },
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
  clientFactory = (config, token, context, requestId) => createGatewayClient(config, context, requestId, 'api'),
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
        if (config.publicKey && (!isPublicSupabaseKey(config.publicKey) || config.publicKey === config.secret)) throw new Error('Public key required')
      } catch { throw new IntegrationError('not_configured', 503, 'API no configurada') }
      if (req.headers.host !== config.url.host || (req.headers.origin && req.headers.origin !== config.url.origin)) throw new IntegrationError('invalid_origin', 403, 'Origen no permitido')
      if (!['GET', 'POST', 'PATCH'].includes(req.method)) { res.setHeader('Allow', 'GET, POST, PATCH'); throw new IntegrationError('method_not_allowed', 405, 'Método no permitido') }
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1]
      if (!token) { res.setHeader('WWW-Authenticate', 'Bearer'); throw new IntegrationError('unauthorized', 401, 'Sesión individual requerida') }
      const store = storeFactory(config)
      const key = token.startsWith('fly_live_') ? await store.apiKey(token) : null
      const user = token.startsWith('fly_live_') ? (key ? { id: key.owner_id } : null) : await store.user(token)
      if (!user) { res.setHeader('WWW-Authenticate', 'Bearer'); throw new IntegrationError('unauthorized', 401, 'Sesión no válida') }
      if (!ownerAllowed(config, user.id)) throw new IntegrationError('forbidden', 403, 'Usuario no habilitado')
      const context = await store.access(user.id, config.sedes)
      if (context && key) context.tools = context.tools.filter(name => key.operations.includes(name))
      if (!context) throw new IntegrationError('forbidden', 403, 'Sin permisos vigentes')
      if (!limiter(user.id)) { res.setHeader('Retry-After', '60'); throw new IntegrationError('rate_limited', 429, 'Límite de consultas alcanzado') }
      const url = new URL(req.url, config.url.origin)
      if (url.pathname === '/api/v1/openapi') {
        if (req.method !== 'GET') throw new IntegrationError('method_not_allowed', 405, 'Solo GET para documentación')
        return send(200, { data: openApiDocument() })
      }
      const route = /^\/api\/v1\/([a-z-]+)$/.exec(url.pathname)?.[1]
      if (!Object.hasOwn(REST_OPERATIONS, route ?? '')) throw new IntegrationError('not_found', 404, 'Endpoint no disponible')
      const operation = CATALOG.find(d => d.route === route && d.operation === ({ GET: 'read', POST: 'create', PATCH: 'update' }[req.method]))
      if (!operation) throw new IntegrationError('method_not_allowed', 405, 'Método no disponible para este recurso')
      let input = parseQuery(url.searchParams)
      if (req.method !== 'GET') {
        if (url.search || !(req.headers['content-type'] ?? '').startsWith('application/json')) throw new IntegrationError('invalid_parameters', 400, 'Se requiere un cuerpo JSON sin parámetros en la URL')
        try {
          let raw
          if (req.body !== undefined) raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
          else {
            const chunks = []; let bytes = 0
            for await (const chunk of req) { bytes += chunk.length; if (bytes > 32768) throw new Error('Too large'); chunks.push(chunk) }
            raw = Buffer.concat(chunks).toString('utf8')
          }
          if (Buffer.byteLength(raw) > 32768) throw new Error('Too large')
          input = JSON.parse(raw)
        } catch { throw new IntegrationError('invalid_parameters', 400, 'Cuerpo inválido o demasiado grande') }
      }
      const service = createIntegrationService(clientFactory(config, token, context, requestId), { ...context, audit: event => store.audit({ ...event, userId: user.id, requestId, channel: 'api' }) })
      const result = await service.execute(operation.name, input)
      return send(200, { data: result })
    } catch (error) {
      const known = error instanceof IntegrationError
      return send(known ? error.status : 503, { error: { code: known ? error.code : 'service_unavailable', message: known ? error.message : 'Servicio no disponible' } })
    }
  }
}
