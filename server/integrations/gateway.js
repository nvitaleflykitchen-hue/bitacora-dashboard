import { createClient } from '@supabase/supabase-js'

const projectUrl = 'https://mixyhfdlzjarvszinytk.supabase.co'

// This transport cannot read business tables using the backend credential.
// The single RPC switches to a non-owner, NOBYPASSRLS database role.
export function gatewayFetch(fetchImpl = globalThis.fetch) {
  return (input, init) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
    const method = (init?.method ?? input?.method ?? 'GET').toUpperCase()
    if (url.origin !== projectUrl || url.pathname !== '/rest/v1/rpc/integration_gateway' || url.search || method !== 'POST') throw new Error('Functional gateway required')
    return fetchImpl(input, { ...init, redirect: 'error', signal: AbortSignal.timeout(10000) })
  }
}

export function createGatewayClient(config, context, requestId, channel) {
  const client = createClient(projectUrl, config.secret, {
    auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: gatewayFetch() },
  })
  return {
    async executeOperation(operation, args) {
      const { data, error } = await client.schema('bitacora').rpc('integration_gateway', {
        p_actor: context.userId, p_operation: operation, p_args: args,
        p_request: requestId, p_channel: channel,
        p_sedes: context.sedes,
      })
      if (error || !data || typeof data.ok !== 'boolean') throw new Error('Integration gateway unavailable')
      if (!data.ok) {
        const failure = new Error('Operación rechazada por la política de integraciones')
        failure.gatewayCode = ['forbidden', 'invalid_parameters', 'rate_limited', 'conflict'].includes(data.code) ? data.code : 'source_unavailable'
        throw failure
      }
      return data.data
    },
  }
}
