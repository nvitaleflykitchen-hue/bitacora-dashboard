// Modelo compartido por Word y PDF; no se infieren conclusiones ni el origen de una NC.
export const textoNC = v => v == null ? '' : String(v).trim()
export function fechaNC(v) {
  const m = textoNC(v).match(/^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : textoNC(v)
}
export function modeloInformeNC(nc, { creadorNombre, capa = [], adjuntos = [] } = {}) {
  const n = textoNC(creadorNombre || nc.creadorNombre || nc.created_by)
  const emisor = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(n) || n === '—' ? '' : n
  const d = (k, v) => textoNC(v) ? `${k}: ${textoNC(v)}` : ''
  return {
    codigo: textoNC(nc.codigo), estado: textoNC(nc.estado), fecha: fechaNC(nc.fecha_apertura), emisor,
    producto: textoNC(nc.producto), lote: textoNC(nc.lote), vencimiento: fechaNC(nc.vencimiento),
    proveedor: textoNC(nc.proveedor), descripcion: textoNC(nc.descripcion),
    observaciones: [textoNC(nc.acciones_inmediatas), d('Sede', nc.sede_nombre), d('Categoría', nc.categoria),
      d('Marca', nc.marca), d('Presentación', nc.presentacion), d('Recepción', fechaNC(nc.fecha_recepcion)),
      d('Causa raíz', nc.causa_raiz), textoNC(nc.observaciones)].filter(Boolean).join('\n\n'),
    correctivas: capa.map(a => [[textoNC(a.codigo), textoNC(a.tipo)].filter(Boolean).join(' · '),
      textoNC(a.descripcion), [d('Responsable', a.responsable), d('Estado', a.estado),
      d('Fecha límite', fechaNC(a.fecha_limite)), d('Fecha de cierre', fechaNC(a.fecha_cierre))].filter(Boolean).join(' · ')
    ].filter(Boolean).join('\n')).join('\n\n'),
    conclusion: textoNC(nc.conclusion), responsable: textoNC(nc.responsable), adjuntos,
  }
}
export function enlaceNC(v) {
  try { const u = new URL(v); return ['https:', 'http:'].includes(u.protocol) ? u.href : '' } catch { return '' }
}
async function imagenAdjunto(a) {
  if (!a.mime_type?.startsWith('image/') || !enlaceNC(a.url)) return null
  let objectUrl
  try {
    const res = await fetch(a.url)
    if (!res.ok) return null
    objectUrl = URL.createObjectURL(await res.blob())
    const img = new Image(); img.src = objectUrl; await img.decode()
    const scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    return { dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height }
  } catch { return null } finally { if (objectUrl) URL.revokeObjectURL(objectUrl) }
}
export async function cargarInformeNC(nc, opts = {}) {
  const [{ getAdjuntos }, { getCapa, getUsuarioNombre }] = await Promise.all([import('./adjuntos'), import('./queries')])
  const [adjuntos, capa, creadorNombre] = await Promise.all([
    opts.adjuntos ?? getAdjuntos('no_conformidad', nc.id),
    opts.capa ?? (nc.id ? getCapa({ no_conformidad_id: nc.id }) : nc.capa || []),
    nc.created_by && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(nc.created_by) ? getUsuarioNombre(nc.created_by) : opts.creadorNombre,
  ])
  const evidencias = []
  for (const a of adjuntos || []) evidencias.push({ ...a, imagen: await imagenAdjunto(a) })
  return modeloInformeNC(nc, { creadorNombre: creadorNombre || opts.creadorNombre, capa: capa || [], adjuntos: evidencias })
}
export function descargarNC(blob, codigo, extension) {
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url
  a.download = `Informe_No_Conformidad_${(codigo || 'NC').replace(/[^\p{L}\p{N}_-]/gu, '_')}.${extension}`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
