import test from 'node:test'
import assert from 'node:assert/strict'
import { createCopilotoBriefingHandler } from '../server/copiloto/briefing.js'

function mockRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) { this.headers[k] = v },
    status(code) { this.statusCode = code; return this },
    json(payload) { this.body = payload; return this },
  }
}

test('createCopilotoBriefingHandler valida token y guarda corte para nicolasvitale8@gmail.com', async () => {
  const inserted = []
  const fakeClient = {
    schema(name) {
      assert.equal(name, 'bitacora')
      return {
        from(table) {
          assert.equal(table, 'copiloto_briefings')
          return {
            insert(row) {
              inserted.push(row)
              return {
                select() {
                  return {
                    single: async () => ({ data: { id: row.id, titulo: row.titulo, corte_at: row.corte_at }, error: null }),
                  }
                },
              }
            },
          }
        },
      }
    },
  }

  const handler = createCopilotoBriefingHandler({
    env: {
      COPILOTO_SYNC_TOKEN: 'secret-token',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SECRET_KEY: 'service-key',
    },
    supabaseFactory: () => fakeClient,
  })

  const unauthRes = mockRes()
  await handler({ method: 'POST', headers: {}, body: {} }, unauthRes)
  assert.equal(unauthRes.statusCode, 401)

  const emptyRes = mockRes()
  await handler({ method: 'POST', headers: { authorization: 'Bearer secret-token' }, body: {} }, emptyRes)
  assert.equal(emptyRes.statusCode, 400)

  const okRes = mockRes()
  await handler({
    method: 'POST',
    headers: { authorization: 'Bearer secret-token' },
    body: {
      titulo: 'Corte operativo 08/12',
      agente: 'Fly-Ops',
      resumen: 'Todo verificado.',
      indicadores: [{ indicador: 'Sedes con escalamiento', anterior: '1', actual: '3', tendencia: 'Subió' }],
    },
  }, okRes)

  assert.equal(okRes.statusCode, 201)
  assert.equal(inserted[0].owner_email, 'nicolasvitale8@gmail.com')
  assert.equal(inserted[0].agente, 'Fly-Ops')
})
