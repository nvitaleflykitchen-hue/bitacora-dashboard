export const DAY = 86400000
export const OWNER_ID = '626b2a44-be84-4b3e-a03f-505eaf9d195e'
export const DEFAULT_POLICIES = Object.freeze({ propietario: 270, gerencia: 365, coordinacion: 365, operaciones: 365, rrhh: 180, calidad: 180, mantenimiento: 180, comedores: 180, externos: 30 })

export function policyProfile(access) {
  return access.userId === OWNER_ID ? 'propietario' : access.functionalProfile || 'externos'
}

// Legacy grants keep their original expiry; deploying a policy never silently
// renews an existing consent. Unknown profiles receive the external-user cap.
export function grantDeadline(row) {
  return Date.parse(row.authorization_expires_at || row.refresh_expires_at || '')
}
export function idleDeadline(row) {
  const anchor = Date.parse(row.last_activity_at || row.authorized_at || row.created_at || '')
  return Math.min(grantDeadline(row), anchor + (row.inactivity_days || 90) * DAY)
}
export function grantUsable(row, now = Date.now()) {
  return Boolean(row && !row.revoked_at && grantDeadline(row) > now && idleDeadline(row) > now)
}
export function connectionStatus(row, now = Date.now()) {
  if (row.revoked_at) return 'revoked'
  if (!row.refresh_expires_at) return Date.parse(row.code_expires_at || row.request_expires_at || '') > now ? 'pending' : 'expired'
  if (!(grantDeadline(row) > now)) return 'expired'
  if (!(idleDeadline(row) > now)) return 'inactive'
  if (Math.min(grantDeadline(row), idleDeadline(row)) - now <= 15 * DAY) return 'expiring'
  return 'authorized'
}
