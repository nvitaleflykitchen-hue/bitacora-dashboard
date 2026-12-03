import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createClient } from '@supabase/supabase-js'
import { integrationAccess, TOOL_VIEWS, loadIntegrationAccess, managementProfileAllowed } from '../server/integrations/access.js'
import { getAssignedSedeIds } from '../src/lib/access.js'
import { createIntegrationService } from '../server/integrations/service.js'
import { createRestHandler, openApiDocument, parseQuery, isPublicSupabaseKey } from '../server/integrations/rest.js'
import { createManagementHandler } from '../server/integrations/management.js'
import { createRateLimiter } from '../server/integrations/rate-limit.js'
import { readConfig, createHandler } from '../server/mcp/handler.js'
import { createOAuthStore } from '../server/mcp/oauth.js'
import { createRestRoute } from '../api/integrations-rest.js'

const owner = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'
const env = { SUPABASE_URL: 'https://mixyhfdlzjarvszinytk.supabase.co', SUPABASE_SECRET_KEY: 'fixture-secret', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture', MCP_ALLOWED_SEDE_IDS: '19,21', MCP_PUBLIC_URL: 'http://127.0.0.1:3001/api/mcp', MCP_OAUTH_ENABLED: 'true', MCP_OAUTH_OWNER_IDS: owner, MCP_OAUTH_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'), INTEGRATIONS_REST_ENABLED: 'true' }
const profile = { id: owner, rol: 'admin', activo: true, sede_ids: [19] }

test('Vercel REST rewrite maps fixed resources, preserves filters and rejects arbitrary paths', () => {
  const routed=[]
  const route=createRestRoute(req=>routed.push(req.url))
  route({url:'/api/integrations-rest?integration_resource=tareas&escala_id=19&limite=2'}, {})
  route({url:'/api/v1/sedes?offset=20',query:{integration_resource:'sedes'}}, {})
  assert.deepEqual(routed,['/api/v1/tareas?escala_id=19&limite=2','/api/v1/sedes?offset=20'])
  let status
  route({url:'/api/integrations-rest?integration_resource=../../secret'}, {writeHead:s=>{status=s},end:()=>{}})
  assert.equal(status,404)
  assert.equal(routed.length,2)
})

test('shared site policy: integral parity, assigned sites, groups and fail-closed profiles', () => {
  assert.equal(managementProfileAllowed(profile),true)
  assert.equal(managementProfileAllowed({...profile,email:'tecnica@flykitchen.com.ar'}),false)
  assert.equal(managementProfileAllowed({...profile,must_change_password:true}),false)
  const management = integrationAccess(profile, [19, 21])
  const coordination = integrationAccess({ ...profile, id: other, sede_ids: [] }, [19, 21])
  assert.deepEqual(management.sedes, coordination.sedes)
  assert.deepEqual(management.tools, coordination.tools)
  assert.notEqual(management.userId, coordination.userId)
  assert.deepEqual(integrationAccess({ ...profile, rol: 'encargado' }, [19, 21]).sedes, [19])
  assert.deepEqual(integrationAccess({ ...profile, rol: 'grupo', grupo_id: 1 }, [19, 21], [21, 30]).sedes, [21])
  for (const patch of [{ activo: false }, { must_change_password: true }, { rol: 'unknown' }, { rol: 'encargado', sede_ids: [] }, { rol: 'grupo', grupo_id: null }, { rol: 'seguridad' }, { rol: 'operario' }]) {
    assert.equal(integrationAccess({ ...profile, ...patch }, [19, 21]), null)
  }
  assert.equal(getAssignedSedeIds(profile), null)
  assert.deepEqual(getAssignedSedeIds({ ...profile, rol: 'sede', sede_ids: ['19', -1, 0, 'bad', 19] }), [19])
  assert.ok(!integrationAccess({ ...profile, rol: 'mnt_editor' }, [19]).tools.includes('get_auditorias'))
  assert.equal(integrationAccess({ ...profile, rol: 'consultor', compras_permisos: ['manage'] }, [19]), null)
})

test('no endpoint exposes a caller-selected table or skips permission/input checks', async () => {
  const events = []
  const service = createIntegrationService({}, { sedes: [19], tools: ['get_checklists'], audit: async event => events.push(event) })
  assert.deepEqual(service.list().map(x => x.name), ['get_checklists'])
  for (const [name, input, code] of [
    ['get_auditorias', {}, 'forbidden'], ['sql', {}, 'not_found'],
    ['get_checklists', { escala_id: 21 }, 'forbidden'], ['get_checklists', { sql: 'select secret' }, 'invalid_parameters'],
    ['get_checklists', { desde: '2026-12-02', hasta: '2026-12-01' }, 'invalid_dates'],
  ]) await assert.rejects(() => service.execute(name, input), error => error.code === code)
  assert.equal(events.length, 5)
  assert.ok(events.every(event => event.outcome === 'denied'))
  assert.ok(!JSON.stringify(events).includes('secret'))
  assert.throws(() => parseQuery(new URLSearchParams('limite=2&limite=3')))
  assert.throws(() => parseQuery(new URLSearchParams('offset=1e3')))
  const spec = openApiDocument()
  assert.equal(Object.keys(spec.paths).length, 10)
  assert.ok(spec.paths['/api/v1/tareas'].post)
  assert.ok(spec.paths['/api/v1/mantenimiento'].patch)
  assert.ok(Object.values(spec.paths).every(path => !path.delete))
})

test('authorization loader rejects deleted/banned users and database failures', async () => {
  const deleted = { auth: { admin: { getUserById: async () => ({ data: { user: null } }) } } }
  assert.equal(await loadIntegrationAccess(deleted, owner, [19]), null)
  deleted.auth.admin.getUserById = async () => ({ data: { user: { id: owner, banned_until: '2999-01-01T00:00:00Z' } } })
  assert.equal(await loadIntegrationAccess(deleted, owner, [19]), null)
  const query = { select() { return this }, eq() { return this }, maybeSingle: async () => ({ error: { message: 'failure' } }) }
  deleted.auth.admin.getUserById = async () => ({ data: { user: { id: owner } } })
  deleted.schema = () => ({ from: () => query })
  await assert.rejects(() => loadIntegrationAccess(deleted, owner, [19]))
})

test('authorization loader intersects live configuration, role, fields and write gates', async () => {
  const ctx = { profile, permissions: [], sedes:[19], configuration:{id:'integral',operations:['get_checklists','crear_tarea'],writes_enabled:false,fields:{get_checklists:['id']}},writes_enabled:true }
  const client = { auth:{admin:{getUserById:async()=>({data:{user:{id:owner}}})}},schema:()=>({rpc:async(name,args)=>{
    assert.equal(name,'integration_gateway');assert.equal(args.p_actor,owner);assert.equal(args.p_operation,'__context')
    return {data:{ok:true,data:structuredClone(ctx)}}
  }}) }
  const read = await loadIntegrationAccess(client,owner,[19,21])
  assert.deepEqual(read.tools,['get_checklists'])
  assert.deepEqual(read.sedes,[19])
  assert.deepEqual(read.fields,{get_checklists:['id']})
  ctx.configuration.writes_enabled=true
  assert.ok((await loadIntegrationAccess(client,owner,[19])).tools.includes('crear_tarea'))
  ctx.profile={...profile,rol:'consultor'}
  assert.ok(!(await loadIntegrationAccess(client,owner,[19])).tools.includes('crear_tarea'))
})

async function listen(t, handler, runtimeEnv) {
  const server = createServer(handler)
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${server.address().port}`
  runtimeEnv.MCP_PUBLIC_URL = `${origin}/api/mcp`
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) })
  return origin
}

test('REST HTTP uses user RLS client, filters, live denial, bounded rates and sanitized audit/errors', async t => {
  const runtimeEnv = { ...env }, events = [], requests = []
  let access = integrationAccess({ ...profile, rol: 'encargado' }, [19, 21]), failAudit = false, failQuery = false
  const store = {
    user: async token => token === 'user-session' ? { id: owner } : null,
    access: async () => access,
    audit: async event => { if (failAudit) throw new Error('private audit error'); events.push(event) },
  }
  const handler = createRestHandler({ env: runtimeEnv, storeFactory: () => store,
    clientFactory: (config, token) => createClient(env.SUPABASE_URL, config.publicKey, {
      auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` }, fetch: async (input, init) => {
        assert.equal(new Headers(init.headers).get('authorization'), 'Bearer user-session')
        assert.equal(new Headers(init.headers).get('apikey'), 'sb_publishable_fixture')
        const url = new URL(input); requests.push(url)
        assert.equal(url.searchParams.get('sede_id'), 'in.(19)')
        return new Response(JSON.stringify(failQuery ? { message: 'PRIVATE SQL' } : [{ id: 1, sede_id: 19, codigo: 'fixture' }]), { status: failQuery ? 403 : 200, headers: { 'Content-Type': 'application/json' } })
      } },
    }),
  })
  const origin = await listen(t, handler, runtimeEnv)
  const call = (path, options = {}) => fetch(`${origin}/api/v1/${path}`, { headers: { Authorization: 'Bearer user-session' }, ...options })
  assert.equal((await call('auditorias', { headers: {} })).status, 401)
  assert.equal((await call('auditorias', { headers: { Authorization: 'Bearer opaque-mcp-token' } })).status, 401)
  assert.equal((await call('auditorias', { method: 'POST' })).status, 405)
  assert.equal((await call('auditorias?escala_id=21')).status, 403)
  assert.equal((await call('auditorias?sql=select')).status, 400)
  assert.equal(requests.length, 0)
  const response = await call('auditorias?limite=1'), payload = await response.json()
  assert.equal(response.status, 200)
  assert.equal(payload.request_id, response.headers.get('x-request-id'))
  assert.equal(payload.data.datos[0].codigo, 'fixture')
  assert.equal(events.at(-1).userId, owner)
  assert.equal(events.at(-1).channel, 'api')
  assert.ok(!JSON.stringify(events).includes('user-session'))
  failQuery = true
  const failure = await call('auditorias'); assert.equal(failure.status, 502); assert.ok(!(await failure.text()).includes('PRIVATE'))
  failQuery = false; failAudit = true
  const auditFailure = await call('auditorias'); assert.equal(auditFailure.status, 503); assert.ok(!(await auditFailure.text()).includes('fixture'))
  failAudit = false; access = null
  assert.equal((await call('auditorias')).status, 403)
  runtimeEnv.INTEGRATIONS_REST_ENABLED = 'false'
  assert.equal((await call('auditorias')).status, 503)
})

test('MCP static token is disabled by default and requires individual owner', async t => {
  assert.equal(isPublicSupabaseKey('sb_secret_do-not-use'), false)
  assert.equal(isPublicSupabaseKey(`header.${Buffer.from(JSON.stringify({ role: 'service_role' })).toString('base64url')}.signature`), false)
  assert.equal(isPublicSupabaseKey('sb_publishable_fixture'), true)
  assert.equal(readConfig({ ...env, MCP_AUTH_TOKEN: 'x'.repeat(40) }).token, null)
  assert.throws(() => readConfig({ ...env, MCP_ALLOW_LEGACY_TOKEN: 'true', MCP_AUTH_TOKEN: 'x'.repeat(40) }))
  const runtimeEnv = { ...env, MCP_OAUTH_ENABLED: 'false', MCP_AUTH_TOKEN: 'x'.repeat(40) }
  const origin = await listen(t, createHandler({ env: runtimeEnv, auditWriter: async () => {} }), runtimeEnv)
  assert.equal((await fetch(`${origin}/api/mcp`, { headers: { Authorization: `Bearer ${runtimeEnv.MCP_AUTH_TOKEN}` } })).status, 401)
})

test('management revokes only owned grants for nonadmins and requires same-origin authenticated POST', async t => {
  const runtimeEnv = { ...env }, id = '33333333-3333-4333-8333-333333333333'
  const calls = []
  const store = {
    user: async token => token === 'session' ? { id: owner } : null,
    access: async () => ({ ...integrationAccess(profile, [19]), role: 'encargado' }),
    connections: async (userId, admin) => { calls.push({ userId, admin }); return [] },
    revokeConnection: async (grantId, userId, admin) => { calls.push({ grantId, userId, admin }); return grantId === id ? { id } : null },
    audit: async event => calls.push(event),
  }
  const origin = await listen(t, createManagementHandler({ env: runtimeEnv, storeFactory: () => store }), runtimeEnv)
  const call = (options = {}) => fetch(`${origin}/api/integrations`, { ...options, headers: { Authorization: 'Bearer session', 'Content-Type': 'application/json', ...options.headers } })
  assert.equal((await call()).status, 200)
  assert.deepEqual(calls[0], { userId: owner, admin: false })
  const body = JSON.stringify({ action: 'revoke', id })
  assert.equal((await call({ method: 'POST', body })).status, 403)
  assert.equal((await call({ method: 'POST', body, headers: { Origin: 'https://evil.example' } })).status, 403)
  assert.equal(calls.length, 1)
  assert.equal((await call({ method: 'POST', body, headers: { Origin: origin } })).status, 200)
  assert.deepEqual(calls[1], { grantId: id, userId: owner, admin: false })
  assert.equal((await call({ method: 'POST', body: JSON.stringify({ action: 'revoke', id, userId: other, isAdmin: true }), headers: { Origin: origin } })).status, 400)
})

test('bounded rate limiter denies bursts, isolates users and expires windows', () => {
  let now = 0
  const limit = createRateLimiter({ limit: 2, windowMs: 10, maxEntries: 2, now: () => now })
  assert.equal(limit(owner), true); assert.equal(limit(owner), true); assert.equal(limit(owner), false)
  assert.equal(limit(other), true); assert.equal(limit('third'), false)
  now = 11; assert.equal(limit('third'), true)
})

test('production OAuth store applies owner filters and never selects hashes for connection lists', async t => {
  const original = globalThis.fetch, requests = []
  t.after(() => { globalThis.fetch = original })
  globalThis.fetch = async (input, init) => {
    const url = new URL(input); requests.push({ url, init })
    assert.equal(url.origin, env.SUPABASE_URL)
    return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } })
  }
  const store = createOAuthStore(readConfig(env))
  await store.connections(owner, false)
  assert.ok(requests.at(-1).url.searchParams.getAll('owner_id').includes(`eq.${owner}`))
  assert.ok(!/hash|metadata|challenge|state/.test(requests.at(-1).url.searchParams.get('select')))
  await store.revokeConnection(other, owner, false)
  assert.equal(requests.at(-1).init.method, 'PATCH')
  assert.equal(requests.at(-1).url.searchParams.get('id'), `eq.${other}`)
  assert.ok(requests.at(-1).url.searchParams.getAll('owner_id').includes(`eq.${owner}`))
  await store.revokeConnection(other, owner, true)
  assert.ok(!requests.at(-1).url.searchParams.getAll('owner_id').some(value => value.startsWith('eq.')))
})
