import plantillaUrl from '../assets/nc/respuesta-nc.docx?url'
import { cargarInformeNC, descargarNC, enlaceNC } from './noConformidadInforme'

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const REL = 'http://schemas.openxmlformats.org/package/2006/relationships'
const xml = text => new DOMParser().parseFromString(text, 'application/xml')
const serialize = doc => new XMLSerializer().serializeToString(doc)
const children = (el, name) => [...el.children].filter(n => n.localName === name)

// Conserva el paquete OOXML recibido: estilos, temas, logo y encabezado originales.
export async function crearWordNC(modelo, plantilla) {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(plantilla)
  const doc = xml(await zip.file('word/document.xml').async('string'))
  const body = doc.getElementsByTagNameNS(W, 'body')[0]
  const tables = children(body, 'tbl')
  const el = (name, attrs = {}) => {
    const n = doc.createElementNS(W, `w:${name}`)
    for (const [k, v] of Object.entries(attrs)) n.setAttributeNS(W, `w:${k}`, String(v))
    return n
  }
  const paragraph = (text, { bold = false, underline = false, pageBreak = false } = {}) => {
    const p = el('p'), props = el('pPr')
    props.append(el('spacing', { before: 80, after: 80, line: 260, lineRule: 'auto' }))
    if (pageBreak) props.append(el('pageBreakBefore'))
    p.append(props)
    String(text || '').split('\n').forEach((line, i) => {
      const r = el('r'), rp = el('rPr')
      rp.append(el('rFonts', { ascii: 'Calibri', hAnsi: 'Calibri' }), el('sz', { val: 24 }))
      if (bold) rp.append(el('b'))
      if (underline) rp.append(el('u', { val: 'single' }))
      r.append(rp)
      if (i) r.append(el('br'))
      const t = el('t'); t.setAttribute('xml:space', 'preserve'); t.textContent = line
      r.append(t); p.append(r)
    })
    return p
  }
  const cell = (t, row, col) => children(children(t, 'tr')[row], 'tc')[col]
  const fill = (c, text) => { children(c, 'p').forEach(p => p.remove()); c.append(paragraph(text)) }
  fill(cell(tables[0], 0, 1), modelo.fecha)
  fill(cell(tables[0], 0, 3), modelo.emisor)
  fill(cell(tables[0], 1, 1), modelo.producto)
  fill(cell(tables[0], 1, 3), modelo.lote)
  fill(cell(tables[0], 1, 5), modelo.vencimiento)
  fill(cell(tables[1], 2, 1), `Proveedor: ${modelo.proveedor}`)
  fill(cell(tables[2], 1, 0), modelo.descripcion)
  fill(cell(tables[2], 2, 1), modelo.emisor)

  // El cuadro flotante pasa a flujo normal: contenido largo puede continuar sin superponerse.
  const actions = tables[3], tableProps = children(actions, 'tblPr')[0]
  children(tableProps, 'tblpPr').forEach(n => n.remove())
  tableProps.append(el('tblInd', { w: -632, type: 'dxa' }))
  const rows = children(actions, 'tr')
  const contentRow = rows[0].cloneNode(true), applicationRow = rows[1].cloneNode(true)
  rows.forEach(r => r.remove())
  const makeRow = (height, content) => {
    const row = contentRow.cloneNode(true)
    children(row, 'trPr').forEach(n => n.remove())
    const pr = el('trPr'); pr.append(el('trHeight', { val: height, hRule: 'atLeast' })); row.prepend(pr)
    const c = children(row, 'tc')[0]
    children(c, 'p').forEach(p => p.remove()); c.append(...content)
    return row
  }
  actions.append(makeRow(3300, [paragraph(modelo.observaciones)]))
  const second = actions.cloneNode(true)
  children(second, 'tr').forEach(n => n.remove())
  second.append(makeRow(3200, [paragraph('Acciones correctivas', { underline: true }), paragraph(modelo.correctivas)]))
  second.append(makeRow(1800, [paragraph('Conclusión', { bold: true }), paragraph(modelo.conclusion)]))
  fill(children(applicationRow, 'tc')[1], modelo.responsable)
  second.append(applicationRow)
  actions.after(paragraph('', { pageBreak: true }), second)

  if (zip.file('word/header1.xml')) {
    const header = xml(await zip.file('word/header1.xml').async('string'))
    const ht = header.getElementsByTagNameNS(W, 'tbl')[0]
    if (ht) { fill(cell(ht, 0, 2), modelo.codigo); fill(cell(ht, 1, 2), modelo.estado) }
    zip.file('word/header1.xml', serialize(header))
  }
  const sect = children(body, 'sectPr')[0]
  let afterTitle = false
  for (const p of children(body, 'p')) {
    if (p.textContent === 'Adjuntos') afterTitle = true
    else if (afterTitle && !p.textContent) p.remove()
  }
  const rels = xml(await zip.file('word/_rels/document.xml.rels').async('string'))
  const addRel = (id, type, target, external = false) => {
    const rel = rels.createElementNS(REL, 'Relationship')
    rel.setAttribute('Id', id); rel.setAttribute('Type', `${R}/${type}`); rel.setAttribute('Target', target)
    if (external) rel.setAttribute('TargetMode', 'External')
    rels.documentElement.append(rel)
  }
  for (const [i, a] of modelo.adjuntos.entries()) {
    const title = paragraph(a.nombre || `Adjunto ${i + 1}`, { bold: true })
    children(title, 'pPr')[0].append(el('keepNext')); body.insertBefore(title, sect)
    if (a.imagen) {
      const { dataUrl, width, height } = a.imagen
      const scale = Math.min(480 / width, 400 / height, 1)
      const cx = Math.round(width * scale * 9525), cy = Math.round(height * scale * 9525)
      const id = `rIdNCImage${i}`
      zip.file(`word/media/nc-${i}.png`, dataUrl.split(',')[1], { base64: true })
      addRel(id, 'image', `media/nc-${i}.png`)
      const drawing = xml(`<w:p xmlns:w="${W}" xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:r><w:drawing><wp:inline><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${1000 + i}" name="Evidencia ${i + 1}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="Evidencia"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`)
      body.insertBefore(doc.importNode(drawing.documentElement, true), sect)
    }
    const url = enlaceNC(a.url)
    if (url) {
      const p = paragraph(a.imagen ? 'Abrir archivo original' : 'Abrir adjunto')
      const link = el('hyperlink'); link.setAttributeNS(R, 'r:id', `rIdNCLink${i}`)
      children(p, 'r').forEach(r => link.append(r)); p.append(link)
      addRel(`rIdNCLink${i}`, 'hyperlink', url, true); body.insertBefore(p, sect)
    }
    if (a.descripcion) body.insertBefore(paragraph(a.descripcion), sect)
  }
  zip.file('word/document.xml', serialize(doc)); zip.file('word/_rels/document.xml.rels', serialize(rels))
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
export async function generarInformeNoConformidadDOCX(nc, opts = {}) {
  const [modelo, response] = await Promise.all([cargarInformeNC(nc, opts), fetch(plantillaUrl)])
  if (!response.ok) throw new Error('No se pudo cargar el formato de NC de Fly Kitchen.')
  const bytes = await crearWordNC(modelo, await response.arrayBuffer())
  descargarNC(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), modelo.codigo, 'docx')
}
