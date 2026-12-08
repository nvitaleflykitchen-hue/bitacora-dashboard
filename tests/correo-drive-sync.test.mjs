import test from 'node:test'
import assert from 'node:assert/strict'
import { createDriveSyncHandler, classifyDriveEmail } from '../server/correo/drive-sync.js'

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    headers: {},
    setHeader(k, v) { this.headers[k] = v },
    status(code) { this.statusCode = code; return this },
    json(data) { this.body = data; return this },
  }
}

test('classifyDriveEmail clasifica presupuestos y solicitudes sin Ollama', () => {
  assert.equal(classifyDriveEmail({ asunto: 'Presupuesto cámara MDZ', cuerpo: 'Adjunto cotización' }).tipo, 'presupuesto')
  assert.equal(classifyDriveEmail({ asunto: 'Solicitud de cobertura', cuerpo: 'Urgente para turno noche' }).tipo, 'solicitud')
})

test('createDriveSyncHandler rechaza sin token y guarda correos nuevos de Drive', async () => {
  const inserted = []
  const supabaseFactory = () => ({
    schema: () => ({
      from: table => {
        if (table === 'correo_buzones') {
          return {
            select: () => ({
              eq: () => ({
                order: async () => ({ data: [{ id: 'b1', nombre: 'Correo operativo de Nicolás' }] }),
              }),
            }),
          }
        }
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null }),
              }),
            }),
          }),
          insert: row => {
            inserted.push(row)
            return {
              select: () => ({
                single: async () => ({ data: { id: row.id, carpeta: row.carpeta, tipo: row.tipo } }),
              }),
            }
          },
        }
      },
    }),
  })

  const handler = createDriveSyncHandler({
    env: {
      CORREO_DRIVE_SYNC_TOKEN: 'secret-drive-token',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SECRET_KEY: 'secret',
    },
    supabaseFactory,
  })

  const unauthRes = mockRes()
  await handler({ method: 'POST', headers: {}, body: {} }, unauthRes)
  assert.equal(unauthRes.statusCode, 401)

  const okRes = mockRes()
  await handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer secret-drive-token' },
      body: {
        carpeta: 'enviados',
        archivoNombre: 'Presupuesto_MDZ.eml',
        driveFileId: 'abc123',
        driveUrl: 'https://drive.google.com/file/d/abc123/view',
        asunto: 'Presupuesto reparación',
        remitente: 'nicolas@flykitchen.com.ar',
        destinatarios: 'proveedor@example.com',
        cuerpo: 'Enviamos orden de compra',
      },
    },
    okRes
  )
  assert.equal(okRes.statusCode, 201)
  assert.equal(okRes.body.carpeta, 'enviados')
  assert.equal(okRes.body.tipo, 'presupuesto')
  assert.equal(inserted[0].ai_modelo, 'drive-sync')
  assert.equal(inserted[0].original_path, `b1/${inserted[0].id}/original.eml`)
  assert.deepEqual(inserted[0].referencias, ['https://drive.google.com/file/d/abc123/view'])
})
