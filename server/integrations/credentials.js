import { createHash, createPublicKey, publicEncrypt, randomBytes, randomUUID, constants } from 'node:crypto'
import { z } from 'zod'

const uuid = z.string().uuid()
const operation = z.string().regex(/^[a-z][a-z0-9_]{1,63}$/)
const operations = z.array(operation).min(1).max(100)
const id = z.string().regex(/^[a-z][a-z0-9_]{1,63}$/)
const publicJwk = z.object({ kty: z.literal('RSA'), n: z.string().regex(/^[A-Za-z0-9_-]{342,683}$/), e: z.literal('AQAB'), alg: z.literal('RSA-OAEP-256').optional(), ext: z.boolean().optional(), key_ops: z.array(z.literal('encrypt')).optional() }).strict()
export const managementAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('revoke'), id: uuid }).strict(),
  z.object({ action: z.literal('revoke_key'), id: uuid }).strict(),
  z.object({ action: z.literal('assign'), perfil_id: uuid, configuration: id, enabled: z.boolean(), detail: z.object({ functional_profile: z.string().min(1).max(80), sede_ids: z.array(z.number().int().positive()).max(500).optional() }).strict() }).strict(),
  z.object({ action: z.literal('configure'), id, name: z.string().trim().min(1).max(100), department: z.string().max(100), enabled: z.boolean(), writes_enabled: z.boolean(), operations: z.array(operation).max(100), fields: z.record(operation, z.array(z.string().regex(/^[a-z][a-z0-9_]*$/)).max(100)), task_categories: z.array(z.enum(['A','B','C','D','E','F','G','H','OTRA'])).nullable() }).strict(),
  z.object({ action: z.literal('settings'), enabled: z.boolean(), writes_enabled: z.boolean() }).strict(),
  z.object({ action: z.literal('issue_key'), owner_id: uuid, name: z.string().trim().min(1).max(100), platform: z.string().max(80), operations, expires_in_days: z.number().int().min(1).max(90), replace_id: uuid.optional(), public_jwk: publicJwk }).strict(),
])

export function prepareCredential(input) {
  const publicKey = createPublicKey({ key: input.public_jwk, format: 'jwk' })
  if (publicKey.asymmetricKeyType !== 'rsa' || publicKey.asymmetricKeyDetails.modulusLength < 2048 || publicKey.asymmetricKeyDetails.modulusLength > 4096) throw new Error('RSA 2048–4096 required')
  const id = randomUUID(), secret = `fly_live_${id}_${randomBytes(32).toString('base64url')}`
  const encrypted = publicEncrypt({ key: publicKey, oaepHash: 'sha256', padding: constants.RSA_PKCS1_OAEP_PADDING }, Buffer.from(secret)).toString('base64')
  const { action: _action, public_jwk: _jwk, expires_in_days, ...metadata } = input
  return {
    row: { ...metadata, id, secret_hash: createHash('sha256').update(secret).digest('hex'), expires_at: new Date(Date.now() + expires_in_days * 86400000).toISOString() },
    delivery: { id, encrypted, algorithm: 'RSA-OAEP-256' },
  }
}

export function parseCredential(value) {
  const match = /^fly_live_([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})_([A-Za-z0-9_-]{43})$/.exec(value ?? '')
  return match ? { id: match[1], hash: createHash('sha256').update(value).digest('hex') } : null
}
