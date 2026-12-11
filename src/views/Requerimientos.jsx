import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useAuth } from '../lib/auth'
import { getRequerimientos, createRequerimiento, updateRequerimiento, getSedes, getContactos, getPerfiles, getRegistroById, getAllSedeContactos, crearEntregaCompras, registrarAvisoEntregaCompras, confirmarEntregaCompras, crearComentario } from '../lib/queries'
import ContactosQuickBtn from '../components/ContactosQuickBtn'
import { Plus, RefreshCw, ShoppingCart, X, ExternalLink, Image, Mail, MessageCircle, Paperclip, Eye, EyeOff, Clock3, Lock, BookOpen, ChevronDown, ChevronUp, Users, Save, FileText, PackageCheck, Store, ScanLine } from 'lucide-react'
import AdjuntosPanel from '../components/AdjuntosPanel'
import RegistroModal from '../components/RegistroModal'
import { uploadAdjunto } from '../lib/adjuntos'
import { fmtFecha } from '../lib/dateUtils'
import { confirmar, pedirTexto, toast } from '../lib/feedback'
import { mensajeError } from '../lib/errores'
import { agruparRecibidosPorSede, buildRetiroMessage, DESTINOS_INVENTARIO, whatsappRetiroHref } from '../lib/comprasEntrega'
import { operationalStateLabel } from '../lib/operationalStates'
import useFormDraft from '../hooks/useFormDraft'
import FormDraftNotice from '../components/FormDraftNotice'
import FormErrorSummary from '../components/FormErrorSummary'
import ComprasProveedoresModal from '../components/ComprasProveedoresModal'
import OrdenCompraPanel from '../components/OrdenCompraPanel'
import AssetQrScannerModal from '../components/AssetQrScannerModal'
import { escanearSeguimientoCompra, parsePurchaseTrackingValue } from '../lib/comprasWorkflow'

const ESTADOS   = ['Pendiente','Observado','Aprobado','Enviado','En compra','Recibido','Cumplido','Rechazado','Cancelado']
const KANBAN_ACTIVOS = ['Pendiente','Aprobado','Enviado','En compra','Recibido']
const RESUMEN_ESTADOS = ['Pendiente','Aprobado','Enviado','En compra','Recibido','Cumplido']
const URGENCIAS = ['alta','media','baja']
const TIPOS     = ['reposicion','prueba','unica']
const SLA_DIAS  = { alta:3, media:7, baja:15 }
const ESTADOS_CERRADOS = new Set(['Cumplido','Rechazado','Cancelado'])
const ESTADO_TIMESTAMP = {
  Observado:'observado_at', Aprobado:'aprobado_at', Enviado:'enviado_at',
  'En compra':'compra_iniciada_at', Recibido:'recibido_at', Cumplido:'cumplido_at',
  Rechazado:'rechazado_at', Cancelado:'cancelado_at',
}

const normalizar = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function ObservationModal({ personas, onClose, onConfirm }) {
  const [texto, setTexto] = useState('')
  const [caret, setCaret] = useState(0)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const textareaRef = useRef(null)
  const before = texto.slice(0, caret)
  const mentionStart = before.lastIndexOf('@')
  const mentionQuery = mentionStart >= 0 && (mentionStart === 0 || /\s/.test(before[mentionStart - 1])) ? before.slice(mentionStart + 1) : null
  const options = useMemo(() => {
    if (mentionQuery === null || /[\n\r,.;:!?()[\]{}]/.test(mentionQuery)) return []
    const terms = normalizar(mentionQuery).split(/\s+/).filter(Boolean)
    return personas.filter(persona => {
      const searchable = normalizar(`${persona.nombre || ''} ${persona.email || ''} ${persona.rol || ''}`)
      return terms.every(term => searchable.includes(term))
    }).slice(0, 7)
  }, [mentionQuery, personas])

  const insertMention = persona => {
    const mention = `@${persona.nombre}`
    const next = `${texto.slice(0, mentionStart)}${mention} ${texto.slice(caret).replace(/^\s+/, '')}`
    const nextCaret = mentionStart + mention.length + 1
    setTexto(next); setCaret(nextCaret); setSelectedIndex(0)
    requestAnimationFrame(() => { textareaRef.current?.focus(); textareaRef.current?.setSelectionRange(nextCaret, nextCaret) })
  }
  const submit = () => {
    const value = texto.trim()
    if (!value) return
    const mentionedIds = personas.filter(persona => value.includes(`@${persona.nombre}`)).map(persona => persona.id)
    onConfirm(value, [...new Set(mentionedIds)])
  }
  return <div className="modal-overlay" style={{ zIndex:80 }}>
    <div className="glass fade-in" style={{ width:'min(500px,calc(100vw - 28px))', padding:'1.35rem', position:'relative' }}>
      <p style={{ color:'var(--text)', fontWeight:700, fontSize:'.86rem' }}>Observar requerimiento</p>
      <p style={{ color:'var(--text-dim)', fontSize:'.68rem', margin:'5px 0 12px' }}>Indicá qué debe corregirse. Escribí @ para mencionar y notificar a un usuario.</p>
      <div style={{ position:'relative' }}>
        <textarea ref={textareaRef} autoFocus rows={4} className="input-dark w-full" value={texto} onChange={event=>{setTexto(event.target.value);setCaret(event.target.selectionStart || 0)}} onClick={event=>setCaret(event.currentTarget.selectionStart || 0)} onKeyUp={event=>setCaret(event.currentTarget.selectionStart || 0)} onKeyDown={event=>{
          if (!options.length) return
          if (event.key==='ArrowDown') { event.preventDefault(); setSelectedIndex(index=>(index+1)%options.length) }
          if (event.key==='ArrowUp') { event.preventDefault(); setSelectedIndex(index=>(index-1+options.length)%options.length) }
          if (event.key==='Enter' || event.key==='Tab') { event.preventDefault(); insertMention(options[selectedIndex] || options[0]) }
        }}/>
        {options.length>0 && <div style={{ position:'absolute', left:0, right:0, top:'100%', zIndex:2, background:'var(--surface)', border:'1px solid rgba(57,255,20,.28)', maxHeight:210, overflowY:'auto' }}>
          {options.map((persona,index)=><button type="button" key={persona.id} onMouseDown={event=>{event.preventDefault();insertMention(persona)}} style={{ width:'100%', textAlign:'left', padding:'9px 11px', border:0, color:index===selectedIndex?'var(--phosphor)':'var(--text)', background:index===selectedIndex?'rgba(57,255,20,.08)':'transparent' }}><strong>@{persona.nombre}</strong><span style={{ color:'var(--text-dim)', marginLeft:8, fontSize:'.62rem' }}>{persona.email || persona.rol}</span></button>)}
        </div>}
      </div>
      <div style={{ display:'flex', justifyContent:'flex-end', gap:8, marginTop:16 }}><button className="btn-ghost" onClick={onClose}>Cancelar</button><button className="btn-primary" disabled={!texto.trim()} onClick={submit}>Observado</button></div>
    </div>
  </div>
}

const EQUIPO_COMPRAS = [
  {
    nombre:'Diego Olivares', cargo:'Gerente de Compras', nivel:1,
    telefono:'+54 9 351 200-2939',
    emails:['compras.gerencia@serviciosdrill.com.ar'],
    alcance:'Dirección y coordinación general del proceso de compras.',
  },
  {
    nombre:'Leandro Villaruel', cargo:'Analista de Compras', nivel:2,
    telefono:'+54 9 3512 39-7064',
    alcance:'Fly Kitchen Planta: fábricas, hospitales, CCI y líneas aéreas.',
  },
  {
    nombre:'Analía Roberto', cargo:'Analista de Compras', nivel:2,
    telefono:'+54 9 3516 50-5825',
    alcance:'Compras de proveedor Arcor para cocinas in situ.',
  },
  {
    nombre:'Martina Figueroa', cargo:'Soporte Administrativo de Compras', nivel:2,
    alcance:'Carga de facturas al sistema. Contacto directo pendiente de confirmar.',
  },
  {
    nombre:'Diego Ferrarassi', cargo:'Analista de Compras Jr', nivel:3,
    telefono:'+54 9 3513 62-7911',
    alcance:'Fly Kitchen Interior: comedores in situ, hospitales, educación y escalas. Bajo supervisión de Leandro Villaruel.',
  },
]

function whatsappHref(telefono) {
  const digits = String(telefono || '').replace(/\D/g, '').replace(/^0+/, '')
  if (!digits) return ''
  if (digits.startsWith('549')) return `https://wa.me/${digits}`
  if (digits.startsWith('54')) return `https://wa.me/549${digits.slice(2).replace(/^9/, '')}`
  return `https://wa.me/549${digits.replace(/^9/, '')}`
}

function EquipoComprasNode({ persona, accent = '#60A5FA' }) {
  return (
    <article style={{ width:260, minHeight:178, padding:'13px', border:`1px solid ${accent}55`, borderRadius:5, background:'var(--surface)', boxShadow:'0 10px 24px rgba(0,0,0,.2)' }}>
      <p style={{ color:accent, fontSize:'.57rem', letterSpacing:'.08em', fontFamily:'monospace' }}>{persona.cargo.toUpperCase()}</p>
      <h3 style={{ color:'var(--text)', fontSize:'.82rem', fontWeight:750, marginTop:5 }}>{persona.nombre}</h3>
      <p style={{ color:'var(--text-dim)', fontSize:'.62rem', lineHeight:1.45, marginTop:6 }}>{persona.alcance}</p>
      {persona.telefono && <p style={{ color:'var(--paper-muted, rgba(255,255,255,.5))', fontSize:'.59rem', marginTop:7 }}>{persona.telefono}</p>}
      {(persona.emails||[]).map(email=><a key={email} href={`mailto:${email}`} style={{ color:'rgba(96,165,250,.8)', display:'block', fontSize:'.56rem', marginTop:3, overflowWrap:'anywhere' }}>{email}</a>)}
      <div style={{ display:'flex', flexWrap:'wrap', gap:5, marginTop:9 }}>
        {persona.telefono && <a href={whatsappHref(persona.telefono)} target="_blank" rel="noreferrer" className="btn-ghost" style={{ display:'flex', alignItems:'center', gap:4, fontSize:'.58rem', textDecoration:'none', padding:'4px 7px' }}><MessageCircle size={9}/> WhatsApp</a>}
        {(persona.emails||[]).length>0 && <a href={`mailto:${persona.emails.join(';')}`} className="btn-ghost" style={{ display:'flex', alignItems:'center', gap:4, fontSize:'.58rem', textDecoration:'none', padding:'4px 7px' }}><Mail size={9}/> Email</a>}
      </div>
    </article>
  )
}

function EquipoComprasModal({ onClose }) {
  const gerente = EQUIPO_COMPRAS.find(p=>p.nivel===1)
  const leandro = EQUIPO_COMPRAS.find(p=>p.nombre.startsWith('Leandro'))
  const analia = EQUIPO_COMPRAS.find(p=>p.nombre.startsWith('Analía'))
  const martina = EQUIPO_COMPRAS.find(p=>p.nombre.startsWith('Martina'))
  const diego = EQUIPO_COMPRAS.find(p=>p.nombre.startsWith('Diego'))
  return (
    <div className="modal-overlay" style={{ zIndex:60 }}>
      <div className="glass fade-in" style={{ width:'min(1040px,96vw)', maxHeight:'90vh', overflow:'auto', background:'var(--surface)', border:'1px solid rgba(57,255,20,.2)', borderRadius:5 }}>
        <div style={{ padding:'1rem 1.2rem', display:'flex', justifyContent:'space-between', gap:12, borderBottom:'1px solid rgba(255,255,255,.08)' }}>
          <div>
            <h2 style={{ color:'var(--text)', fontWeight:800, fontSize:'1rem' }}>Equipo de Compras</h2>
            <p style={{ color:'var(--text-dim)', fontSize:'.62rem', marginTop:3 }}>Directorio y alcance operativo · referencia recibida 21/05/2026</p>
          </div>
          <button className="btn-ghost" onClick={onClose} aria-label="Cerrar formulario"><X size={14}/></button>
        </div>
        <div style={{ padding:'1.2rem', minWidth:900 }}>
          <div style={{ display:'flex', justifyContent:'center' }}><EquipoComprasNode persona={gerente} accent="var(--phosphor)"/></div>
          <div style={{ height:28, width:1, background:'rgba(57,255,20,.45)', margin:'0 auto' }}/>
          <div style={{ position:'relative', display:'grid', gridTemplateColumns:'repeat(3,260px)', justifyContent:'center', gap:42 }}>
            <div style={{ position:'absolute', height:1, background:'rgba(57,255,20,.35)', top:0, left:'calc(50% - 302px)', right:'calc(50% - 302px)' }}/>
            {[leandro, analia, martina].map(persona=>(
              <div key={persona.nombre} style={{ display:'flex', flexDirection:'column', alignItems:'center' }}>
                <div style={{ height:24, width:1, background:'rgba(57,255,20,.35)' }}/>
                <EquipoComprasNode persona={persona}/>
              </div>
            ))}
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(3,260px)', justifyContent:'center', gap:42 }}>
            <div style={{ display:'flex', flexDirection:'column', alignItems:'center' }}>
              <div style={{ height:28, width:1, background:'rgba(96,165,250,.4)' }}/>
              <EquipoComprasNode persona={diego} accent="#2DD4BF"/>
            </div>
            <div/><div/>
          </div>
        </div>
      </div>
    </div>
  )
}
const TRANSICIONES = {
  Pendiente:['Observado','Rechazado','Cancelado'],
  Observado:['Pendiente','Rechazado','Cancelado'],
  Aprobado:['Observado','Rechazado','Cancelado'],
  Enviado:['En compra','Recibido','Cancelado'],
  'En compra':['Cancelado'],
  Recibido:['En compra'],
  Cumplido:[], Rechazado:[], Cancelado:[],
}

function estadosDisponibles(req) {
  if (!req?.estado) return ESTADOS
  return [req.estado, ...(TRANSICIONES[req.estado] || [])]
}

import { URGENCIA_COLOR as URG_COLOR, REQ_ESTADO_COLOR as EST_COLOR } from '../lib/estados'
import SkeletonTable from '../components/SkeletonTable'
import usePersistedState from '../hooks/usePersistedState'
import { generarReporteEficienciaCompras } from '../lib/comprasEficienciaPdf'

const colHeader = {
  Pendiente: { color:'var(--paper-muted, rgba(255,255,255,0.35))', bg:'rgba(107,114,128,0.08)' },
  Observado: { color:'#FB923C',                    bg:'rgba(251,146,60,0.08)' },
  Aprobado:  { color:'#60A5FA',               bg:'rgba(59,130,246,0.08)' },
  Enviado:   { color:'#F59E0B',               bg:'rgba(245,158,11,0.07)' },
  'En compra':{ color:'#A78BFA',              bg:'rgba(167,139,250,0.08)' },
  Recibido:  { color:'#2DD4BF',               bg:'rgba(45,212,191,0.08)' },
  Cumplido:  { color:'#39FF14',               bg:'rgba(57,255,20,0.07)' },
  Rechazado: { color:'#F87171',               bg:'rgba(248,113,113,0.08)' },
  Cancelado: { color:'rgba(107,114,128,0.4)', bg:'rgba(107,114,128,0.04)' },
}

function diasHabilesEntre(inicio, fin = new Date()) {
  if (!inicio) return null
  const start = new Date(inicio)
  const end = new Date(fin)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) return 0
  start.setHours(0,0,0,0); end.setHours(0,0,0,0)
  let dias = 0
  for (const d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
    const day = d.getDay()
    if (day !== 0 && day !== 6) dias++
  }
  return dias
}

function promedio(valores) {
  const validos = valores.filter(v=>Number.isFinite(v))
  return validos.length ? validos.reduce((a,b)=>a+b,0) / validos.length : null
}

function mediana(valores) {
  const validos = valores.filter(v=>Number.isFinite(v)).sort((a,b)=>a-b)
  if (!validos.length) return null
  const mitad = Math.floor(validos.length / 2)
  return validos.length % 2 ? validos[mitad] : (validos[mitad - 1] + validos[mitad]) / 2
}

function buildTransitionPayload(req, nuevoEstado, perfil, comentario = '') {
  if (!req || req.estado === nuevoEstado) return { estado:nuevoEstado }
  const now = new Date().toISOString()
  const evento = {
    de:req.estado || null, a:nuevoEstado, comentario:comentario || null,
    actor_id:perfil?.id || null, actor:perfil?.nombre || perfil?.email || 'Usuario', fecha:now,
  }
  const payload = {
    estado:nuevoEstado,
    historial_estados:[...(Array.isArray(req.historial_estados) ? req.historial_estados : []), evento],
  }
  const timestamp = ESTADO_TIMESTAMP[nuevoEstado]
  if (timestamp) payload[timestamp] = now
  if (nuevoEstado === 'Enviado') payload.sla_dias = SLA_DIAS[req.urgencia] || SLA_DIAS.media
  if (nuevoEstado === 'Observado' || nuevoEstado === 'Rechazado') payload.observacion_aprobacion = comentario
  return payload
}

function inicioEtapa(req) {
  const field = ESTADO_TIMESTAMP[req.estado]
  return (field && req[field]) || req.updated_at || req.created_at
}

function buildEmailSignature(perfil) {
  const email = String(perfil?.email || '').trim().toLowerCase()
  if (!email || email === 'nicolasvitale8@gmail.com') {
    return 'Gracias,\nNicolás Vitale\nCoordinador de Operaciones Multisede\nFly Kitchen S.A.'
  }
  return `Gracias,\n${perfil?.nombre || 'Equipo Operativo'}\nFly Kitchen S.A.`
}

function buildEmailBody(req, sedes, perfil) {
  const sede = req.sedes?.nombre || req.sede_nombre || 'General'
  const numero = req.numero || req.id || 'nuevo'
  const urgencia = req.urgencia ? String(req.urgencia).toUpperCase() : 'MEDIA'
  const cantidad = req.cantidad ? ` (${req.cantidad} ${req.unidad_medida || ''})`.trimEnd() : ''
  const lines = [
    'Hola,',
    '',
    `Solicito gestionar el siguiente requerimiento de compra (#${numero}) para ${sede}:`,
    '',
    `• Qué se necesita: ${req.descripcion || '—'}${cantidad}`,
    `• Solicitante: ${req.solicitante || '—'}`,
    `• Urgencia: ${urgencia}`,
  ]
  if (req.fecha_necesidad) lines.push(`• Fecha de necesidad: ${fmtFecha(req.fecha_necesidad)}`)
  if (req.sector_maquina) lines.push(`• Sector / Máquina: ${req.sector_maquina}`)
  if (req.tipo_compra) lines.push(`• Tipo: ${req.tipo_compra}`)
  if (req.periodo_consumo) lines.push(`• Período de consumo: ${req.periodo_consumo}`)
  lines.push(`• Justificación: ${req.justificacion || '—'}`)
  if (req.funcion) lines.push(`• Función: ${req.funcion}`)
  if (req.proveedor_sugerido) lines.push(`• Proveedor sugerido: ${req.proveedor_sugerido}`)
  if (req.fecha_compromiso) lines.push(`• Fecha compromiso: ${fmtFecha(req.fecha_compromiso)}`)
  if (req.observacion_aprobacion) lines.push('', `Observación: ${req.observacion_aprobacion}`)
  if (req.imagen_url) lines.push(`• Evidencia: ${req.imagen_url}`)
  if (req.comentarios) lines.push(`• Comentarios: ${req.comentarios}`)
  lines.push(
    '',
    'Por favor confirmar recepción, proveedor asignado y fecha estimada de entrega.',
    '',
    buildEmailSignature(perfil),
  )
  return encodeURIComponent(lines.join('\n'))
}

function shareRequerimiento(req, sedes, channel, perfil, fallbackEmail = '') {
  const sede = req.sedes?.nombre || req.sede_nombre || 'General'
  const prefix = ['alta', 'critica'].includes(String(req.urgencia || '').toLowerCase()) ? 'Urgente: ' : ''
  const subject = encodeURIComponent(`${prefix}Requerimiento #${req.numero || req.id || 'nuevo'} · ${sede} — ${req.descripcion?.substring(0, 50) || 'Compra'}`)
  const body = buildEmailBody(req, sedes, perfil)
  if (channel === 'whatsapp') {
    window.open(`https://wa.me/?text=${body}`, '_blank', 'noopener,noreferrer')
    return
  }
  const rawTo = String(req.enviado_a || '').trim()
  const to = rawTo.includes('@') ? rawTo : String(fallbackEmail || '').trim()
  window.open(`mailto:${to}?subject=${subject}&body=${body}`, '_blank')
}

// ─── Modal Form ────────────────────────────────────────────
function RequerimientoForm({ req, sedes, solicitantes, perfil, emailCompras, canManage, isAdmin, onClose, onSaved }) {
  const [savedReq, setSavedReq] = useState(req || null)
  const activeReq = savedReq || req
  useEffect(() => {
    if (req?.id) setSavedReq(req)
  }, [req])
  const editing = !!activeReq?.id
  const contenidoBloqueado = editing && (!!activeReq?.enviado_at || ['Enviado','En compra','Recibido','Cumplido','Rechazado','Cancelado'].includes(activeReq?.estado))
  const [form, setForm] = useState({
    sede_id:           req?.sede_id           || '',
    sede_nombre:       req?.sede_nombre        || '',
    solicitante:       req?.solicitante        || '',
    cantidad:          req?.cantidad           || '',
    unidad_medida:     req?.unidad_medida      || '',
    descripcion:       req?.descripcion        || '',
    periodo_consumo:   req?.periodo_consumo    || '',
    justificacion:     req?.justificacion      || '',
    funcion:           req?.funcion            || '',
    sector_maquina:    req?.sector_maquina     || '',
    proveedor_sugerido:req?.proveedor_sugerido || '',
    tipo_compra:       req?.tipo_compra        || 'reposicion',
    comentarios:       req?.comentarios        || '',
    imagen_url:        req?.imagen_url         || '',
    urgencia:          req?.urgencia           || 'media',
    estado:            req?.estado             || 'Pendiente',
    fecha_necesidad:   req?.fecha_necesidad    || '',
    fecha_compromiso:  req?.fecha_compromiso   || '',
    observacion_aprobacion:req?.observacion_aprobacion || '',
    enviado_a:         req?.enviado_a          || emailCompras || '',
    destino_inventario:req?.destino_inventario || 'insumo',
    categoria_inventario:req?.categoria_inventario || '',
  })
  const [saving, setSaving] = useState(false)
  const [justCreated, setJustCreated] = useState(false)
  const [archivos, setArchivos] = useState([])
  const [showOrigen, setShowOrigen] = useState(false)
  const [origenData, setOrigenData] = useState(null)
  const [formErrors, setFormErrors] = useState([])
  const draft = useFormDraft({
    key:`requerimiento-${perfil?.id || 'usuario'}`,
    value:form,
    setValue:setForm,
    enabled:!editing,
    isMeaningful:data => Boolean(data?.descripcion?.trim() || data?.justificacion?.trim() || data?.cantidad),
  })
  const set = (k,v) => setForm(f=>({...f,[k]:v}))

  const handleVerOrigen = async () => {
    if (!activeReq?.origen_registro_id) return
    try {
      const data = await getRegistroById(activeReq.origen_registro_id)
      setOrigenData(data)
      setShowOrigen(true)
    } catch (e) {
      console.error(e)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errors = []
    if (!form.descripcion.trim()) errors.push({ field:'requerimiento-descripcion', label:'Descripción', message:'es obligatoria' })
    if (editing && ['Observado','Rechazado'].includes(form.estado) && form.estado !== activeReq.estado && !form.observacion_aprobacion.trim()) {
      errors.push({ field:'requerimiento-observacion', label:'Motivo', message:'es obligatorio para observar o rechazar' })
    }
    setFormErrors(errors)
    if (errors.length) {
      toast.warn('Revisá los campos indicados antes de guardar.')
      return
    }
    setSaving(true)
    try {
      let payload = {
        ...form,
        sede_id: form.sede_id || null,
        sede_nombre: sedes.find(s=>String(s.id)===String(form.sede_id))?.nombre || form.sede_nombre || null,
        cantidad: form.cantidad ? Number(form.cantidad) : null,
        fecha_necesidad: form.fecha_necesidad || null,
        fecha_compromiso: form.fecha_compromiso || null,
      }
      if (editing && form.estado !== activeReq.estado) {
        payload = { ...payload, ...buildTransitionPayload(activeReq, form.estado, perfil, form.observacion_aprobacion.trim()) }
      }
      const saved = editing
        ? await updateRequerimiento(activeReq.id, payload)
        : await createRequerimiento(payload)
      if (!editing && archivos.length > 0 && saved?.id) {
        await Promise.all(archivos.map(f => uploadAdjunto('requerimiento', saved.id, f)))
      }
      setSavedReq(saved)
      setJustCreated(!editing)
      if (!editing) draft.clearDraft()
      await onSaved()
    } catch(err) { toast.error('Error: ' + mensajeError(err)) }
    finally { setSaving(false) }
  }

  const L = { color:'var(--text-dim)', fontSize:'0.62rem', letterSpacing:'0.08em', textTransform:'uppercase', fontFamily:'monospace', display:'block', marginBottom:4 }

  return (
    <div className="modal-overlay">
      <div className="glass hud-corner fade-in rounded" style={{ borderRadius:3, width:'100%', maxWidth:640, maxHeight:'92vh', overflowY:'auto' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'0.9rem 1.25rem', borderBottom:'1px solid rgba(57,255,20,0.1)', position:'sticky', top:0, background:'var(--surface)', zIndex:1 }}>
          <div style={{ display:'flex', alignItems:'center', gap:10 }}>
            <ShoppingCart size={14} style={{ color:'var(--phosphor)' }}/>
            <h2 className="font-title font-bold" style={{ color:'var(--text)', fontSize:'0.95rem' }}>
              {editing ? `Requerimiento #${activeReq.numero||activeReq.id}` : 'Nuevo Requerimiento de Compra'}
            </h2>
            {editing && activeReq?.origen_registro_id && (
              <button type="button" onClick={handleVerOrigen} className="btn-ghost" style={{ fontSize:'0.7rem', padding:'0.2rem 0.5rem' }}>
                👁 Ver reporte origen
              </button>
            )}
          </div>
          <button onClick={onClose} aria-label="Cerrar detalle" className="btn-ghost" style={{ padding:'0.3rem' }}><X size={14}/></button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding:'1rem 1.25rem', display:'flex', flexDirection:'column', gap:12 }}>
          <FormDraftNotice recovered={draft.recovered} savedAt={draft.savedAt} onDiscard={!editing ? () => {
            draft.clearDraft()
            setForm(f => ({ ...f, descripcion:'', cantidad:'', unidad_medida:'', justificacion:'', funcion:'', sector_maquina:'', proveedor_sugerido:'', comentarios:'', imagen_url:'', fecha_necesidad:'' }))
          } : undefined} />
          <FormErrorSummary errors={formErrors} />
          {contenidoBloqueado && (
            <div style={{ display:'flex', alignItems:'center', gap:8, padding:'9px 11px', border:'1px solid rgba(245,158,11,0.3)', background:'rgba(245,158,11,0.07)', color:'#F59E0B', borderRadius:3, fontSize:'0.68rem' }}>
              <Lock size={13}/>
              Requerimiento enviado: los datos originales están bloqueados. Sólo podés avanzar el proceso, actualizar el compromiso y agregar documentación.
            </div>
          )}
          {/* Sede + Solicitante */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
            <div>
              <label style={L}>Sede</label>
              <select disabled={contenidoBloqueado} className="input-dark" value={form.sede_id} onChange={e=>set('sede_id',e.target.value)}>
                <option value="">— General —</option>
                {sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
            </div>
            <div>
              <label style={L}>Solicitante</label>
              <select disabled={contenidoBloqueado} className="input-dark" value={form.solicitante} onChange={e=>set('solicitante',e.target.value)}>
                <option value="">— Seleccionar solicitante —</option>
                {form.solicitante && !solicitantes.some(s=>s.nombre===form.solicitante) && (
                  <option value={form.solicitante}>{form.solicitante} (registrado)</option>
                )}
                {solicitantes.map(s=>(
                  <option key={s.key} value={s.nombre}>{s.nombre}{s.cargo ? ` — ${s.cargo}` : ''}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Descripción */}
          <div>
            <label style={L}>Descripción / Código del artículo *</label>
            <textarea id="requerimiento-descripcion" name="requerimiento-descripcion" disabled={contenidoBloqueado} required rows={2} className="input-dark" value={form.descripcion}
              aria-invalid={formErrors.some(error => error.field === 'requerimiento-descripcion')}
              onChange={e=>{ set('descripcion',e.target.value); setFormErrors(errors => errors.filter(error => error.field !== 'requerimiento-descripcion')) }}
              placeholder="Descripción del repuesto, pieza, máquina, herramienta, insumo, etc."
              style={{ resize:'vertical' }}/>
          </div>

          {/* Cantidad + Unidad + Tipo */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10 }}>
            <div>
              <label style={L}>Cantidad</label>
              <input disabled={contenidoBloqueado} type="number" min="0" step="any" className="input-dark" value={form.cantidad}
                onChange={e=>set('cantidad',e.target.value)} placeholder="Ej: 5"/>
            </div>
            <div>
              <label style={L}>Unidad</label>
              <input disabled={contenidoBloqueado} className="input-dark" value={form.unidad_medida} onChange={e=>set('unidad_medida',e.target.value)} placeholder="Ej: kg, unidades, litros"/>
            </div>
            <div>
              <label style={L}>Tipo de compra</label>
              <select disabled={contenidoBloqueado} className="input-dark" value={form.tipo_compra} onChange={e=>set('tipo_compra',e.target.value)}>
                <option value="reposicion">Reposición</option>
                <option value="prueba">Prueba</option>
                <option value="unica">Única</option>
              </select>
            </div>
          </div>

          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
            <div>
              <label style={L}>Destino al entregar</label>
              <select disabled={contenidoBloqueado} className="input-dark" value={form.destino_inventario} onChange={e=>set('destino_inventario',e.target.value)}>
                {DESTINOS_INVENTARIO.map(d=><option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </div>
            <div>
              <label style={L}>{form.destino_inventario === 'activo' ? 'Categoría del equipo' : 'Categoría de inventario'}</label>
              <input disabled={contenidoBloqueado || form.destino_inventario === 'no_inventariable'} className="input-dark" value={form.categoria_inventario} onChange={e=>set('categoria_inventario',e.target.value)} placeholder={form.destino_inventario === 'activo' ? 'Ej: Termotanque' : 'Ej: Herramientas'}/>
            </div>
          </div>

          {/* Período consumo + Sector/máquina */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
            <div>
              <label style={L}>Período consumo (meses)</label>
              <input disabled={contenidoBloqueado} className="input-dark" value={form.periodo_consumo}
                onChange={e=>set('periodo_consumo',e.target.value)} placeholder="Ej: 3 meses"/>
            </div>
            <div>
              <label style={L}>Sector / Máquina</label>
              <input disabled={contenidoBloqueado} className="input-dark" value={form.sector_maquina}
                onChange={e=>set('sector_maquina',e.target.value)} placeholder="Ej: Cocina central, Cámara de frío 2"/>
            </div>
          </div>

          {/* Justificación */}
          <div>
            <label style={L}>Justificación (¿por qué lo necesito? ¿qué pasa si no lo tengo?)</label>
            <textarea disabled={contenidoBloqueado} rows={2} className="input-dark" value={form.justificacion}
              onChange={e=>set('justificacion',e.target.value)}
              placeholder="Explique la necesidad y el impacto de no tenerlo..."
              style={{ resize:'vertical' }}/>
          </div>

          {/* Función */}
          <div>
            <label style={L}>Función (¿para qué sirve?)</label>
            <input disabled={contenidoBloqueado} className="input-dark" value={form.funcion} onChange={e=>set('funcion',e.target.value)}
              placeholder="Describe para qué se va a utilizar..."/>
          </div>

          {/* Proveedor + Urgencia + Fecha */}
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10 }}>
            <div>
              <label style={L}>Proveedor sugerido</label>
              <input disabled={contenidoBloqueado} className="input-dark" value={form.proveedor_sugerido}
                onChange={e=>set('proveedor_sugerido',e.target.value)} placeholder="Ej: Distribuidora Sur SRL"/>
            </div>
            <div>
              <label style={L}>Urgencia</label>
              <select disabled={contenidoBloqueado} className="input-dark" value={form.urgencia} onChange={e=>set('urgencia',e.target.value)}>
                <option value="alta">Alta</option>
                <option value="media">Media</option>
                <option value="baja">Baja</option>
              </select>
            </div>
            <div>
              <label style={L}>Fecha necesidad</label>
              <input disabled={contenidoBloqueado} type="date" className="input-dark" value={form.fecha_necesidad}
                onChange={e=>set('fecha_necesidad',e.target.value)}/>
            </div>
          </div>

          {/* Imagen/Link evidencia */}
          <div>
            <label style={L}>
              <Image size={10} style={{ display:'inline', marginRight:4 }}/>
              Link imagen / presupuesto (Drive, foto, PDF)
            </label>
            <input disabled={contenidoBloqueado} className="input-dark" value={form.imagen_url}
              onChange={e=>set('imagen_url',e.target.value)}
              placeholder="Ej: https://drive.google.com/file/d/..."/>
          </div>

          {/* Estado + enviado a (solo editando) */}
          {editing && (
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(160px,1fr))', gap:10 }}>
              <div>
                <label style={L}>Estado</label>
                <select className="input-dark" value={form.estado} onChange={e=>set('estado',e.target.value)}>
                  {estadosDisponibles(activeReq).map(s=><option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label style={L}>Enviado a (email compras)</label>
                <input className="input-dark" value={form.enviado_a}
                  onChange={e=>set('enviado_a',e.target.value)} placeholder="Ej: compras@flykitchen.com"/>
              </div>
              <div>
                <label style={L}>Fecha compromiso</label>
                <input type="date" className="input-dark" value={form.fecha_compromiso}
                  onChange={e=>set('fecha_compromiso',e.target.value)}/>
              </div>
            </div>
          )}

          {editing && ['Observado','Rechazado'].includes(form.estado) && (
            <div>
              <label style={L}>Motivo / consulta al solicitante *</label>
              <textarea id="requerimiento-observacion" name="requerimiento-observacion" rows={2} className="input-dark" value={form.observacion_aprobacion}
                aria-invalid={formErrors.some(error => error.field === 'requerimiento-observacion')}
                onChange={e=>{ set('observacion_aprobacion',e.target.value); setFormErrors(errors => errors.filter(error => error.field !== 'requerimiento-observacion')) }}
                placeholder="Indicá qué información debe corregirse o el motivo del rechazo..."
                style={{ resize:'vertical' }}/>
            </div>
          )}

          {/* Comentarios */}
          <div>
            <label style={L}>Comentarios adicionales</label>
            <textarea disabled={contenidoBloqueado} rows={2} className="input-dark" value={form.comentarios}
              onChange={e=>set('comentarios',e.target.value)}
              placeholder="Cualquier observación adicional..." style={{ resize:'vertical' }}/>
          </div>

          {!editing && (
            <div>
              <label className="font-metric text-xs tracking-wider uppercase mb-1.5 block" style={{ color:'var(--text-dim)' }}>Evidencias (Fotos/Archivos)</label>
              <input type="file" multiple className="input-dark" style={{ padding:'0.4rem' }} onChange={e => setArchivos(Array.from(e.target.files || []))} />
            </div>
          )}

          {/* Adjuntos — disponibles apenas se crea el requerimiento */}
          {editing && activeReq?.id && (
            <div style={{ paddingTop:6, borderTop:'1px solid rgba(255,255,255,0.05)' }}>
              {justCreated && (
                <p style={{ color:'var(--phosphor)', fontSize:'0.68rem', marginBottom:8 }}>
                  Requerimiento creado. Ya podés agregar fotos, archivos o links.
                </p>
              )}
              <AdjuntosPanel entityType="requerimiento" entityId={activeReq.id} />
            </div>
          )}

          {editing && activeReq?.id && (
            <OrdenCompraPanel
              requerimiento={activeReq}
              perfil={perfil}
              canManage={canManage}
              isAdmin={isAdmin}
              onChanged={async updated=>{
                setSavedReq(updated)
                setForm(current=>({ ...current, estado:updated.estado }))
                await onSaved()
              }}
            />
          )}

          {editing && Array.isArray(activeReq.historial_estados) && activeReq.historial_estados.length > 0 && (
            <div style={{ paddingTop:6, borderTop:'1px solid rgba(255,255,255,0.05)' }}>
              <label style={L}>Historial del proceso</label>
              <div style={{ display:'flex', flexDirection:'column', gap:5 }}>
                {[...activeReq.historial_estados].reverse().map((evento, i)=>(
                  <div key={`${evento.fecha}-${i}`} style={{ padding:'6px 8px', background:'rgba(255,255,255,0.025)', borderLeft:`2px solid ${EST_COLOR[evento.a] || '#64748B'}`, fontSize:'0.66rem' }}>
                    <span style={{ color:'var(--text)' }}>{evento.de || 'Inicio'} → {evento.a}</span>
                    <span style={{ color:'var(--text-dim)' }}> · {evento.actor || 'Usuario'} · {new Date(evento.fecha).toLocaleString('es-AR')}</span>
                    {evento.comentario && <p style={{ color:'#FB923C', marginTop:3 }}>{evento.comentario}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8, flexWrap:'wrap', paddingTop:6, borderTop:'1px solid rgba(255,255,255,0.05)' }}>
            <span style={{ ...L, marginBottom:0 }}>Compartir requerimiento</span>
            <div style={{ display:'flex', gap:6 }}>
              <button type="button" onClick={()=>shareRequerimiento({...activeReq, ...form}, sedes, 'whatsapp', perfil, emailCompras)}
                style={{ background:'rgba(37,211,102,0.12)', border:'1px solid rgba(37,211,102,0.3)', color:'#25D366', borderRadius:3, padding:'0.35rem 0.6rem', cursor:'pointer', display:'flex', alignItems:'center', gap:5, fontSize:'0.68rem' }}>
                <MessageCircle size={12}/> WhatsApp
              </button>
              <button type="button" onClick={()=>shareRequerimiento({...activeReq, ...form}, sedes, 'email', perfil, emailCompras)}
                style={{ background:'rgba(99,179,237,0.1)', border:'1px solid rgba(99,179,237,0.25)', color:'#63B3ED', borderRadius:3, padding:'0.35rem 0.6rem', cursor:'pointer', display:'flex', alignItems:'center', gap:5, fontSize:'0.68rem' }}>
                <Mail size={12}/> Email
              </button>
            </div>
          </div>

          <div style={{ display:'flex', justifyContent:'flex-end', gap:8, paddingTop:6, borderTop:'1px solid rgba(255,255,255,0.05)' }}>
            <button type="button" onClick={onClose} className="btn-ghost">{editing ? 'Cerrar' : 'Cancelar'}</button>
            <button type="submit" disabled={saving} className="btn-primary flex items-center justify-center gap-1.5 flex-1" style={{ padding:'0.6rem' }}>
              <Save size={14}/> {saving ? 'Guardando...' : (editing ? 'Guardar Cambios' : 'Crear y solicitar')}
            </button>
          </div>
        </form>
      </div>

      {showOrigen && origenData && (
        <RegistroModal registro={origenData} onClose={() => setShowOrigen(false)} />
      )}
    </div>
  )
}

// ─── Tarjeta en kanban ─────────────────────────────────────
function ReqCard({ req, onEdit, onUpdateEstado, readOnly = false }) {
  const urg = URG_COLOR[req.urgencia] || '#aaa'
  const diasEtapa = diasHabilesEntre(inicioEtapa(req))
  const diasCompra = req.enviado_at ? diasHabilesEntre(req.enviado_at, req.cumplido_at ? new Date(req.cumplido_at) : new Date()) : null
  const sla = req.sla_dias || SLA_DIAS[req.urgencia] || SLA_DIAS.media
  const vencido = diasCompra !== null && !ESTADOS_CERRADOS.has(req.estado) && diasCompra > sla
  const observado = req.estado === 'Observado'
  return (
    <div className="rounded p-3 fade-in" style={{ background:observado?'rgba(251,146,60,0.055)':'var(--surface)', border:`1px solid ${observado?'rgba(251,146,60,0.5)':'rgba(255,255,255,0.05)'}`, borderLeft:observado?'3px solid #FB923C':undefined, cursor:'pointer' }}
      onClick={()=>{ if (!readOnly) onEdit(req) }}>
      {observado && (
        <div style={{ color:'#FB923C', fontSize:'0.6rem', fontWeight:800, letterSpacing:'0.06em', marginBottom:6 }}>
          OBSERVADO · REQUIERE CORRECCIÓN
        </div>
      )}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:6, marginBottom:6 }}>
        <p style={{ color:'var(--text)', fontSize:'0.72rem', fontWeight:600, lineHeight:1.35 }}>
          {req.descripcion?.substring(0,70)}{req.descripcion?.length>70?'…':''}
        </p>
        <span style={{ fontSize:'0.6rem', padding:'1px 5px', borderRadius:3, fontWeight:700, background:`${urg}22`, color:urg, border:`1px solid ${urg}44`, flexShrink:0 }}>
          {req.urgencia}
        </span>
      </div>
      <div style={{
        display:'flex', alignItems:'center', gap:6, flexWrap:'wrap', marginBottom:7,
        padding:'5px 7px', borderRadius:3,
        background:vencido?'rgba(255,42,42,0.1)':'rgba(96,165,250,0.07)',
        border:`1px solid ${vencido?'rgba(255,42,42,0.35)':'rgba(96,165,250,0.18)'}`,
        color:vencido?'#FF4D4D':'#93C5FD', fontSize:'0.62rem', fontFamily:'monospace', fontWeight:700,
      }}>
        <Clock3 size={12}/>
        <span>{diasEtapa ?? 0} d en etapa</span>
        {diasCompra !== null && (
          <span style={{ marginLeft:'auto', color:vencido?'#FF4D4D':(diasCompra >= sla * 0.8 ? '#F59E0B':'#39FF14') }}>
            COMPRA {diasCompra}/{sla} d SLA
          </span>
        )}
      </div>
      <div style={{ display:'flex', flexDirection:'column', gap:3, marginBottom:8 }}>
        {req.sedes?.nombre && <p style={{ color:'var(--text-dim)', fontSize:'0.63rem' }}>{req.sedes.nombre}</p>}
        {req.cantidad && <p style={{ color:'var(--text-dim)', fontSize:'0.63rem' }}>{req.cantidad} {req.unidad_medida}</p>}
        {req.fecha_necesidad && <p style={{ color:'var(--text-dim)', fontSize:'0.63rem' }}>Necesidad: {fmtFecha(req.fecha_necesidad)}</p>}
        {req.imagen_url && (
          <a href={req.imagen_url} target="_blank" rel="noopener noreferrer"
            onClick={e=>e.stopPropagation()}
            style={{ color:'rgba(57,255,20,0.6)', fontSize:'0.6rem', display:'flex', alignItems:'center', gap:3 }}>
            <ExternalLink size={9}/> Ver imagen/presupuesto
          </a>
        )}
      </div>
      {!readOnly && <div style={{ display:'flex', gap:5 }} onClick={e=>e.stopPropagation()}>
        <select value={req.estado}
          onChange={e=>onUpdateEstado(req.id, e.target.value)}
          style={{ flex:1, background:'var(--surface)', border:'1px solid rgba(255,255,255,0.15)', color:'var(--text)', borderRadius:4, padding:'3px 6px', fontSize:'0.65rem', fontFamily:'inherit' }}>
          {estadosDisponibles(req).map(s=><option key={s} value={s} style={{ background:'var(--surface)', color:'var(--text)' }}>{s}</option>)}
        </select>
      </div>}
    </div>
  )
}

// ─── Vista principal ───────────────────────────────────────
export default function Requerimientos({ focusId }) {
  const { allowedSedeIds, perfil, user, can, isAdmin } = useAuth()
  const canManage = can('compras', 'manage')
  const canRequest = can('compras', 'request') || canManage
  const canReceive = can('compras', 'receive')
  const [reqs, setReqs]       = useState([])
  const [sedes, setSedes]     = useState([])
  const [contactos, setContactos] = useState([])
  const [perfiles, setPerfiles] = useState([])
  const [sedeContactos, setSedeContactos] = useState([])
  const [processingEntrega, setProcessingEntrega] = useState(null)
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editReq, setEditReq]  = useState(null)
  const [filtroEstado, setFiltroEstado] = usePersistedState('reqs.filtroEstado', '')
  const [filtroUrgencia, setFiltroUrgencia] = usePersistedState('reqs.filtroUrgencia', '')
  const [filtroSede, setFiltroSede] = usePersistedState('reqs.filtroSede', '')
  const [emailCompras, setEmailCompras] = useState('compras.gerencia@serviciosdrill.com.ar;compras@flykitchen.com.ar')
  const [showClosed, setShowClosed] = usePersistedState('reqs.showClosed', false)
  const [showRetirements, setShowRetirements] = usePersistedState('reqs.showRetirements', false)
  const [showKpis, setShowKpis] = useState(false)
  const [showProcess, setShowProcess] = useState(false)
  const [showEquipoCompras, setShowEquipoCompras] = useState(false)
  const [observationReq, setObservationReq] = useState(null)
  const [showProveedores, setShowProveedores] = useState(false)
  const [showScanner, setShowScanner] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [r, s, c, p, sc] = await Promise.all([
        getRequerimientos({ estado: filtroEstado||undefined, urgencia: filtroUrgencia||undefined, sedeIds: allowedSedeIds||undefined, sedeId: filtroSede||undefined }),
        getSedes(allowedSedeIds), getContactos(), getPerfiles(), getAllSedeContactos(allowedSedeIds)
      ])
      setReqs(r); setSedes(s); setContactos(c); setPerfiles(p); setSedeContactos(sc)
    } catch(e) { console.error(e) }
    finally { setLoading(false) }
  }, [filtroEstado, filtroUrgencia, filtroSede, allowedSedeIds])

  useEffect(()=>{ load() }, [load])
  useEffect(() => {
    if (!focusId || loading) return
    const target = reqs.find(req => String(req.id) === String(focusId))
    if (target) {
      setEditReq(target)
      setShowForm(true)
    }
  }, [focusId, loading, reqs])

  // Si el usuario tiene una sola sede asignada (ej: encargado), queda preseleccionada
  useEffect(() => { if (allowedSedeIds?.length === 1) setFiltroSede(String(allowedSedeIds[0])) }, [allowedSedeIds, setFiltroSede])

  const handleUpdateEstado = async (id, estado) => {
    if (!canManage) return
    const req = reqs.find(r=>r.id===id)
    if (!req || req.estado === estado) return
    if (estado === 'Observado') {
      setObservationReq(req)
      return
    }
    let comentario = ''
    if (estado === 'Rechazado') {
      comentario = (await pedirTexto({
        titulo: 'Rechazar requerimiento',
        mensaje: 'Indicá el motivo del rechazo. Será visible en la trazabilidad del requerimiento.',
        consecuencia:'El requerimiento saldrá de las columnas activas y no continuará hacia Compras.',
        recuperacion:'Puede volver a Pendiente desde la misma ficha si corresponde corregirlo; el rechazo seguirá registrado.',
        confirmText: estado,
      })) || ''
      if (!comentario) return
    }
    try {
      const payload = buildTransitionPayload(req, estado, perfil, comentario)
      const updated = await updateRequerimiento(id, payload)
      setReqs(prev=>prev.map(r=>r.id===id?{...r,...updated}:r))
    } catch (e) {
      toast.error('No se pudo actualizar el estado: ' + mensajeError(e))
      await load()
    }
  }

  const confirmObservation = async (comentario, mentionedUserIds) => {
    const req = observationReq
    if (!req) return
    setObservationReq(null)
    try {
      const payload = buildTransitionPayload(req, 'Observado', perfil, comentario)
      const updated = await updateRequerimiento(req.id, payload)
      setReqs(prev=>prev.map(item=>item.id===req.id?{...item,...updated}:item))
      try {
        await crearComentario({ entidadTipo:'requerimiento', entidadId:req.id, autorId:user.id, autorNombre:perfil?.nombre || perfil?.email, texto:comentario, mencionadoUserIds:mentionedUserIds })
      } catch (notificationError) {
        console.warn('[requerimientos] La observación se guardó pero falló la mención:', notificationError)
        toast.warn('La observación se guardó, pero no se pudo enviar la mención.')
      }
      toast.success(mentionedUserIds.length
        ? 'Requerimiento observado. Se notificó al usuario mencionado dentro de Fly Gestión.'
        : 'Requerimiento observado. La observación quedó registrada en Fly Gestión.')
    } catch (error) {
      toast.error('No se pudo observar el requerimiento: ' + mensajeError(error))
      await load()
    }
  }

  const handlePurchaseScan = async token => {
    setShowScanner(false)
    try {
      const updated = await escanearSeguimientoCompra(token)
      setReqs(current=>current.map(item=>item.id===updated.id?{...item,...updated}:item))
      setEditReq(current=>current?.id===updated.id ? {...current,...updated} : current)
      toast.ok(updated.estado==='Recibido' ? 'Pedido recibido y guardado en depósito.' : 'Entrega confirmada · pedido cumplido.')
    } catch (error) { toast.error('No se pudo registrar la lectura: ' + mensajeError(error)) }
  }

  const handleAvisarRetiro = async (grupo) => {
    const candidatos = sedeContactos.filter(c=>String(c.sede_id)===String(grupo.sedeId) && c.contactos?.telefono)
    const responsable = candidatos.find(c=>/responsable|encargad|supervisor/i.test(`${c.rol} ${c.contactos?.cargo}`)) || candidatos[0]
    if (!responsable) {
      toast.warn('La sede no tiene un responsable con teléfono cargado.')
      return
    }
    setProcessingEntrega(`aviso-${grupo.sedeId}`)
    try {
      const entregaId = await crearEntregaCompras({ sedeId:grupo.sedeId, requerimientoIds:grupo.requerimientos.map(r=>r.id), contactoId:responsable.contacto_id || responsable.contactos?.id })
      const mensaje = buildRetiroMessage({ sedeNombre:grupo.sedeNombre, responsableNombre:responsable.contactos.nombre, requerimientos:grupo.requerimientos })
      window.open(whatsappRetiroHref(responsable.contactos.telefono, mensaje), '_blank', 'noopener,noreferrer')
      if (await confirmar({ titulo:'Aviso de retiro', mensaje:'¿Confirmás que abriste/enviaste el aviso al responsable? Esto dejará trazabilidad del aviso.', confirmText:'Registrar aviso' })) {
        await registrarAvisoEntregaCompras(entregaId)
      }
      await load()
    } catch (e) { toast.error('No se pudo preparar el retiro: ' + mensajeError(e)) }
    finally { setProcessingEntrega(null) }
  }

  const handleConfirmarRetiro = async (entregaId, items) => {
    if (!await confirmar({ titulo:'Aceptar custodia', mensaje:'Confirmás que retiraste todos los elementos del lote. Se incorporarán automáticamente al inventario de la sede y los pedidos pasarán a Cumplido.', confirmText:'Confirmar retiro' })) return
    setProcessingEntrega(`confirmar-${entregaId}`)
    try {
      await confirmarEntregaCompras({ entregaId, items:items.map(r=>({ requerimiento_id:r.id, cantidad:Number(r.cantidad || 1) })) })
      toast.ok('Retiro confirmado e inventario actualizado.')
      await load()
    } catch (e) { toast.error('No se pudo confirmar el retiro: ' + mensajeError(e)) }
    finally { setProcessingEntrega(null) }
  }

  const byEstado = ESTADOS.reduce((acc, e) => {
    acc[e] = reqs.filter(r=>r.estado===e)
    return acc
  }, {})
  const kanbanEstados = showClosed ? [...KANBAN_ACTIVOS, 'Cumplido','Rechazado','Cancelado'] : KANBAN_ACTIVOS
  const itemsKanban = (estado) => estado === 'Pendiente'
    ? reqs.filter(r=>r.estado === 'Pendiente' || r.estado === 'Observado')
    : (byEstado[estado] || [])

  const alta       = reqs.filter(r=>r.urgencia==='alta'&&!ESTADOS_CERRADOS.has(r.estado)).length
  const cumplidosMedibles = reqs.filter(r=>r.enviado_at && r.cumplido_at)
  const tiemposCumplimiento = cumplidosMedibles.map(r=>diasHabilesEntre(r.enviado_at, new Date(r.cumplido_at)))
  const tiempoPromedio = promedio(tiemposCumplimiento)
  const tiempoMediano = mediana(tiemposCumplimiento)
  const dentroSla = cumplidosMedibles.filter(r=>diasHabilesEntre(r.enviado_at, new Date(r.cumplido_at)) <= (r.sla_dias || SLA_DIAS[r.urgencia] || SLA_DIAS.media)).length
  const slaCumplido = cumplidosMedibles.length ? Math.round(dentroSla / cumplidosMedibles.length * 100) : null
  const vencidos = reqs.filter(r=>r.enviado_at && !ESTADOS_CERRADOS.has(r.estado) && diasHabilesEntre(r.enviado_at) > (r.sla_dias || SLA_DIAS[r.urgencia] || SLA_DIAS.media)).length
  const tiemposAprobacion = reqs.filter(r=>r.created_at && r.aprobado_at).map(r=>diasHabilesEntre(r.created_at, new Date(r.aprobado_at)))
  const observados = reqs.filter(r=>r.observado_at || (r.historial_estados || []).some(e=>e.a==='Observado')).length
  const tasaObservados = reqs.length ? Math.round(observados / reqs.length * 100) : 0
  const abiertos = reqs.filter(r=>!ESTADOS_CERRADOS.has(r.estado))
  const mayorAntiguedad = abiertos.length ? Math.max(...abiertos.map(r=>diasHabilesEntre(r.created_at) || 0)) : 0
  const ahora = new Date()
  const cumplidosMes = reqs.filter(r=>r.cumplido_at && new Date(r.cumplido_at).getMonth()===ahora.getMonth() && new Date(r.cumplido_at).getFullYear()===ahora.getFullYear()).length

  const SEL = { background:'var(--surface)', border:'1px solid rgba(255,255,255,0.15)', color:'var(--text)', borderRadius:5, padding:'5px 10px', fontSize:'0.65rem', fontFamily:'inherit' }
  const solicitantes = Array.from(
    new Map(
      [...perfiles.map(p=>({...p, key:`perfil-${p.id}`})), ...contactos.map(c=>({...c, key:`contacto-${c.id}`}))]
        .filter(persona=>persona.nombre)
        .map(persona=>[persona.nombre.trim().toLocaleLowerCase(), persona])
    ).values()
  ).sort((a,b)=>a.nombre.localeCompare(b.nombre, 'es'))
  const recibidosSinLote = agruparRecibidosPorSede(reqs)
  const lotesActivos = Array.from(new Map(
    reqs.filter(r=>r.entrega_id && r.estado==='Recibido').map(r=>[r.entrega_id, { entregaId:r.entrega_id, estado:r.entrega_estado, sedeNombre:r.sedes?.nombre || r.sede_nombre, items:reqs.filter(x=>x.entrega_id===r.entrega_id && x.estado==='Recibido') }])
  ).values())

  return (
    <div style={{ flex:1, overflowY:'auto', padding:'1.5rem 2rem', display:'flex', flexDirection:'column', gap:16 }}>
      {observationReq && <ObservationModal personas={perfiles.filter(item=>item.activo!==false)} onClose={()=>setObservationReq(null)} onConfirm={confirmObservation} />}
      {showEquipoCompras && <EquipoComprasModal onClose={()=>setShowEquipoCompras(false)}/>} 
      {showProveedores && <ComprasProveedoresModal userId={user.id} onClose={()=>setShowProveedores(false)} onChanged={load}/>}
      {showScanner && <AssetQrScannerModal onClose={()=>setShowScanner(false)} onScan={handlePurchaseScan} parseValue={parsePurchaseTrackingValue} title="Escanear pedido" subtitle="Recepción y entrega de Compras" prompt="Apuntá al QR de la orden de compra." invalidMessage="El código no corresponde a un pedido de Fly Gestión." placeholder="Pegá el enlace de seguimiento" help="Primera lectura: recepción en depósito. Segunda lectura: entrega confirmada por el solicitante."/>}
      {/* Header */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', flexWrap:'wrap', gap:10 }}>
        <div>
          <h1 style={{ color:'var(--text)', fontWeight:800, fontSize:'1.4rem' }}>Requerimientos de Compra</h1>
          <p style={{ fontSize:'0.62rem', color:'rgba(57,255,20,0.5)', fontFamily:'monospace', letterSpacing:'0.1em' }}>
            GESTIÓN · SEGUIMIENTO · ISO 9001 CL. 7.4
          </p>
        </div>
        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
          <ContactosQuickBtn modulo="compras" />
          {canManage && <button onClick={()=>setShowProveedores(true)} className="btn-ghost" style={{padding:'0.4rem 0.65rem',display:'flex',alignItems:'center',gap:5,fontSize:'0.65rem'}}><Store size={12}/> Proveedores</button>}
          {(canReceive || canManage || isAdmin) && <button onClick={()=>setShowScanner(true)} className="btn-ghost" style={{padding:'0.4rem 0.65rem',display:'flex',alignItems:'center',gap:5,fontSize:'0.65rem',color:'#2DD4BF'}}><ScanLine size={12}/> Escanear pedido</button>}
          <button onClick={()=>setShowEquipoCompras(true)} className="btn-ghost"
            title="Ver responsables y alcance del equipo de compras"
            style={{ padding:'0.4rem 0.65rem', display:'flex', alignItems:'center', gap:5, fontSize:'0.65rem' }}>
            <Users size={12}/> Equipo de compras
          </button>
          <button onClick={()=>setShowProcess(v=>!v)} className="btn-ghost"
            title="Ver flujo y condiciones del proceso"
            style={{ padding:'0.4rem 0.65rem', display:'flex', alignItems:'center', gap:5, fontSize:'0.65rem' }}>
            <BookOpen size={12}/>
            {showProcess ? 'Ocultar proceso' : 'Ver proceso'}
            {showProcess ? <ChevronUp size={11}/> : <ChevronDown size={11}/>}
          </button>
          <button onClick={()=>setShowKpis(v=>!v)} className="btn-ghost"
            title={showKpis?'Ocultar indicadores':'Mostrar indicadores'}
            style={{ padding:'0.4rem 0.65rem', display:'flex', alignItems:'center', gap:5, fontSize:'0.65rem' }}>
            {showKpis ? <EyeOff size={12}/> : <Eye size={12}/>}
            {showKpis ? 'Ocultar KPIs' : 'Mostrar KPIs'}
          </button>
          <button onClick={load} aria-label="Actualizar requerimientos" className="btn-ghost" style={{ padding:'0.4rem 0.5rem' }}><RefreshCw size={12}/></button>
          {canRequest && <button onClick={()=>{ setEditReq(null); setShowForm(true) }} className="btn-primary"
            style={{ display:'flex', alignItems:'center', gap:5 }}>
            <Plus size={12}/> Nuevo requerimiento
          </button>}
        </div>
      </div>

      {showProcess && (
        <div className="glass rounded fade-in" style={{ borderRadius:3, padding:'12px 14px', border:'1px solid rgba(96,165,250,0.18)' }}>
          <div style={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:6, marginBottom:10 }}>
            {['Pendiente','Aprobado','En compra','Recibido','Cumplido'].map((estado, i, arr)=>(
              <div key={estado} style={{ display:'flex', alignItems:'center', gap:6 }}>
                <span style={{ padding:'5px 8px', borderRadius:3, border:`1px solid ${EST_COLOR[estado]}55`, color:EST_COLOR[estado], background:`${EST_COLOR[estado]}12`, fontSize:'0.62rem', fontWeight:700 }}>
                  {i + 1}. {estado}
                </span>
                {i < arr.length - 1 && <span style={{ color:'var(--text-dim)', fontSize:'0.7rem' }}>→</span>}
              </div>
            ))}
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))', gap:'6px 16px', color:'var(--text-dim)', fontSize:'0.65rem', lineHeight:1.5 }}>
            <p><strong style={{ color:'#FB923C' }}>Observado:</strong> vuelve al solicitante con un motivo obligatorio y puede corregirse.</p>
            <p><strong style={{ color:'#F87171' }}>Rechazado:</strong> cierre definitivo; Cancelado queda para retiros o duplicados.</p>
            <p><strong style={{ color:'#F59E0B' }}>Enviado:</strong> inicia el SLA y bloquea los datos originales del pedido.</p>
            <p><strong style={{ color:'#A78BFA' }}>En compra:</strong> Compras ya inició la gestión con proveedor.</p>
            <p><strong style={{ color:'#2DD4BF' }}>Recibido:</strong> el artículo llegó, pero todavía debe validarse o entregarse.</p>
            <p><strong style={{ color:'#39FF14' }}>Cumplido:</strong> entrega validada por la sede; detiene el reloj principal.</p>
          </div>
          <p style={{ marginTop:9, paddingTop:8, borderTop:'1px solid rgba(255,255,255,0.06)', color:'rgba(57,255,20,0.65)', fontSize:'0.62rem', fontFamily:'monospace' }}>
            SLA: ALTA 3 DÍAS · MEDIA 7 DÍAS · BAJA 15 DÍAS HÁBILES
          </p>
        </div>
      )}

      {/* Contadores por fase */}
      {!loading && (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(115px,1fr))', gap:7 }}>
          {RESUMEN_ESTADOS.map(estado=>(
            <div key={estado} className="glass rounded" style={{ padding:'8px 10px', borderRadius:3, borderLeft:`2px solid ${EST_COLOR[estado]}` }}>
              <p style={{ color:EST_COLOR[estado], fontSize:'1rem', fontWeight:800 }}>
                {estado === 'Pendiente' ? byEstado.Pendiente.length + byEstado.Observado.length : byEstado[estado].length}
              </p>
              <p style={{ color:'var(--text-dim)', fontSize:'0.6rem', textTransform:'uppercase', letterSpacing:'0.05em' }}>{operationalStateLabel(estado, { includeStage:true })}</p>
              {estado === 'Pendiente' && byEstado.Observado.length > 0 && (
                <p style={{ color:'#FB923C', fontSize:'0.6rem', marginTop:2 }}>{byEstado.Observado.length} observado{byEstado.Observado.length===1?'':'s'}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* KPIs */}
      {!loading && showKpis && (
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))', gap:10 }}>
          {[
            { label:'Promedio enviado → cumplido', val:tiempoPromedio===null?'—':`${tiempoPromedio.toFixed(1)} d`, color:'#39FF14' },
            { label:'Mediana de cumplimiento', val:tiempoMediano===null?'—':`${tiempoMediano.toFixed(1)} d`, color:'#2DD4BF' },
            { label:'Cumplimiento de SLA', val:slaCumplido===null?'—':`${slaCumplido}%`, color:slaCumplido!==null&&slaCumplido<80?'#FF2A2A':'#39FF14' },
            { label:'Fuera de SLA activos', val:vencidos, color:vencidos?'#FF2A2A':'#39FF14' },
            { label:'Tiempo medio aprobación', val:tiemposAprobacion.length?`${promedio(tiemposAprobacion).toFixed(1)} d`:'—', color:'#60A5FA' },
            { label:'Tasa de observados', val:`${tasaObservados}%`, color:'#FB923C' },
            { label:'Mayor antigüedad abierta', val:`${mayorAntiguedad} d`, color:mayorAntiguedad>15?'#FF2A2A':'#F59E0B' },
            { label:'Cumplidos este mes', val:cumplidosMes, color:'#39FF14' },
            { label:'Urgencia alta activos', val:alta, color:'#FF2A2A' },
          ].map(k=>(
            <div key={k.label} className="kpi-card">
              <p className="kpi-value" style={{ color:k.color }}>{k.val}</p>
              <p className="kpi-label">{k.label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filtros + email compras */}
      <div className="glass rounded p-3" style={{ borderRadius:3, display:'flex', flexWrap:'wrap', gap:10, alignItems:'flex-end' }}>
        <div>
          <label style={{ color:'var(--text-dim)', fontSize:'0.6rem', letterSpacing:'0.08em', display:'block', marginBottom:3 }}>ESTADO</label>
          <select style={SEL} value={filtroEstado} onChange={e=>setFiltroEstado(e.target.value)}>
            <option value="">Todos</option>
            {ESTADOS.map(s=><option key={s} value={s}>{operationalStateLabel(s, { includeStage:true })}</option>)}
          </select>
        </div>
        <div>
          <label style={{ color:'var(--text-dim)', fontSize:'0.6rem', letterSpacing:'0.08em', display:'block', marginBottom:3 }}>URGENCIA</label>
          <select style={SEL} value={filtroUrgencia} onChange={e=>setFiltroUrgencia(e.target.value)}>
            <option value="">Todas</option>
            {URGENCIAS.map(u=><option key={u} value={u}>{u.charAt(0).toUpperCase()+u.slice(1)}</option>)}
          </select>
        </div>
        <div>
          <label style={{ color:'var(--text-dim)', fontSize:'0.6rem', letterSpacing:'0.08em', display:'block', marginBottom:3 }}>SEDE</label>
          <select style={SEL} value={filtroSede} onChange={e=>setFiltroSede(e.target.value)}>
            <option value="">Todas</option>
            {sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
        </div>
        <div style={{ flex:1, minWidth:200 }}>
          <label style={{ color:'var(--text-dim)', fontSize:'0.6rem', letterSpacing:'0.08em', display:'block', marginBottom:3 }}>EMAIL DE COMPRAS (para envíos)</label>
          <input style={{ ...SEL, width:'100%' }} value={emailCompras}
            onChange={e=>setEmailCompras(e.target.value)} placeholder="compras@flyktichen.com"/>
        </div>
        <button onClick={()=>{ setFiltroEstado(''); setFiltroUrgencia(''); setFiltroSede('') }} className="btn-ghost" style={{ fontSize:'0.65rem' }}>
          Limpiar
        </button>
      </div>

      {/* Kanban */}
      {(recibidosSinLote.length > 0 || lotesActivos.length > 0) && (
        <section style={{ padding:showRetirements?'12px':'8px 12px', border:'1px solid rgba(45,212,191,.25)', background:'rgba(45,212,191,.045)', borderRadius:5 }}>
          <button type="button" onClick={()=>setShowRetirements(v=>!v)} aria-expanded={showRetirements} className="btn-ghost" style={{ width:'100%', display:'flex', alignItems:'center', justifyContent:'space-between', gap:10, padding:'.38rem .5rem', color:'#2DD4BF' }}>
            <span style={{ display:'flex', alignItems:'center', gap:7, fontSize:'.68rem', fontWeight:800 }}><PackageCheck size={14}/> RETIROS Y CUSTODIA <small style={{ color:'var(--text-dim)', fontWeight:600 }}>· {recibidosSinLote.length + lotesActivos.length} gestiones pendientes</small></span>
            <span style={{ display:'flex', alignItems:'center', gap:5, fontSize:'.62rem' }}>{showRetirements?'OCULTAR':'MOSTRAR'} {showRetirements?<ChevronUp size={14}/>:<ChevronDown size={14}/>}</span>
          </button>
          {showRetirements && <div style={{ display:'flex', flexWrap:'wrap', gap:8, paddingTop:9, marginTop:7, borderTop:'1px solid rgba(45,212,191,.18)' }}>
            {recibidosSinLote.map(g=><button key={g.sedeId} className="btn-ghost" disabled={!!processingEntrega} onClick={()=>handleAvisarRetiro(g)} style={{ color:'#2DD4BF' }}><MessageCircle size={12}/> Avisar retiro · {g.sedeNombre} ({g.requerimientos.length})</button>)}
            {lotesActivos.map(l=><button key={l.entregaId} className="btn-primary" disabled={!!processingEntrega || l.estado==='preparado'} onClick={()=>handleConfirmarRetiro(l.entregaId,l.items)} title={l.estado==='preparado'?'Compras todavía no registró el aviso':'Aceptar la custodia del lote'}><PackageCheck size={12}/> Confirmar retiro · {l.sedeNombre} ({l.items.length})</button>)}
          </div>}
        </section>
      )}
      <div style={{ display:'flex', justifyContent:'flex-end', gap:8, marginBottom:-8 }}>
        <button
          title={filtroSede ? 'Reporte de eficiencia PDF de la sede filtrada' : 'Reporte de eficiencia PDF general'}
          onClick={async () => {
            try {
              toast('Generando reporte de Compras...')
              await generarReporteEficienciaCompras({
                sedeId: filtroSede || null,
                sedeNombre: filtroSede ? sedes.find(s => String(s.id) === String(filtroSede))?.nombre : null,
              })
              toast.ok('Reporte PDF descargado.')
            } catch (e) { toast.error('No se pudo generar el reporte: ' + mensajeError(e)) }
          }}
          className="btn-ghost"
          style={{ padding:'0.35rem 0.6rem', display:'flex', alignItems:'center', gap:5, fontSize:'0.63rem', color:'var(--phosphor)' }}>
          <FileText size={11}/> Eficiencia PDF
        </button>
        <button onClick={()=>setShowClosed(v=>!v)} className="btn-ghost"
          style={{ padding:'0.35rem 0.6rem', display:'flex', alignItems:'center', gap:5, fontSize:'0.63rem' }}>
          {showClosed ? <EyeOff size={11}/> : <Eye size={11}/>}
          {showClosed ? 'Ocultar cierres' : `Mostrar cierres (${ESTADOS_CERRADOS.size})`}
        </button>
      </div>
      {loading ? (
        <SkeletonTable filas={7} columnas={5} />
      ) : (
        <div style={{ display:'grid', gridTemplateColumns:`repeat(${kanbanEstados.length}, minmax(235px,1fr))`, gap:12, flex:1, overflowX:'auto', paddingBottom:8 }}>
          {kanbanEstados.map(estado=>{
            const { color, bg } = colHeader[estado]
            const items = itemsKanban(estado)
            return (
              <div key={estado} style={{ display:'flex', flexDirection:'column', gap:8, minWidth:160 }}>
                <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'6px 10px', borderRadius:5, background:bg, border:`1px solid ${bg.replace('0.0','0.2')}` }}>
                  <span style={{ color, fontSize:'0.62rem', fontFamily:'monospace', fontWeight:700, letterSpacing:'0.08em' }}>{operationalStateLabel(estado, { includeStage:true }).toUpperCase()}</span>
                  <span style={{ color, fontSize:'0.62rem', fontWeight:700 }}>{items.length}</span>
                </div>
                {items.map(r=>(
                  <ReqCard key={r.id} req={r}
                    onEdit={r=>{ setEditReq(r); setShowForm(true) }}
                    onUpdateEstado={handleUpdateEstado}
                    readOnly={!canManage && !(canRequest && ['Pendiente','Observado'].includes(r.estado))}/>
                ))}
                {items.length===0 && (
                  <div style={{ textAlign:'center', padding:'1.5rem 0', color:'rgba(107,114,128,0.3)', fontSize:'0.62rem', border:'1px dashed rgba(107,114,128,0.15)', borderRadius:5 }}>
                    Sin requerimientos
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {showForm && (
        <RequerimientoForm
          req={editReq}
          sedes={sedes}
          solicitantes={solicitantes}
          perfil={perfil}
          emailCompras={emailCompras}
          canManage={canManage}
          isAdmin={isAdmin}
          onClose={()=>{ setShowForm(false); setEditReq(null) }}
          onSaved={load}/>
      )}
    </div>
  )
}
