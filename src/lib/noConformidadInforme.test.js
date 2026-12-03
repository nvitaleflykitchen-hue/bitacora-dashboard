import { describe, expect, it, vi } from 'vitest'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import JSZip from 'jszip'
import { modeloInformeNC, fechaNC, enlaceNC, cargarInformeNC } from './noConformidadInforme'
import { crearWordNC } from './noConformidadDocx'
import { crearPdfNC } from './noConformidadPdf'

vi.mock('./adjuntos', () => ({ getAdjuntos: vi.fn().mockResolvedValue([]) }))
vi.mock('./queries', () => ({ getCapa: vi.fn().mockResolvedValue([{ codigo: 'CA-1', descripcion: 'Revisar recepción' }]), getUsuarioNombre: vi.fn().mockResolvedValue('María Pérez') }))
const plantilla = readFileSync('src/assets/nc/respuesta-nc.docx')
const logo = 'data:image/png;base64,' + readFileSync('src/assets/nc/logo.png').toString('base64')
const fixture = { id: 'nc-test', codigo: 'NC-2026-EJEMPLO', estado: 'Abierta', fecha_apertura: '2026-12-02', producto: 'Ensalada', lote: 'L-2026', vencimiento: '2026-12-05', sede_nombre: 'Comedor de ejemplo', proveedor: 'Proveedor de ejemplo', categoria: 'Proveedor', descripcion: 'Se detectó una diferencia en la recepción del producto. Muestra ficticia para verificar el formato.', causa_raiz: 'Pendiente de investigación.', responsable: 'Responsable de ejemplo' }
const opts = { creadorNombre: 'María Pérez', capa: [{ codigo: 'CA-EJEMPLO', tipo: 'Correctiva', descripcion: 'Revisar el control de recepción y registrar el resultado.', responsable: 'Equipo de calidad', estado: 'Pendiente', fecha_limite: '2026-12-07' }], adjuntos: [{ nombre: 'Evidencia de ejemplo', url: 'https://example.com/evidencia.pdf', descripcion: 'Enlace ficticio de validación.' }] }
const parse = t => new DOMParser().parseFromString(t, 'application/xml')

describe('Formato Respuesta NC', () => {
  it('mantiene fechas civiles, campos vacíos y conclusiones sin inferir por el estado', () => {
    expect(fechaNC('2026-12-02')).toBe('02/12/2026')
    const m = modeloInformeNC({ estado: 'Cerrada', created_by: '00000000-0000-0000-0000-000000000000' })
    expect(m.conclusion).toBe(''); expect(m.emisor).toBe(''); expect(m.correctivas).toBe('')
    expect(enlaceNC('javascript:alert(1)')).toBe('')
  })
  it('carga CAPA solo de la NC y propaga fallos para evitar informes incompletos', async () => {
    const { getCapa } = await import('./queries')
    expect((await cargarInformeNC(fixture)).correctivas).toContain('Revisar recepción')
    expect(getCapa).toHaveBeenCalledWith({ no_conformidad_id: 'nc-test' })
    getCapa.mockRejectedValueOnce(new Error('Sin conexión'))
    await expect(cargarInformeNC(fixture)).rejects.toThrow('Sin conexión')
  })
  it('rellena el Word original, conserva estilos y escapa texto y enlaces', async () => {
    const m = modeloInformeNC({ ...fixture, descripcion: 'Texto <etiqueta> & café\nSegunda línea' }, opts)
    const bytes = await crearWordNC(m, plantilla)
    const zip = await JSZip.loadAsync(bytes), original = await JSZip.loadAsync(plantilla)
    const body = parse(await zip.file('word/document.xml').async('string'))
    expect(body.querySelector('parsererror')).toBeNull()
    expect(body.documentElement.textContent).toContain('Texto <etiqueta> & café')
    expect(body.documentElement.textContent).toContain('CA-EJEMPLO')
    expect(body.documentElement.textContent).not.toContain('Como parte de la investigación, se realizará:')
    for (const name of ['word/styles.xml', 'word/theme/theme1.xml', 'word/media/image5.png']) {
      expect(await zip.file(name).async('uint8array')).toEqual(await original.file(name).async('uint8array'))
    }
    const rels = parse(await zip.file('word/_rels/document.xml.rels').async('string'))
    expect([...rels.documentElement.children].some(n => n.getAttribute('Target') === opts.adjuntos[0].url)).toBe(true)
  })
  it('genera muestras de dos páginas y pagina contenido extenso sin truncarlo', async () => {
    const m = modeloInformeNC(fixture, opts)
    const pdf = await crearPdfNC(m, logo)
    expect(pdf.getNumberOfPages()).toBe(2)
    const long = modeloInformeNC({ ...fixture, descripcion: `${'Descripción extensa con acentos y evidencia. '.repeat(650)} FINAL-DESCRIPCION` }, { ...opts, capa: [{ descripcion: `${'Acción registrada. '.repeat(500)} FINAL-ACCION` }] })
    const large = await crearPdfNC(long, logo)
    expect(large.getNumberOfPages()).toBeGreaterThan(2)
    const output = large.output()
    expect(output).toContain('FINAL-DESCRIPCION'); expect(output).toContain('FINAL-ACCION')
    // Solo genera artefactos locales cuando se solicita una inspección visual.
    if (process.env.NC_RENDER_SAMPLES) {
      mkdirSync('.tmp-nc/samples', { recursive: true })
      for (const [name, model, document] of [['normal', m, pdf], ['largo', long, large], ['vacio', modeloInformeNC({}), await crearPdfNC(modeloInformeNC({}), logo)]]) {
        writeFileSync(`.tmp-nc/samples/${name}.pdf`, new Uint8Array(document.output('arraybuffer')))
        writeFileSync(`.tmp-nc/samples/${name}.docx`, await crearWordNC(model, plantilla))
      }
    }
  })
})


