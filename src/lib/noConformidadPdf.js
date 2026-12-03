import logoUrl from '../assets/nc/logo.png'
import { cargarInformeNC, descargarNC, enlaceNC } from './noConformidadInforme'

export async function crearPdfNC(modelo, logo) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  const x = 18.5, width = 179, bottom = 254, line = 4.8
  let y = 45
  doc.setProperties({ title: `Registro tratamiento de no conformidad ${modelo.codigo}`, author: 'Fly Kitchen' })
  const font = (bold = false, size = 11) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(0) }
  const header = () => {
    doc.setDrawColor(0); doc.setLineWidth(0.25)
    doc.rect(x, 12.5, width, 28)
    doc.line(x + 55, 12.5, x + 55, 40.5); doc.line(x + 132, 12.5, x + 132, 40.5)
    doc.line(x + 132, 22.5, x + width, 22.5)
    doc.addImage(logo, 'PNG', x + 6, 16, 42.6, 17.46)
    font(true, 11)
    doc.text(['REGISTRO TRATAMIENTO DE NO', 'CONFORMIDAD'], x + 93.5, 21, { align: 'center', lineHeightFactor: 1.15 })
    font(false, 10)
    doc.text(doc.splitTextToSize(modelo.codigo, 43), x + 134, 18)
    doc.text(doc.splitTextToSize(modelo.estado, 43), x + 134, 29)
    y = 45
  }
  const page = () => { doc.addPage(); header() }
  const gap = () => { y += 4 }
  // Divide filas largas entre páginas sin reducir letra ni omitir texto.
  const row = (cells, minHeight = 8) => {
    const prepared = cells.map(c => {
      font(c.bold, c.size || 11)
      return { ...c, lines: doc.splitTextToSize(String(c.text || ''), c.width - 4) }
    })
    let count = Math.max(...prepared.map(c => c.lines.length)), offset = 0
    while (offset < count) {
      if (bottom - y < 10) page()
      const capacity = Math.max(1, Math.floor((bottom - y - 4) / line))
      const take = Math.min(count - offset, capacity)
      const desired = Math.max(offset === 0 ? minHeight : 0, take * line + 4)
      if (desired > bottom - y && offset === 0 && minHeight <= bottom - 45 && count * line + 4 <= minHeight) { page(); continue }
      const height = Math.min(bottom - y, desired)
      let left = x
      for (const c of prepared) {
        doc.setFillColor(c.gray ? 224 : 255)
        doc.rect(left, y, c.width, height, 'FD')
        font(c.bold, c.size || 11)
        const lines = c.lines.slice(offset, offset + take)
        if (lines.length) doc.text(lines, c.center ? left + c.width / 2 : left + 2, y + 5.5, { align: c.center ? 'center' : 'left', lineHeightFactor: line / ((c.size || 11) * 25.4 / 72) })
        left += c.width
      }
      y += height; offset += take
      if (offset < count) page()
    }
  }
  const heading = text => {
    if (bottom - y < 20) page()
    row([{ text, width, gray: true, bold: true, center: true, size: 10 }], 8)
  }
  const label = (text, w) => ({ text, width: w, gray: true, bold: true, size: 10 })
  const value = (text, w) => ({ text, width: w })
  header()
  row([label('FECHA DE\nRECLAMO:', 29), value(modelo.fecha, 43), label('EMITIDO POR:', 34), value(modelo.emisor, 73)], 10)
  row([label('PRODUCTO:', 29), value(modelo.producto, 43), label('LOTE:', 34), value(modelo.lote, 33), label('VTO.:', 14), value(modelo.vencimiento, 26)], 10)
  gap(); heading('ORIGEN DE LA NO CONFORMIDAD')
  const origin = (title, detail) => {
    const start = y
    row([value(title, 55), value(detail, 124)], 7.4)
    // Casillas vacías: la categoría no equivale al origen del formulario.
    doc.rect(x + 50, start + 2, 3, 3)
  }
  origin('Reclamo Cliente', 'Cliente:')
  origin('Proveedor / Mercadería', `Proveedor: ${modelo.proveedor}`)
  origin('Procesos Internos', 'Cliente:\nProveedor:\nAccidente:')
  origin('Notif. de autoridades', 'Autoridad emisora:')
  origin('Auditorías', 'Interna / Externa:')
  gap(); heading('DESCRIPCIÓN DE LA NO CONFORMIDAD')
  row([value(modelo.descripcion, width)], 15)
  row([{ text: 'Responsable de descripción:', width: 73, bold: true, size: 10 }, value(modelo.emisor, 106)])
  heading('ACCIONES INMEDIATAS / CONTINGENTES / OBSERVACIONES')
  row([value(modelo.observaciones, width)], 58)
  page()
  row([value(`Acciones correctivas\n\n${modelo.correctivas}`, width)], 56.5)
  row([{ text: `Conclusión\n\n${modelo.conclusion}`, width }], 32)
  row([{ text: 'Responsable de aplicación:', width: 73, bold: true, size: 10 }, value(modelo.responsable, 106)])
  gap()
  font(true); doc.text('Adjuntos', x + 2, y + 5); y += 10
  for (const [i, a] of modelo.adjuntos.entries()) {
    if (bottom - y < 35) page()
    row([{ text: a.nombre || `Adjunto ${i + 1}`, width, bold: true }])
    if (a.imagen) {
      const scale = Math.min(width / a.imagen.width, 110 / a.imagen.height)
      const w = a.imagen.width * scale, h = a.imagen.height * scale
      if (y + h + 4 > bottom) page()
      doc.addImage(a.imagen.dataUrl, 'PNG', x, y + 2, w, h); y += h + 4
    }
    const url = enlaceNC(a.url)
    if (url) {
      if (y + 8 > bottom) page()
      font(false, 10); doc.setTextColor(20, 60, 140)
      doc.textWithLink(a.imagen ? 'Abrir archivo original' : 'Abrir adjunto', x + 2, y + 5, { url }); y += 8
    }
    if (a.descripcion) row([value(a.descripcion, width)])
    gap()
  }
  for (let i = 1; i <= doc.getNumberOfPages(); i++) {
    doc.setPage(i); font(false, 9); doc.text(`${i} / ${doc.getNumberOfPages()}`, x + width, 266, { align: 'right' })
  }
  return doc
}
export async function generarInformeNoConformidadPDF(nc, opts = {}) {
  const modelo = await cargarInformeNC(nc, opts)
  const response = await fetch(logoUrl)
  if (!response.ok) throw new Error('No se pudo cargar el logo del formato NC.')
  const doc = await crearPdfNC(modelo, new Uint8Array(await response.arrayBuffer()))
  descargarNC(doc.output('blob'), modelo.codigo, 'pdf')
}
