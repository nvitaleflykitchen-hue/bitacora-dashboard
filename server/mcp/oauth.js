import { createHash, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { InvalidGrantError, InvalidTokenError, InvalidScopeError, InvalidClientMetadataError, InvalidTargetError } from '@modelcontextprotocol/sdk/server/auth/errors.js'
import { CATALOG_BY_NAME } from '../integrations/catalog.js'
import { parseCredential } from '../integrations/credentials.js'
import { loadIntegrationAccess, managementProfileAllowed } from '../integrations/access.js'

import { DAY, DEFAULT_POLICIES, policyProfile, grantDeadline, idleDeadline, grantUsable, connectionStatus } from './lifecycle.js'

export const MCP_SCOPE = 'mcp:read'
export const ownerAllowed = (config, userId) => !config.owners.length || config.owners.includes(userId)
export const MCP_SCOPES = [MCP_SCOPE, 'mcp:write']
export const digest = value => createHash('sha256').update(value).digest('hex')
const random = () => randomBytes(32).toString('base64url')
const expires = seconds => new Date(Date.now() + seconds * 1000).toISOString()
const alive = date => typeof date === 'string' && Date.parse(date) > Date.now()

export function oauthConfig(env, config) {
  const owners = (env.MCP_OAUTH_OWNER_IDS ?? '').split(',').map(s => s.trim()).filter(Boolean)
  const key = Buffer.from(env.MCP_OAUTH_ENCRYPTION_KEY ?? '', 'base64')
  if (key.length !== 32 || owners.some(s => !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s))) throw new Error('OAuth configuration incomplete')
  return { ...config, owners, encryptionKey: key }
}
export function encryptClient(client, key) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv)
  const bytes = Buffer.concat([cipher.update(JSON.stringify(client)), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString('base64')
}
export function decryptClient(value, key) {
  const data = Buffer.from(value, 'base64'), cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
  cipher.setAuthTag(data.subarray(12, 28))
  return JSON.parse(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString())
}

// Separate persistence client: only this module writes its own OAuth tables.
// Business operations use the isolated RLS gateway; no direct table client.
export function createOAuthStore(config) {
  const client = createClient('https://mixyhfdlzjarvszinytk.supabase.co', config.secret, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(10000), redirect: 'error' }) } })
  const table = name => client.schema('bitacora').from(`mcp_oauth_${name}`)
  const execute = async q => { const { data, error } = await q; if (error) throw new Error('OAuth storage unavailable'); return data }
  return {
    async management(userId, action, args, requestId) {
      const { data, error } = await client.auth.admin.getUserById(userId)
      if (error || !data?.user || (data.user.banned_until && Date.parse(data.user.banned_until) > Date.now())) throw new Error('Inactive account')
      const profile = await execute(client.schema('bitacora').from('perfiles').select('id,rol,activo,must_change_password,email').eq('id',userId).maybeSingle())
      if (!managementProfileAllowed(profile)) { const denied = new Error('Management unavailable'); denied.integrationStatus = 403; throw denied }
      const response = await client.schema('bitacora').rpc('integration_manage', { p_actor: userId, p_action: action, p_args: args, p_request: requestId })
      if (response.error) {
        const denied = new Error('Management unavailable')
        denied.integrationStatus = response.error.code === '42501' ? 403 : ['23514','23505','22P02','P0001'].includes(response.error.code) ? 400 : 503
        throw denied
      }
      return response.data
    },
    async apiKey(token) {
      const parsed = parseCredential(token)
      if (!parsed) return null
      return execute(client.schema('bitacora').rpc('integration_key_lookup', { p_id: parsed.id, p_hash: parsed.hash }))
    },
    async policy(access) {
      const profile = policyProfile(access)
      const row = await execute(client.schema('bitacora').from('mcp_authorization_policies').select('max_days,inactivity_days').eq('profile', profile).maybeSingle())
      return { profile, max_days: row?.max_days ?? DEFAULT_POLICIES[profile] ?? 30, inactivity_days: row?.inactivity_days ?? 90 }
    },
    async touch(row) {
      await execute(table('grants').update({ last_activity_at: new Date().toISOString() }).eq('id', row.id).is('revoked_at', null).eq('access_hash', row.access_hash))
    },
    getClient: id => execute(table('clients').select('encrypted_metadata').eq('id', id).maybeSingle()),
    putClient: row => execute(table('clients').insert(row)),
    async recentClients() { const { count, error } = await table('clients').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 86400000).toISOString()); if (error) throw new Error('OAuth storage unavailable'); return count },
    insertGrant: row => execute(table('grants').insert(row)),
    find: (column, hash) => execute(table('grants').select('*').eq(column, hash).is('revoked_at', null).maybeSingle()),
    // Postgres reevaluates these predicates after concurrent row locks: codes and
    // rotating refresh tokens can be consumed at most once, across all instances.
    consume: (column, hash, patch, expiryColumn, clientId) => {
      let q = table('grants').update(patch).eq(column, hash).is('revoked_at', null).gt(expiryColumn, new Date().toISOString())
      if (clientId) q = q.eq('client_id', clientId)
      return execute(q.select('*').maybeSingle())
    },
    revoke: (column, hash, clientId) => execute(table('grants').update({ revoked_at: new Date().toISOString() }).eq(column, hash).eq('client_id', clientId)),
    async user(token) { const { data, error } = await client.auth.getUser(token); if (error) return null; return data.user },
    access: (userId, sedes) => loadIntegrationAccess(client, userId, sedes),
    async audit(event) {
      // audit_log is readable by authenticated application users: retain only
      // operational metadata, never query parameters, returned records or secrets.
      await execute(client.schema('bitacora').from('audit_log').insert({
        usuario_id: event.userId ?? null,
        accion: 'integration_request', tabla: 'integraciones', registro_id: event.requestId,
        detalle: { canal: event.channel, operacion: event.operation, resultado: event.outcome, request_id: event.requestId, client_id: event.clientId ?? null, grant_id: event.grantId ?? null },
      }))
    },
    async connections(userId, isAdmin) {
      let q = table('grants').select('id,client_id,owner_id,created_at,code_expires_at,request_expires_at,authorized_at,authorization_expires_at,inactivity_days,functional_profile,last_activity_at,access_expires_at,refresh_expires_at,revoked_at,sedes,allowed_operations,scopes').not('owner_id', 'is', null)
      if (!isAdmin) q = q.eq('owner_id', userId)
      const rows = await execute(q.order('created_at', { ascending: false }).limit(50))
      const ids = [...new Set(rows.map(row => row.owner_id))]
      const [profiles, clients, events] = rows.length ? await Promise.all([
        execute(client.schema('bitacora').from('perfiles').select('id,nombre').in('id', ids)),
        execute(table('clients').select('id,encrypted_metadata').in('id', [...new Set(rows.map(row => row.client_id))])),
        execute(client.schema('bitacora').from('audit_log').select('id,created_at,detalle').eq('tabla', 'integraciones').in('detalle->>grant_id', rows.map(row => row.id)).order('created_at', { ascending: false }).limit(1000)),
      ]) : [[], [], []]
      const clientNames = new Map(clients.map(row => [row.id, decryptClient(row.encrypted_metadata, config.encryptionKey).client_name]))
      return rows.map(row => ({ ...row, owner_name: profiles.find(p => p.id === row.owner_id)?.nombre ?? 'Usuario', client_name: clientNames.get(row.client_id) || 'Cliente MCP',
        status: connectionStatus(row), effective_expires_at: Number.isFinite(idleDeadline(row)) ? new Date(idleDeadline(row)).toISOString() : null,
        auto_refresh: grantUsable(row), history: events.filter(event => event.detalle.grant_id === row.id).slice(0,20),
      }))
    },
    async revokeConnection(id, userId, isAdmin) {
      let q = table('grants').update({ revoked_at: new Date().toISOString() }).eq('id', id).not('owner_id', 'is', null)
      if (!isAdmin) q = q.eq('owner_id', userId)
      return execute(q.select('id').maybeSingle())
    },
  }
}

export function createOAuthProvider(config, store = createOAuthStore(config)) {
  const resource = config.url.href
  function assertResource(value) { if (value && String(value) !== resource) throw new InvalidTargetError('Unknown MCP resource') }
  function assertScopes(scopes) { if (scopes?.some(s => !MCP_SCOPES.includes(s)) || (scopes?.length && !scopes.includes(MCP_SCOPE))) throw new InvalidScopeError('Unsupported scope') }
  async function allowed(row) {
    if (!row || !ownerAllowed(config, row.owner_id) || !Array.isArray(row.sedes)) return null
    if (!Array.isArray(row.allowed_operations)) return null
    const access = await store.access(row.owner_id, row.sedes.filter(s => config.sedes.includes(s)))
    if (!access) return null
    const tools = access.tools.filter(name => row.allowed_operations.includes(name) && (CATALOG_BY_NAME.get(name)?.operation === 'read' || row.scopes?.includes('mcp:write')))
    return tools.length ? { ...access, tools } : null
  }
  async function pending(handle) {
    if (typeof handle !== 'string' || !/^[\w-]{43}$/.test(handle)) throw new InvalidGrantError('Invalid authorization request')
    const row = await store.find('request_hash', digest(handle))
    if (!row || !alive(row.request_expires_at)) throw new InvalidGrantError('Authorization request expired')
    return row
  }
  function issue(row, scopes = [MCP_SCOPE]) {
    const access = random(), refresh = random()
    return { tokens: { access_token: access, token_type: 'Bearer', expires_in: Math.max(1, Math.min(3600, Math.floor((grantDeadline(row) - Date.now()) / 1000))), refresh_token: refresh, scope: scopes.join(' ') }, patch: { scopes, access_hash: digest(access), refresh_hash: digest(refresh), access_expires_at: new Date(Math.min(Date.now() + 3600000, grantDeadline(row))).toISOString(), refresh_expires_at: new Date(grantDeadline(row)).toISOString() } }
  }
  const provider = {
    // The SDK passes the verifier through; validation below also protects direct
    // provider invocations. PKCE is mandatory, not disabled by this SDK option.
    skipLocalPkceValidation: true,
    clientsStore: {
      async getClient(id) { const row = await store.getClient(id); return row ? decryptClient(row.encrypted_metadata, config.encryptionKey) : undefined },
      async registerClient(client) {
        if (!client.redirect_uris?.length || client.redirect_uris.length > 5 || client.redirect_uris.some(uri => { const u = new URL(uri); return u.protocol !== 'https:' || u.hash || u.username || u.password })) throw new InvalidClientMetadataError('HTTPS redirect URIs required')
        assertScopes(client.scope?.split(' ').filter(Boolean))
        if (await store.recentClients() >= 100) throw new InvalidClientMetadataError('Daily client registration limit reached')
        // Never retrieve client logos/URLs or trust client names as an identity.
        const registered = { ...client, client_name: (client.client_name || 'Cliente MCP').slice(0, 120), scope: client.scope || MCP_SCOPE }
        await store.putClient({ id: registered.client_id, encrypted_metadata: encryptClient(registered, config.encryptionKey) })
        return registered
      },
    },
    async authorize(client, params, res) {
      assertResource(params.resource); assertScopes(params.scopes)
      const handle = random()
      await store.insertGrant({ request_hash: digest(handle), request_expires_at: expires(600), client_id: client.client_id, redirect_uri: params.redirectUri, challenge: params.codeChallenge, state: params.state ?? null, resource, sedes: config.sedes, scopes: params.scopes?.length ? params.scopes : [MCP_SCOPE] })
      const consent = new URL('/mcp/connect', config.url); consent.searchParams.set('request', handle)
      res.redirect(consent.href)
    },
    async consentDetails(handle, userToken) {
      const row = await pending(handle), client = await provider.clientsStore.getClient(row.client_id)
      const user = userToken ? await store.user(userToken) : null
      const access = user && ownerAllowed(config, user.id) ? await store.access(user.id, row.sedes.filter(s => config.sedes.includes(s))) : null
      const policy = access ? (store.policy ? await store.policy(access) : { max_days: DEFAULT_POLICIES[policyProfile(access)] ?? 30, inactivity_days: 90 }) : null
      return { authorization_days: policy?.max_days ?? null, inactivity_days: policy ? Math.min(policy.max_days, policy.inactivity_days) : null, client_name: client?.client_name ?? 'Cliente MCP', redirect_origin: new URL(row.redirect_uri).origin, scope: (row.scopes ?? [MCP_SCOPE]).join(' '), sede_ids: row.sedes.filter(id => config.sedes.includes(id)) }
    },
    async consent(handle, userToken, approve) {
      const user = await store.user(userToken)
      if (!user || !ownerAllowed(config, user.id)) throw new InvalidTokenError('Esta cuenta no está autorizada para vincular MCP')
      const row = await pending(handle), code = random()
      const access = approve ? await store.access(user.id, row.sedes.filter(s => config.sedes.includes(s))) : null
      if (approve && !access) throw new InvalidTokenError('El usuario no tiene permisos vigentes para esta conexión')
      const policy = approve ? (store.policy ? await store.policy(access) : { profile: policyProfile(access), max_days: DEFAULT_POLICIES[policyProfile(access)] ?? 30, inactivity_days: 90 }) : null
      const lifetime = approve ? { authorized_at: new Date().toISOString(), authorization_expires_at: new Date(Date.now() + policy.max_days * DAY).toISOString(), inactivity_days: Math.min(policy.inactivity_days, policy.max_days), functional_profile: policy.profile } : {}
      const consumed = await store.consume('request_hash', digest(handle), { request_hash: null, owner_id: user.id, ...(approve ? { ...lifetime, sedes: access.sedes, allowed_operations: access.tools.filter(name => CATALOG_BY_NAME.get(name)?.operation === 'read' || row.scopes?.includes('mcp:write')), code_hash: digest(code), code_expires_at: expires(120) } : { revoked_at: new Date().toISOString() }) }, 'request_expires_at')
      if (!consumed) throw new InvalidGrantError('Authorization already used')
      const target = new URL(row.redirect_uri)
      target.searchParams.set(approve ? 'code' : 'error', approve ? code : 'access_denied')
      if (row.state !== null) target.searchParams.set('state', row.state)
      return { redirect_url: target.href }
    },
    async challengeForAuthorizationCode(client, code) {
      const row = await store.find('code_hash', digest(code))
      if (!await allowed(row) || row.client_id !== client.client_id || !alive(row.code_expires_at)) throw new InvalidGrantError('Invalid authorization code')
      return row.challenge
    },
    async exchangeAuthorizationCode(client, code, verifier, redirectUri, requestedResource) {
      assertResource(requestedResource)
      const row = await store.find('code_hash', digest(code))
      if (!await allowed(row) || row.client_id !== client.client_id || row.redirect_uri !== redirectUri || !alive(row.code_expires_at)) throw new InvalidGrantError('Invalid authorization code')
      if (typeof verifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || createHash('sha256').update(verifier).digest('base64url') !== row.challenge) throw new InvalidGrantError('Invalid PKCE verifier')
      const issued = issue(row, row.scopes ?? [MCP_SCOPE])
      const consumed = await store.consume('code_hash', digest(code), { ...issued.patch, code_hash: null }, 'code_expires_at', client.client_id)
      if (!consumed) throw new InvalidGrantError('Authorization code already used')
      return issued.tokens
    },
    async exchangeRefreshToken(client, token, scopes, requestedResource) {
      assertResource(requestedResource); assertScopes(scopes)
      const row = await store.find('refresh_hash', digest(token))
      if (!await allowed(row) || row.client_id !== client.client_id || !alive(row.refresh_expires_at) || !grantUsable(row)) throw new InvalidGrantError('Invalid refresh token')
      if (scopes?.some(scope => !(row.scopes ?? [MCP_SCOPE]).includes(scope))) throw new InvalidScopeError('Refresh cannot expand consent')
      const issued = issue(row, scopes?.length ? scopes : row.scopes ?? [MCP_SCOPE])
      // Rotation never moves the original authorization deadline or activity clock.
      issued.patch.refresh_expires_at = row.refresh_expires_at
      const consumed = await store.consume('refresh_hash', digest(token), issued.patch, 'refresh_expires_at', client.client_id)
      if (!consumed) throw new InvalidGrantError('Refresh token already used')
      return issued.tokens
    },
    async verifyAccessToken(token) {
      if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) throw new InvalidTokenError('Invalid access token')
      const row = await store.find('access_hash', digest(token))
      if (!row || !grantUsable(row) || !alive(row.access_expires_at) || row.resource !== resource) throw new InvalidTokenError('Invalid access token')
      const access = await allowed(row)
      if (!access) throw new InvalidTokenError('Invalid access token')
      if (store.touch) await store.touch(row)
      return { token, clientId: row.client_id, scopes: row.scopes ?? [MCP_SCOPE], expiresAt: Date.parse(row.access_expires_at) / 1000, resource: new URL(resource), extra: { ...access, grantId: row.id, clientId: row.client_id } }
    },
    async revokeToken(client, request) {
      await store.revoke('access_hash', digest(request.token), client.client_id)
      await store.revoke('refresh_hash', digest(request.token), client.client_id)
    },
  }
  return provider
}
