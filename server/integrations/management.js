import { randomUUID } from 'node:crypto'
import { readConfig } from '../mcp/handler.js'
import { createOAuthStore, oauthConfig, ownerAllowed } from '../mcp/oauth.js'
import { createRateLimiter } from './rate-limit.js'
import { managementAction, prepareCredential } from './credentials.js'
import { CATALOG, FUNCTIONAL_PROFILES } from './catalog.js'
import { IntegrationError } from './service.js'

export function createManagementHandler({ env = process.env, storeFactory = createOAuthStore, limiter = createRateLimiter() } = {}) {
  return async (req, res) => {
    const requestId = randomUUID()
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Request-Id', requestId)
    const send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ request_id: requestId, ...body })) }
    try {
      let config
      try {
        if (env.MCP_OAUTH_ENABLED !== 'true') throw new Error('Disabled')
        config = oauthConfig(env, readConfig(env))
      } catch { throw new IntegrationError('not_configured', 503, 'Integraciones no configuradas') }
      if (req.headers.host !== config.url.host || (req.headers.origin && req.headers.origin !== config.url.origin)) throw new IntegrationError('invalid_origin', 403, 'Origen no permitido')
      if (!['GET', 'POST'].includes(req.method)) { res.setHeader('Allow', 'GET, POST'); throw new IntegrationError('method_not_allowed', 405, 'Método no permitido') }
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1]
      const store = storeFactory(config), user = token ? await store.user(token) : null
      if (!user) throw new IntegrationError('unauthorized', 401, 'Iniciá sesión en Fly Gestión')
      const snapshot = store.management ? await store.management(user.id, 'snapshot', {}, requestId) : null
      const context = await store.access(user.id, config.sedes)
      if (!context && !snapshot) throw new IntegrationError('forbidden', 403, 'Sin permisos vigentes')
      const isAdmin = snapshot ? snapshot.is_admin : context.role === 'admin'
      // An owner with a valid application profile can revoke their own grant
      // after removal from the allowlist; an admin can revoke any grant.
      if (!limiter(user.id)) { res.setHeader('Retry-After', '60'); throw new IntegrationError('rate_limited', 429, 'Demasiadas solicitudes') }
      if (req.method === 'GET') return send(200, { data: {
        mcp_url: config.url.href, rest_enabled: env.INTEGRATIONS_REST_ENABLED === 'true',
        enabled: ownerAllowed(config, user.id) && Boolean(context), tools: ownerAllowed(config, user.id) ? context?.tools ?? [] : [],
        ...(snapshot ?? {}),
        functional_profiles: FUNCTIONAL_PROFILES,
        catalog: CATALOG.map(({ schema, ...entry }) => ({ ...entry, input_fields: Object.keys(schema.shape) })),
        connections: await store.connections(user.id, isAdmin), limit: 50,
      } })
      if (req.headers.origin !== config.url.origin) throw new IntegrationError('invalid_origin', 403, 'Origen no permitido')
      if (!(req.headers['content-type'] ?? '').toLowerCase().startsWith('application/json')) throw new IntegrationError('invalid_body', 415, 'Se requiere JSON')
      let body
      try {
        let raw
        if (req.body !== undefined) raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
        else {
          const chunks = []; let bytes = 0
          for await (const chunk of req) { bytes += chunk.length; if (bytes > 32768) throw new Error('Too large'); chunks.push(chunk) }
          raw = Buffer.concat(chunks).toString('utf8')
        }
        if (Buffer.byteLength(raw) > 32768) throw new Error('Too large')
        body = JSON.parse(raw)
        body = managementAction.parse(body)
      } catch { throw new IntegrationError('invalid_body', 400, 'Solicitud inválida') }
      if (body.action !== 'revoke') {
        const { action, ...args } = body
        if (['assign', 'configure', 'settings'].includes(action) && !isAdmin) throw new IntegrationError('forbidden', 403, 'Se requiere administración')
        if (action === 'issue_key') {
          const prepared = prepareCredential(body)
          await store.management(user.id, action, prepared.row, requestId)
          return send(200, { data: { delivery: prepared.delivery } })
        }
        return send(200, { data: await store.management(user.id, action, args, requestId) })
      }
      const revoked = await store.revokeConnection(body.id, user.id, isAdmin)
      if (!revoked) throw new IntegrationError('not_found', 404, 'Autorización no disponible')
      await store.audit({ userId: user.id, requestId, channel: 'app', operation: 'revoke_connection', outcome: 'success' })
      return send(200, { data: { revoked: true } })
    } catch (error) {
      if (error.integrationStatus === 403) return send(403, { error: { code: 'forbidden', message: 'Cambio no autorizado. Tu acceso o configuración deben administrarlos otra cuenta habilitada.' } })
      if (error.integrationStatus === 400) return send(400, { error: { code: 'invalid_parameters', message: 'Revisá la configuración, los permisos y la vigencia solicitados.' } })
      const known = error instanceof IntegrationError
      return send(known ? error.status : 503, { error: { code: known ? error.code : 'unavailable', message: known ? error.message : 'No se pudo completar la operación; actualizá el listado para verificar su estado' } })
    }
  }
}
