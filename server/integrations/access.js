import { randomUUID } from 'node:crypto'
import { CATALOG } from './catalog.js'
import { canAccessView, canWrite, getAssignedSedeIds, isQualityOnlyProfile } from '../../src/lib/access.js'

export const TOOL_VIEWS = Object.freeze(Object.fromEntries(CATALOG.filter(d => d.operation === 'read').map(d => [d.name, d.view])))

export function managementProfileAllowed(profile) {
  return profile?.activo === true && !profile.must_change_password
    && canAccessView(profile.rol, 'integraciones', profile)
    && (profile.rol !== 'admin' || canAccessView(profile.rol, 'usuarios', profile))
}

// Integrations may narrow existing access, never extend it. No names or job
// titles grant privileges; the live application profile remains authoritative.
export function integrationAccess(profile, configuredSedes, groupSedes = []) {
  if (!profile?.id || profile.activo !== true || profile.must_change_password) return null
  const assigned = getAssignedSedeIds(profile, groupSedes)
  const sedes = [...new Set(configuredSedes)].filter(id => Number.isSafeInteger(id) && id > 0 && (assigned === null || assigned.includes(id)))
  const tools = Object.keys(TOOL_VIEWS).filter(name => canAccessView(profile.rol, TOOL_VIEWS[name], profile))
  if (!sedes.length || !tools.length) return null
  return { userId: profile.id, role: profile.rol, sedes, tools }
}

export async function loadIntegrationAccess(client, userId, configuredSedes) {
  const { data, error: userError } = await client.auth.admin.getUserById(userId)
  const user = data?.user
  if (userError || !user || user.id !== userId || (user.banned_until && Date.parse(user.banned_until) > Date.now())) return null
  const { data: envelope, error } = await client.schema('bitacora').rpc('integration_gateway', {
    p_actor: userId, p_operation: '__context', p_args: {}, p_request: randomUUID(), p_channel: 'api', p_sedes: configuredSedes,
  })
  if (error) throw new Error('Authorization source unavailable')
  if (!envelope?.ok || !envelope.data) return null
  const ctx = envelope.data
  const profile = { ...ctx.profile, compras_permisos: ctx.permissions.filter(p => p.modulo === 'compras').map(p => p.accion) }
  const access = integrationAccess(profile, configuredSedes.filter(id => ctx.sedes.includes(id)), ctx.sedes)
  if (!access) return null
  access.tools = CATALOG.filter(d => ctx.configuration.operations.includes(d.name) && canAccessView(profile.rol, d.view, profile)
    && !(d.operation !== 'read' && d.domain === 'tareas' && isQualityOnlyProfile(profile))
    && (d.operation === 'read' || (ctx.writes_enabled && ctx.configuration.writes_enabled && canWrite(profile.rol, d.domain, d.action ?? 'manage', profile)))).map(d => d.name)
  if (!access.tools.length) return null
  return { ...access, functionalProfile: ctx.assignment?.functional_profile, configurationId: ctx.configuration.id, fields: ctx.configuration.fields, profile }
}
