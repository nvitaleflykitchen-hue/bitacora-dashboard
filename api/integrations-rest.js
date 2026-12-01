import { createRestHandler, REST_OPERATIONS } from '../server/integrations/rest.js'

const routes = new Set([...Object.keys(REST_OPERATIONS), 'openapi'])
export function createRestRoute(handler = createRestHandler()) {
  return (req, res) => {
    const query = new URL(req.url, 'http://localhost').searchParams
    const resource = req.query?.integration_resource ?? query.get('integration_resource')
    if (!routes.has(resource)) {
      res.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ error: { code: 'not_found', message: 'Endpoint no disponible' } }))
      return
    }
    query.delete('integration_resource')
    req.url = `/api/v1/${resource}${query.size ? `?${query}` : ''}`
    return handler(req, res)
  }
}

export default createRestRoute()
