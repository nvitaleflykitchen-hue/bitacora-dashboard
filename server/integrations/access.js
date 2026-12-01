import { canAccessView, getAssignedSedeIds } from '../../src/lib/access.js'

export const TOOL_VIEWS = Object.freeze({
  get_auditorias: 'calidadHub',
  get_capa_acciones: 'capa',
  get_registros_temperatura: 'sedesHub',
  get_checklists: 'sedesHub',
})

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
  const { data: profile, error } = await client.schema('bitacora').from('perfiles')
    .select('id,rol,activo,must_change_password,sede_ids,grupo_id,email').eq('id', userId).maybeSingle()
  if (error) throw new Error('Authorization source unavailable')
  if (!profile) return null
  const { data: permissions, error: permissionsError } = await client.schema('bitacora').from('perfil_permisos')
    .select('modulo,accion').eq('perfil_id', userId).eq('activo', true)
  if (permissionsError) throw new Error('Authorization source unavailable')
  profile.compras_permisos = permissions.filter(p => p.modulo === 'compras').map(p => p.accion)
  let groupSedes = []
  if (profile.rol === 'grupo' && profile.grupo_id) {
    const { data: sites, error: sitesError } = await client.schema('bitacora').from('sedes')
      .select('id').eq('grupo_id', profile.grupo_id).eq('activa', true)
    if (sitesError) throw new Error('Authorization source unavailable')
    groupSedes = sites.map(site => site.id)
  }
  return integrationAccess(profile, configuredSedes, groupSedes)
}
