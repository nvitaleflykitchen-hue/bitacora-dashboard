import FleetVehicleDetail from '../../components/FleetVehicleDetail'
import VehicleReportOptions, {defaultReportOptions} from '../../components/VehicleReportOptions'
import { parseVehicleStateNotes, vehicleIdentity, fleetToday } from '../../lib/flotaModel'
import { saveFleetVehicle } from '../../lib/flotaVehicleSave'
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { fmtFecha } from '../../lib/dateUtils'
import { useAuth } from '../../lib/auth'
import { supabase } from '../../lib/supabase'
import { getActivos, getProveedores, getSedes } from '../../lib/queries'
import { ArrowUpDown, ChevronDown, ChevronUp, Maximize2, Minimize2, Plus, RefreshCw, FileDown, X } from 'lucide-react'
import usePersistedState from '../../hooks/usePersistedState'
import PageHeader from '../../components/PageHeader'
import DocumentacionChecklist from '../../components/DocumentacionChecklist'
import { getVehiculoDocumentacionTemplate } from '../../lib/documentacion'
import { isQualityOnlyProfile } from '../../lib/access'
import ActivoConcesionFields, { ActivoConcesionBadge } from '../../components/ActivoConcesionFields'
import { loadVehicleReport } from '../../lib/flotaReportData'
import { downloadVehicleReportPdf } from '../../lib/flotaReportPdf'
import VehicleQrButton from '../../components/VehicleQrButton'

import { ACTIVO_ESTADO_COLOR as ESTADO_COLOR, ACTIVO_ESTADO_LABEL as ESTADO_LABEL } from '../../lib/estados'
const INPUT_S = { width:'100%', padding:'0.4rem 0.75rem', borderRadius:2, background:'var(--surface)', border:'1px solid rgba(107,114,128,0.3)', color:'var(--text)', fontSize:'0.875rem', fontFamily:'Inter,sans-serif', boxSizing:'border-box', outline:'none' }
const LABEL_S = { color:'var(--text-dim)', fontSize:'0.62rem', textTransform:'uppercase', letterSpacing:'0.08em', display:'block', marginBottom:'0.35rem', fontFamily:"'Roboto Mono',monospace" }
const ROW_S   = { marginBottom:'1rem' }

const DOCS = [
  { key:'vencimiento_seguro',  label:'Seguro' },
  { key:'vencimiento_vtv',     label:'VTV' },
  { key:'vencimiento_senasa',  label:'SENASA' },
  { key:'vencimiento_rmtsa',   label:'RMTSA' },
]

const hoy = fleetToday
const estaVencido   = f => !!f && f < hoy()
const proximoVencer = f => { if (!f) return false; const d = (new Date(f)-new Date())/86400000; return d>=0 && d<=30 }
const docColor = f => estaVencido(f) ? '#FF2A2A' : proximoVencer(f) ? '#F59E0B' : f ? '#39FF14' : 'var(--text-dim)'
const conVencido = v => DOCS.some(d => estaVencido(v[d.key]))
const conProximo = v => DOCS.some(d => proximoVencer(v[d.key])) && !conVencido(v)
const alertPriority = v =>
  (conVencido(v) ? 100 : 0) +
  (v.estado === 'en_reparacion' ? 40 : v.estado === 'operativo_condicionado' ? 20 : v.estado === 'baja' ? -50 : 0) +
  (conProximo(v) ? 10 : 0)

function ReportModal({ vehicles, sedes, initialSiteId, initialVehicle, onClose }) {
  const [siteId, setSiteId] = useState(String(initialVehicle?.sede_id || initialSiteId || ''))
  const [selected, setSelected] = useState(initialVehicle ? [initialVehicle.id] : [])
  const [options,setOptions] = useState(defaultReportOptions)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const siteVehicles = vehicles.filter(v => String(v.sede_id) === siteId)
  const chooseSite = id => { setSiteId(id); setSelected([]); setError('') }
  const toggle = id => setSelected(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids,id])
  const generate = async () => {
    if(options.from && options.to && options.from > options.to){setError('La fecha Desde no puede ser posterior a Hasta.');return}
    setBusy(true); setError('')
    try {
      const chosen = siteVehicles.filter(v => selected.includes(v.id))
      const data = await loadVehicleReport(chosen)
      downloadVehicleReportPdf(data, sedes.find(s => String(s.id) === siteId)?.nombre || chosen[0]?.sede_nombre, options)
    } catch (e) { setError(`No se pudo generar el informe: ${e.message}`) }
    finally { setBusy(false) }
  }
  return <div className="modal-overlay" onClick={onClose}>
    <div onClick={e => e.stopPropagation()} style={{ background:'var(--surface)', color:'var(--text)', width:'min(650px,95vw)', maxHeight:'85vh', overflowY:'auto', padding:'1.5rem', border:'1px solid rgba(57,255,20,.25)' }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}><h2 style={{ margin:0, fontSize:'1.2rem' }}>Informes de vehículos</h2><button type="button" className="btn-ghost" onClick={onClose}>Cerrar</button></div>
      <p style={{ color:'var(--text-dim)', margin:'0.75rem 0' }}>Elegí una sede y uno o varios vehículos. Con uno obtenés su informe individual; con varios, un resumen de la sede y una ficha completa por vehículo.</p>
      <label style={LABEL_S} htmlFor="report-site">Sede del informe</label>
      <select id="report-site" value={siteId} onChange={e => chooseSite(e.target.value)} style={INPUT_S}>
        <option value="">Seleccionar sede</option>
        {sedes.filter(s => vehicles.some(v => String(v.sede_id) === String(s.id))).map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
      </select>
      <VehicleReportOptions value={options} onChange={setOptions}/>
      {siteId && <>
        <div style={{ display:'flex', gap:8, alignItems:'center', justifyContent:'space-between', margin:'1rem 0 .5rem' }}>
          <span>{selected.length} de {siteVehicles.length} vehículos seleccionados</span>
          <div style={{ display:'flex', gap:6 }}><button type="button" className="btn-ghost" onClick={() => setSelected(siteVehicles.map(v => v.id))}>Seleccionar todos</button><button type="button" className="btn-ghost" onClick={() => setSelected([])}>Quitar todos</button></div>
        </div>
        <div style={{ maxHeight:290, overflowY:'auto', border:'1px solid rgba(255,255,255,.12)' }}>
          {siteVehicles.map(v => <label key={v.id} style={{ display:'flex', gap:12, alignItems:'center', padding:'0.6rem', borderBottom:'1px solid rgba(255,255,255,.08)', cursor:'pointer' }}>
            <input type="checkbox" checked={selected.includes(v.id)} onChange={() => toggle(v.id)} style={{ accentColor:'#39FF14' }} />
            <span><strong>{v.nombre}</strong><small style={{ display:'block', color:'var(--text-dim)' }}>{v.estado?.replace('_',' ')} · {v.responsable || 'Sin responsable'}</small></span>
          </label>)}
        </div>
      </>}
      {error && <p role="alert" style={{ color:'#FF5050' }}>{error}</p>}
      <div style={{ display:'flex', justifyContent:'flex-end', marginTop:'1rem' }}><button type="button" className="btn-primary" disabled={!selected.length || busy} onClick={generate}>{busy ? 'Reuniendo información...' : `Descargar ${selected.length === 1 ? 'informe individual' : 'informe general'} PDF`}</button></div>
    </div>
  </div>
}

export function VehiculoModal({ vehiculo, sedes, onClose, onSaved, onCreateNovedad, onReport, initialEditing=false }) {
  const isNew = !vehiculo?.id
  const { rol, perfil } = useAuth()
  const canEdit = ['admin','encargado','editor','flota'].includes(rol) && !isQualityOnlyProfile(perfil)
  const [editing, setEditing] = useState(isNew || (initialEditing && canEdit))
  const [form, setForm] = useState(vehiculo ? vehicleIdentity(vehiculo) : { tipo:'VEHICULO', estado:'operativo', nombre:'' })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState(null)
  const [planes, setPlanes] = useState([])
  const [loadingPlanes, setLoadingPlanes] = useState(false)
  const [report,setReport]=useState(null)
  const [providers,setProviders]=useState([])
  const [changed,setChanged]=useState([])
  const current=report?.vehicle || (vehiculo ? vehicleIdentity(vehiculo) : {})
  const documentsRef = useRef(null)
  const set = (k,v) => {setChanged(keys=>[...new Set([...keys,k])]);setForm(f=>({...f,[k]:v}))}

  useEffect(() => {
    let active=true
    getProveedores().then(rows=>{if(active)setProviders(rows)}).catch(e=>{if(active)setErr(e.message)})
    if(!isNew) {
      setReport(null)
      setLoadingPlanes(true)
      loadVehicleReport([{id:vehiculo.id}]).then(([data])=>{if(active){setReport(data);setForm(data.vehicle);setPlanes(data.plans.filter(p=>p.activo!==false))}}).catch(e=>{if(active)setErr(`No se pudo cargar la ficha completa: ${e.message}`)}).finally(()=>{if(active)setLoadingPlanes(false)})
    }
    return()=>{active=false}
  }, [isNew, vehiculo?.id])

  const handleSave = async () => {
    if (!form.nombre) { setErr('El nombre / patente es obligatorio'); return }
    setSaving(true); setErr(null)
    try {
      await saveFleetVehicle(form, isNew ? null : current, changed, sedes)
      onSaved()
    } catch(e) { setErr(e.message) } finally { setSaving(false) }
  }

  const sedeName = current?.sede_nombre || sedes.find(s=>s.id===current?.sede_id)?.nombre

  return (
    <div className='modal-overlay'>
      <div role="dialog" aria-modal="true" aria-label={isNew ? 'Nuevo vehículo' : `Ficha de ${current.nombre}`} style={{ background:'var(--surface)', border:'1px solid rgba(57,255,20,0.08)', borderRadius:6, padding:'0 1.25rem 1rem', width:'100%', maxWidth:1600, maxHeight:'94vh', overflowY:'auto' }}>

        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:12, padding:'1rem 0', position:'sticky', top:0, zIndex:2, background:'var(--surface)', borderBottom:'1px solid rgba(57,255,20,0.15)', marginBottom:'1rem' }}>
          <div>
            <h2 style={{ color:'var(--text)', fontWeight:700, fontSize:'1.1rem', margin:0 }}>
              {isNew ? 'Nuevo Vehículo' : current.nombre}
            </h2>
            {!isNew && (
              <div style={{ display:'flex', gap:6, marginTop:5 }}>
                <span className='chip' style={{ background:`${ESTADO_COLOR[current.estado]||'#888'}18`, color:ESTADO_COLOR[current.estado]||'#888', border:`1px solid ${ESTADO_COLOR[current.estado]||'#888'}33`, borderRadius:2 }}>{ESTADO_LABEL[current.estado] || current.estado?.replaceAll('_',' ')}</span>
                {current.dominio && <span className='chip' style={{ borderRadius:2 }}>{current.dominio}</span>}
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2 justify-end">
            {!isNew && !editing && <VehicleQrButton vehicle={current}/>}
            {!isNew && !editing && <button type="button" className="btn-primary" onClick={() => documentsRef.current?.scrollIntoView({ behavior:'smooth', block:'start' })}>Documentación</button>}
            <button aria-label="Cerrar ficha" onClick={onClose} style={{ background:'none', border:'none', color:'var(--text-dim)', cursor:'pointer', fontSize:'1.2rem', marginLeft:8 }}>✕</button>
          </div>
        </div>

        {!isNew && !editing ? (
          <FleetVehicleDetail report={report} loading={loadingPlanes} error={err} canEdit={canEdit} canControl={!isQualityOnlyProfile(perfil) && (canEdit || ['operario','sede','grupo'].includes(rol))}
            onEdit={() => setEditing(true)} onRefresh={async()=>{setLoadingPlanes(true);setErr(null);try{const [data]=await loadVehicleReport([{id:vehiculo.id}]);setReport(data);setForm(data.vehicle);setPlanes(data.plans.filter(p=>p.activo!==false))}catch(e){setErr(e.message)}finally{setLoadingPlanes(false)}}}
            onCreateNovedad={onCreateNovedad ? ()=>onCreateNovedad({type:'vehiculo',id:current.id,label:current.nombre,sedeId:current.sede_id,sedeLabel:current.sede_nombre,returnModule:'flota'}) : null}
            documents={<div ref={documentsRef}><DocumentacionChecklist entityType="vehiculo" entityId={current.id} template={getVehiculoDocumentacionTemplate(sedeName)} canEdit={canEdit} wide title="Documentación auditoría / flota"/></div>}
          />
        ) : (
          <>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 1rem' }}>
              <div style={ROW_S}>
                <label style={LABEL_S}>Sede / Unidad</label>
                <select value={form.sede_id||''} onChange={e=>set('sede_id', e.target.value ? Number(e.target.value) : null)} style={INPUT_S}>
                  <option value="">Sin asignar</option>
                  {sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}
                </select>
              </div>
              <div style={ROW_S}><label style={LABEL_S}>Categoría</label><input value={form.categoria||''} onChange={e=>set('categoria',e.target.value)} style={INPUT_S} placeholder="CAMION, UTILITARIO..." /></div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:'0 1rem' }}>
              <div style={ROW_S}><label style={LABEL_S}>Nombre / Patente *</label><input value={form.nombre} onChange={e=>set('nombre',e.target.value.toUpperCase())} style={INPUT_S} placeholder="Ej: AA239RK" required /></div>
              <ActivoConcesionFields form={form} onChange={set}/>
              <div style={ROW_S}><label style={LABEL_S}>Dominio</label><input value={form.dominio||''} onChange={e=>set('dominio',e.target.value.toUpperCase())} style={INPUT_S} placeholder="Ej: AA239RK" /></div>
              <div style={ROW_S}><label style={LABEL_S}>Año</label><input type="number" value={form.anio||''} onChange={e=>set('anio',e.target.value ? Number(e.target.value) : null)} style={INPUT_S} placeholder="Ej: 2019" /></div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 1rem' }}>
              <div style={ROW_S}><label style={LABEL_S}>Marca</label><input value={form.marca||''} onChange={e=>set('marca',e.target.value)} style={INPUT_S} placeholder="Ej: Ford" /></div>
              <div style={ROW_S}><label style={LABEL_S}>Modelo</label><input value={form.modelo||''} onChange={e=>set('modelo',e.target.value)} style={INPUT_S} placeholder="Ej: Transit" /></div>
            </div>
            <div style={{ display:'grid', gridTemplateColumns:isNew ? '1fr' : '1fr 1fr', gap:'0 1rem' }}>
              <div style={ROW_S}><label style={LABEL_S}>Responsable</label><input value={form.responsable||''} onChange={e=>set('responsable',e.target.value)} style={INPUT_S} placeholder="Ej: Juan Pérez" /></div>

            </div>

            <p style={{ color:'var(--phosphor)', fontSize:'0.6rem', textTransform:'uppercase', letterSpacing:'0.1em', marginBottom:'0.75rem', marginTop:'0.5rem', fontFamily:"'Roboto Mono',monospace" }}>Documentación</p>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'0 1rem' }}>
              {DOCS.map(d => (
                <div key={d.key} style={ROW_S}>
                  <label style={LABEL_S}>Venc. {d.label}</label>
                  <input type="date" value={form[d.key]||''} onChange={e=>set(d.key,e.target.value)} style={INPUT_S} />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label>Foto del vehículo (URL HTTPS)<input type="url" style={INPUT_S} value={form.foto_url||''} onChange={e=>set('foto_url',e.target.value)}/></label>
              <label>Combustible<input style={INPUT_S} value={form.combustible||''} onChange={e=>set('combustible',e.target.value)}/></label>
              <label>Última lectura (km)<input type="number" min="0" style={INPUT_S} value={form.km_actual??''} onChange={e=>set('km_actual',e.target.value===''?null:Number(e.target.value))}/></label>
              <label>Fecha de lectura<input type="date" style={INPUT_S} value={form.km_lectura_fecha||''} onChange={e=>set('km_lectura_fecha',e.target.value)}/></label>
              <label>Proveedor habitual<select style={INPUT_S} value={form.proveedor_servicio_id||''} onChange={e=>set('proveedor_servicio_id',e.target.value)}><option value="">Sin asignar</option>{providers.map(p=><option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
              <label>Observaciones técnicas<textarea style={INPUT_S} rows={5} value={form.notas_tecnico||''} onChange={e=>set('notas_tecnico',e.target.value)}/></label>
            </div>
            <div style={ROW_S}><label style={LABEL_S}>Notas</label><textarea value={form.notas||''} onChange={e=>set('notas',e.target.value)} rows={3} style={{ ...INPUT_S, resize:'vertical' }} placeholder="Ej: Service cada 10.000 km" /></div>
          </>
        )}

        {err && <p style={{ color:'#FF2A2A', fontSize:'0.8rem', marginBottom:'1rem' }}>{err}</p>}

        <div style={{ display:'flex', gap:'0.75rem', justifyContent:'flex-end', marginTop:'1rem' }}>
          {!isNew && !editing && onReport && <button onClick={() => onReport(vehiculo)} className='btn-ghost'>Informe PDF</button>}
          {(isNew || editing) && (
            <>
              <button onClick={() => { if(editing){setForm(current);setChanged([]);setEditing(false)}else onClose() }} className='btn-ghost'>Cancelar</button>
              <button onClick={handleSave} disabled={saving} className='btn-primary' style={{ opacity: saving ? 0.5 : 1 }}>
                {saving ? 'Guardando...' : (isNew ? 'Crear' : 'Guardar')}
              </button>
            </>
          )}
          {!editing && <button onClick={onClose} className='btn-ghost'>Cerrar</button>}
        </div>
      </div>
    </div>
  )
}

const normSearch = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function MntFlotaGestion({ focusId, onCreateNovedad }) {
  const { mantenimientoSedeIds:allowedSedeIds, rol, perfil } = useAuth()
  const canWrite = ['admin','editor','encargado','flota'].includes(rol) && !isQualityOnlyProfile(perfil)
  const fixedSingleSede = allowedSedeIds?.length === 1 ? String(allowedSedeIds[0]) : ''
  const [allVehicles, setAllVehicles] = useState([])
  const [sedes, setSedes] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(null)
  const [sedeId, setSedeId] = useState('')
  const [vehicleId, setVehicleId] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('')
  const [docFiltro, setDocFiltro] = useState('')
  const [sort, setSort] = useState({ key: 'nombre', dir: 1 })
  const [reportOpen, setReportOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [dashboardHidden, setDashboardHidden] = usePersistedState(
    'flotaGestion.dashboardOculto',
    false,
    { validate: v => typeof v === 'boolean' }
  )

  useEffect(() => {
    if (!fullscreen) return
    const onKey = e => {
      if (e.key === 'Escape' && modal === null && !reportOpen) setFullscreen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fullscreen, modal, reportOpen])

  useEffect(() => { if (Array.isArray(allowedSedeIds) && !allowedSedeIds.length) { setSedes([]); return }; getSedes(allowedSedeIds).then(setSedes) }, [allowedSedeIds])

  // Si el usuario tiene una sola sede asignada (ej: encargado), queda preseleccionada
  useEffect(() => { if (fixedSingleSede) setSedeId(fixedSingleSede) }, [fixedSingleSede])

  const load = useCallback(() => {
    setLoading(true)
    if (Array.isArray(allowedSedeIds) && !allowedSedeIds.length) { setAllVehicles([]); setLoading(false); return }
    getActivos({ tipo:'VEHICULO', sedeIds:allowedSedeIds || undefined }).then(setAllVehicles).finally(() => setLoading(false))
  }, [allowedSedeIds])
  useEffect(() => { load() }, [load])

  const matchSede = useCallback((v, site) => {
    if (!site) return true
    if (site === 'none') return v.sede_id == null || v.sede_id === ''
    return String(v.sede_id) === site
  }, [])

  const vehiculosSede = useMemo(
    () => allVehicles.filter(v => matchSede(v, sedeId)),
    [allVehicles, matchSede, sedeId]
  )

  useEffect(() => {
    if (!focusId || loading) return
    const target = allVehicles.find(item => String(item.id) === String(focusId))
    if (target) setModal(target)
  }, [focusId, loading, allVehicles])

  const downloadSingle = vehicle => { setModal(null); setReportOpen(vehicle) }

  const siteOptions = useMemo(() => {
    const map = new Map()
    sedes.forEach(s => map.set(String(s.id), s.nombre))
    allVehicles.forEach(v => {
      if (v.sede_id != null && v.sede_id !== '' && !map.has(String(v.sede_id))) {
        map.set(String(v.sede_id), v.sede_nombre || v.sede || `Sede ${v.sede_id}`)
      }
    })
    const entries = [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'))
    if (allVehicles.some(v => v.sede_id == null || v.sede_id === '')) {
      entries.push(['none', 'Sin sede asignada'])
    }
    return entries
  }, [sedes, allVehicles])

  const stateOptions = useMemo(() => {
    const present = new Set(allVehicles.map(v => v.estado).filter(Boolean))
    const ordered = ['operativo', 'operativo_condicionado', 'en_reparacion', 'baja'].filter(s => present.has(s))
    for (const s of present) if (!ordered.includes(s)) ordered.push(s)
    return ordered
  }, [allVehicles])

  const filtrados = useMemo(() => {
    const q = normSearch(busqueda.trim())
    return vehiculosSede.filter(v => {
      if (vehicleId && String(v.id) !== vehicleId) return false
      if (estadoFiltro === 'activos' && ['baja', 'inactivo'].includes(String(v.estado || '').toLowerCase())) return false
      if (estadoFiltro && estadoFiltro !== 'activos' && v.estado !== estadoFiltro) return false
      if (docFiltro === 'vencida' && !conVencido(v)) return false
      if (docFiltro === 'proxima' && !conProximo(v)) return false
      if (docFiltro === 'alertas' && !conVencido(v) && !conProximo(v)) return false
      if (docFiltro === 'al_dia' && (conVencido(v) || conProximo(v))) return false
      if (q) {
        const dom = vehicleIdentity(v).dominio || ''
        const haystack = normSearch(`${v.nombre || ''} ${dom} ${v.marca || ''} ${v.modelo || ''} ${v.responsable || ''} ${v.sede_nombre || ''}`)
        if (!haystack.includes(q)) return false
      }
      return true
    })
  }, [vehiculosSede, vehicleId, estadoFiltro, docFiltro, busqueda])

  const sorted = useMemo(() => {
    const rows = [...filtrados]
    rows.sort((a, b) => {
      if (sort.key === 'priority') {
        const diff = (alertPriority(a) - alertPriority(b)) * sort.dir
        return diff || String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
      }
      const val = r => {
        if (sort.key === 'sede') return r.sede_nombre || r.sede || ''
        if (sort.key === 'estado') return ESTADO_LABEL[r.estado] || r.estado || ''
        if (DOCS.some(d => d.key === sort.key)) return r[sort.key] || '9999-99-99'
        return r[sort.key] || ''
      }
      return (
        String(val(a)).localeCompare(String(val(b)), 'es', { numeric: true }) * sort.dir ||
        String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es')
      )
    })
    return rows
  }, [filtrados, sort])

  const sortBy = key => setSort(s => ({ key, dir: s.key === key ? -s.dir : 1 }))

  const vencidos  = vehiculosSede.filter(conVencido).length
  const proximos  = vehiculosSede.filter(conProximo).length
  const activeFilterCount = [
    sedeId && sedeId !== fixedSingleSede ? sedeId : '',
    vehicleId,
    busqueda.trim(),
    estadoFiltro,
    docFiltro,
  ].filter(Boolean).length

  const clearFilters = () => {
    setSedeId(fixedSingleSede)
    setVehicleId('')
    setBusqueda('')
    setEstadoFiltro('')
    setDocFiltro('')
  }

  const FIELD_LBL = { display:'flex', flexDirection:'column', gap:5, color:'var(--text-dim)', fontSize:'0.7rem', minWidth:135 }
  const FIELD_INP = { border:'1px solid var(--border, rgba(128,128,128,0.38))', borderRadius:5, background:'var(--surface2, var(--surface))', color:'var(--text)', padding:'6px 10px', minHeight:36, fontSize:'0.79rem', fontFamily:'inherit', outline:'none' }
  const BTN_S = { background:'var(--surface)', border:'1px solid rgba(57,255,20,0.15)', color:'var(--text)', borderRadius:4, padding:'0.42rem 0.8rem', fontSize:'0.74rem', fontFamily:'inherit', cursor:'pointer', display:'inline-flex', alignItems:'center', gap:6 }

  const kpis = [
    {
      label:'Total vehículos',
      value: vehiculosSede.length,
      hint:'Según sede seleccionada',
      color:'var(--text)',
      active: !estadoFiltro && !docFiltro,
      onClick: () => { setEstadoFiltro(''); setDocFiltro('') },
    },
    {
      label:'Doc. vencida',
      value: vencidos,
      hint:'Seguro, VTV, SENASA o RMTSA',
      color:'#FF2A2A',
      active: docFiltro === 'vencida',
      onClick: () => setDocFiltro(f => f === 'vencida' ? '' : 'vencida'),
    },
    {
      label:'Vence en 30 días',
      value: proximos,
      hint:'Próximos vencimientos',
      color:'#F59E0B',
      active: docFiltro === 'proxima',
      onClick: () => setDocFiltro(f => f === 'proxima' ? '' : 'proxima'),
    },
    {
      label:'Operativos',
      value: vehiculosSede.filter(v=>v.estado==='operativo').length,
      hint:'Sin pendientes abiertos',
      color:'#39FF14',
      active: estadoFiltro === 'operativo',
      onClick: () => setEstadoFiltro(s => s === 'operativo' ? '' : 'operativo'),
    },
    {
      label:'Condicionados',
      value: vehiculosSede.filter(v=>v.estado==='operativo_condicionado').length,
      hint:'En servicio con pendientes',
      color:'#FACC15',
      active: estadoFiltro === 'operativo_condicionado',
      onClick: () => setEstadoFiltro(s => s === 'operativo_condicionado' ? '' : 'operativo_condicionado'),
    },
    {
      label:'En reparación',
      value: vehiculosSede.filter(v=>v.estado==='en_reparacion').length,
      hint:'Ingresados en proveedor',
      color:'#F97316',
      active: estadoFiltro === 'en_reparacion',
      onClick: () => setEstadoFiltro(s => s === 'en_reparacion' ? '' : 'en_reparacion'),
    },
  ]

  const FS_INP = { ...FIELD_INP, padding:'3px 8px', minHeight:30, fontSize:'0.75rem' }
  const isCompact = fullscreen || dashboardHidden
  const countLabel = sorted.length === vehiculosSede.length
    ? `${sorted.length} unid.`
    : `${sorted.length}/${vehiculosSede.length} unid.`

  const tableContent = (
    <div style={{ flex: isCompact ? 1 : undefined, minHeight: isCompact ? 0 : undefined, maxHeight: isCompact ? 'none' : 'calc(100vh - 200px)', overflow:'auto', border:'1px solid var(--border, rgba(128,128,128,0.18))', borderRadius:6, background:'var(--surface)' }}>
      {loading ? (
        <div style={{ display:'flex', justifyContent:'center', padding:'3rem' }}>
          <div style={{ width:28, height:28, borderRadius:'50%', border:'2px solid var(--phosphor)', borderTopColor:'transparent', animation:'spin 0.8s linear infinite' }} />
        </div>
      ) : sorted.length === 0 ? (
        <p style={{ padding:'2rem', color:'var(--text-dim)', textAlign:'center' }}>
          No hay vehículos para los filtros seleccionados.
        </p>
      ) : (
        <table className="table-dark" style={{ width:'100%', borderCollapse:'separate', borderSpacing:0, fontSize:'0.78rem' }}>
          <thead>
            <tr>
              {[
                ['nombre', 'Vehículo'],
                ['sede', 'Sede'],
                ['responsable', 'Responsable'],
                ['vencimiento_seguro', 'Seguro'],
                ['vencimiento_vtv', 'VTV'],
                ['vencimiento_senasa', 'SENASA'],
                ['vencimiento_rmtsa', 'RMTSA'],
                ['estado', 'Estado operativo'],
              ].map(([key, label]) => (
                <th
                  key={key}
                  scope="col"
                  aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
                  style={{ position:'sticky', top:0, zIndex:2, background:'var(--surface2, var(--surface))', padding:'0.45rem 0.75rem', borderBottom:'1px solid var(--border, rgba(128,128,128,0.22))', color:'var(--text-dim)', fontSize:'0.66rem', fontWeight:600, textAlign:'left', whiteSpace:'nowrap' }}
                >
                  <button
                    type="button"
                    onClick={() => sortBy(key)}
                    style={{ display:'inline-flex', alignItems:'center', gap:5, background:'none', border:'none', color:'inherit', font:'inherit', cursor:'pointer', padding:0 }}
                  >
                    {label}
                    <ArrowUpDown size={11} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((v,i) => {
              const notes = parseVehicleStateNotes(v.estado_notas)
              const hasAlert = conVencido(v) || v.estado === 'en_reparacion'
              const badgeColor = v.estado === 'operativo_condicionado' ? '#FACC15' : (ESTADO_COLOR[v.estado] || '#888')
              const dom = vehicleIdentity(v).dominio || v.dominio || ''
              const showDom = dom && !normSearch(v.nombre).replace(/[^a-z0-9]/g, '').includes(normSearch(dom).replace(/[^a-z0-9]/g, ''))
              const extraMeta = [showDom ? dom : '', [v.marca, v.modelo].filter(Boolean).join(' ')].filter(Boolean).join(' · ')
              return (
                <tr
                  key={v.id}
                  onClick={()=>setModal(v)}
                  style={{
                    borderBottom: i < sorted.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none',
                    cursor:'pointer',
                    boxShadow: hasAlert ? 'inset 3px 0 #d64e5b' : 'none',
                    background: hasAlert ? 'rgba(214,78,91,0.04)' : 'transparent',
                  }}
                  onMouseEnter={e=>e.currentTarget.style.background='var(--surface2, rgba(255,255,255,0.04))'}
                  onMouseLeave={e=>e.currentTarget.style.background=hasAlert ? 'rgba(214,78,91,0.04)' : 'transparent'}
                >
                  <td style={{ padding:'0.36rem 0.75rem', borderBottom:'1px solid var(--border, rgba(128,128,128,0.14))' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:6, flexWrap:'wrap', lineHeight:1.25 }}>
                      <span style={{ color:'var(--text)', fontWeight:600 }}>{v.nombre}</span>
                      <ActivoConcesionBadge activo={v}/>
                      {extraMeta && <span style={{ color:'var(--text-dim)', fontSize:'0.66rem' }}>· {extraMeta}</span>}
                    </div>
                  </td>
                  <td style={{ padding:'0.36rem 0.75rem', borderBottom:'1px solid var(--border, rgba(128,128,128,0.14))', color:'var(--text-dim)', lineHeight:1.25 }}>{v.sede_nombre||'Sin sede'}</td>
                  <td style={{ padding:'0.36rem 0.75rem', borderBottom:'1px solid var(--border, rgba(128,128,128,0.14))', color:'var(--text-dim)', lineHeight:1.25 }}>{v.responsable||'—'}</td>
                  {DOCS.map(d => (
                    <td key={d.key} style={{ padding:'0.36rem 0.75rem', borderBottom:'1px solid var(--border, rgba(128,128,128,0.14))', color:docColor(v[d.key]), fontFamily:'monospace', fontSize:'0.73rem', whiteSpace:'nowrap', lineHeight:1.25 }}>
                      {v[d.key] || '—'}
                      {estaVencido(v[d.key]) && <span style={{ marginLeft:4 }}>⚠</span>}
                      {!estaVencido(v[d.key]) && proximoVencer(v[d.key]) && <span style={{ marginLeft:4 }}>⚡</span>}
                    </td>
                  ))}
                  <td style={{ padding:'0.36rem 0.75rem', borderBottom:'1px solid var(--border, rgba(128,128,128,0.14))', lineHeight:1.25 }}>
                    <span style={{
                      display:'inline-flex',
                      alignItems:'center',
                      fontSize:'0.67rem',
                      fontWeight:650,
                      padding:'1px 6px',
                      borderRadius:4,
                      border:`1px solid ${badgeColor}`,
                      color:badgeColor,
                      whiteSpace:'nowrap',
                    }}>
                      {ESTADO_LABEL[v.estado] || v.estado?.replaceAll('_',' ')}
                    </span>
                    {v.estado === 'en_reparacion' && notes.proveedor_nombre && (
                      <small style={{ display:'inline', color:'var(--text-dim)', fontSize:'0.66rem', marginLeft:6 }}>
                        {notes.proveedor_nombre}
                        {notes.fecha_ingreso ? ` · ${fmtFecha(notes.fecha_ingreso)}` : ''}
                      </small>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )

  return (
    <div
      style={
        fullscreen
          ? { position:'fixed', inset:0, zIndex:45, background:'var(--abyss)', padding:'0.5rem 0.9rem', display:'flex', flexDirection:'column', overflow:'hidden' }
          : dashboardHidden
            ? { padding:'0.5rem 1rem 0.65rem', height:'100%', minHeight:0, display:'flex', flexDirection:'column', overflow:'hidden' }
            : { padding:'0.85rem 1.6rem 1.25rem', height:'100%', minHeight:0, overflowY:'auto' }
      }
    >
      {isCompact ? (
        <>
          <div style={{ flexShrink:0, display:'flex', alignItems:'center', gap:6, flexWrap:'wrap', padding:'6px 10px', marginBottom:'0.45rem', background:'var(--surface)', border: fullscreen ? '1px solid rgba(57,255,20,0.28)' : '1px solid var(--border, rgba(128,128,128,0.25))', borderRadius:7 }}>
            <div style={{ display:'inline-flex', alignItems:'baseline', gap:6, marginRight:4 }}>
              <strong style={{ fontSize:'0.82rem', color:'var(--text)', whiteSpace:'nowrap' }}>
                {fullscreen ? 'Comparativa · Gestión Flota' : 'Gestión Flota'}
              </strong>
              <span style={{ fontSize:'0.68rem', color:'var(--phosphor)', fontFamily:'monospace', whiteSpace:'nowrap' }}>{countLabel}</span>
            </div>

            <select
              aria-label="Sede de flota"
              value={sedeId}
              onChange={e => { setSedeId(e.target.value); setVehicleId('') }}
              style={{ ...FS_INP, maxWidth:170 }}
            >
              <option value=''>Todas las sedes</option>
              {siteOptions.map(([id, nombre]) => (
                <option key={id} value={id}>{nombre}</option>
              ))}
            </select>

            <select
              aria-label="Vehículo de flota"
              value={vehicleId}
              onChange={e => setVehicleId(e.target.value)}
              style={{ ...FS_INP, maxWidth:170 }}
            >
              <option value=''>Todos los vehículos</option>
              {[...vehiculosSede]
                .sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'))
                .map(v => (
                  <option key={v.id} value={String(v.id)}>{v.nombre}</option>
                ))}
            </select>

            <input
              type="search"
              aria-label="Buscar vehículo"
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar vehículo, patente o responsable…"
              style={{ ...FS_INP, flex:1, minWidth:160 }}
            />

            <select
              aria-label="Estado operativo de flota"
              value={estadoFiltro}
              onChange={e => setEstadoFiltro(e.target.value)}
              style={{ ...FS_INP, maxWidth:165 }}
            >
              <option value=''>Todos los estados</option>
              <option value='activos'>Solo activas (sin bajas)</option>
              {stateOptions.map(s => (
                <option key={s} value={s}>{ESTADO_LABEL[s] || s.replaceAll('_', ' ')}</option>
              ))}
            </select>

            <select
              aria-label="Documentación y vencimientos"
              value={docFiltro}
              onChange={e => setDocFiltro(e.target.value)}
              style={{ ...FS_INP, maxWidth:165 }}
            >
              <option value=''>Toda la doc.</option>
              <option value='alertas'>Vencida o 30 días</option>
              <option value='vencida'>Con doc. vencida</option>
              <option value='proxima'>Vence en 30 días</option>
              <option value='al_dia'>Al día</option>
            </select>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="btn-ghost"
                style={{ minHeight:30, padding:'3px 7px', display:'inline-flex', alignItems:'center', gap:4, fontSize:'0.7rem' }}
              >
                <X size={12}/> Limpiar ({activeFilterCount})
              </button>
            )}

            <div style={{ display:'flex', gap:5, alignItems:'center', marginLeft:'auto' }}>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setSort({ key: 'priority', dir: -1 })}
                style={{ minHeight:30, padding:'3px 8px', fontSize:'0.7rem' }}
              >
                Alertas
              </button>
              <button type="button" onClick={load} disabled={loading} style={{ ...BTN_S, padding:'0.28rem 0.55rem', fontSize:'0.7rem' }} title="Actualizar"><RefreshCw size={12}/></button>
              <button type="button" onClick={()=>setReportOpen(true)} disabled={loading || !allVehicles.length} style={{ ...BTN_S, padding:'0.28rem 0.55rem', fontSize:'0.7rem' }} title="Informes PDF"><FileDown size={12}/> PDF</button>
              {canWrite && (
                <button type="button" onClick={()=>setModal({})} className='btn-ghost' style={{ minHeight:30, padding:'3px 8px', fontSize:'0.7rem', display:'inline-flex', alignItems:'center', gap:4 }}>
                  <Plus size={12}/> Nuevo
                </button>
              )}
              {fullscreen ? (
                <button
                  type="button"
                  onClick={() => setFullscreen(false)}
                  className="btn-primary"
                  style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'0.3rem 0.7rem', fontSize:'0.7rem' }}
                >
                  <Minimize2 size={13}/> Salir de pantalla completa
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setFullscreen(true)}
                    className="btn-primary"
                    style={{ display:'inline-flex', alignItems:'center', gap:5, padding:'0.3rem 0.65rem', fontSize:'0.7rem' }}
                  >
                    <Maximize2 size={12}/> Pantalla completa
                  </button>
                  <button
                    type="button"
                    aria-expanded={false}
                    onClick={() => setDashboardHidden(false)}
                    style={{ ...BTN_S, padding:'0.28rem 0.6rem', fontSize:'0.7rem', borderColor:'rgba(57,255,20,0.35)', color:'var(--phosphor)' }}
                  >
                    <ChevronDown size={13}/> Desplegar todo
                  </button>
                </>
              )}
            </div>
          </div>

          {tableContent}
        </>
      ) : (
        <>
          <PageHeader title="Gestión Flota" subtitle="Documentación, estado operativo y vencimientos por vehículo">
            <div style={{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
              <button
                type="button"
                onClick={() => setFullscreen(true)}
                className="btn-primary"
                style={{ display:'inline-flex', alignItems:'center', gap:6 }}
              >
                <Maximize2 size={13}/> Pantalla completa
              </button>
              <button
                type="button"
                aria-expanded={true}
                onClick={() => setDashboardHidden(true)}
                style={BTN_S}
              >
                <ChevronUp size={13}/> Replegar todo
              </button>
              <button type="button" onClick={load} disabled={loading} style={BTN_S}><RefreshCw size={13}/> Actualizar</button>
              <button type="button" onClick={()=>setReportOpen(true)} disabled={loading || !allVehicles.length} style={BTN_S}><FileDown size={13}/> Informes PDF</button>
              {canWrite && (
                <button type="button" onClick={()=>setModal({})} className='btn-primary' style={{ display:'flex', alignItems:'center', gap:6 }}>
                  <Plus size={14}/> Nuevo Vehículo
                </button>
              )}
            </div>
          </PageHeader>

          {/* Barra de filtros sticky al scrollear */}
          <div style={{ position:'sticky', top:0, zIndex:5, display:'flex', flexWrap:'wrap', gap:10, alignItems:'flex-end', padding:'9px 14px', background:'var(--surface)', border:'1px solid var(--border, rgba(128,128,128,0.25))', borderRadius:8, marginBottom:'0.65rem' }}>
            <label style={FIELD_LBL}>
              Sede
              <select
                aria-label="Sede de flota"
                value={sedeId}
                onChange={e => { setSedeId(e.target.value); setVehicleId('') }}
                style={FIELD_INP}
              >
                <option value=''>Todas las sedes</option>
                {siteOptions.map(([id, nombre]) => (
                  <option key={id} value={id}>{nombre}</option>
                ))}
              </select>
            </label>

            <label style={FIELD_LBL}>
              Vehículo
              <select
                aria-label="Vehículo de flota"
                value={vehicleId}
                onChange={e => setVehicleId(e.target.value)}
                style={FIELD_INP}
              >
                <option value=''>Todos los vehículos</option>
                {[...vehiculosSede]
                  .sort((a, b) => String(a.nombre || '').localeCompare(String(b.nombre || ''), 'es'))
                  .map(v => (
                    <option key={v.id} value={String(v.id)}>{v.nombre}</option>
                  ))}
              </select>
            </label>

            <label style={{ ...FIELD_LBL, flex:1, minWidth:210 }}>
              Buscar
              <input
                type="search"
                aria-label="Buscar vehículo"
                value={busqueda}
                onChange={e => setBusqueda(e.target.value)}
                placeholder="Vehículo, patente, marca o responsable…"
                style={FIELD_INP}
              />
            </label>

            <label style={FIELD_LBL}>
              Estado operativo
              <select
                aria-label="Estado operativo de flota"
                value={estadoFiltro}
                onChange={e => setEstadoFiltro(e.target.value)}
                style={FIELD_INP}
              >
                <option value=''>Todos los estados</option>
                <option value='activos'>Solo activas (sin bajas)</option>
                {stateOptions.map(s => (
                  <option key={s} value={s}>{ESTADO_LABEL[s] || s.replaceAll('_', ' ')}</option>
                ))}
              </select>
            </label>

            <label style={FIELD_LBL}>
              Documentación
              <select
                aria-label="Documentación y vencimientos"
                value={docFiltro}
                onChange={e => setDocFiltro(e.target.value)}
                style={FIELD_INP}
              >
                <option value=''>Toda la documentación</option>
                <option value='alertas'>Vencida o vence en 30 días</option>
                <option value='vencida'>Con doc. vencida</option>
                <option value='proxima'>Vence en 30 días</option>
                <option value='al_dia'>Al día (sin alertas)</option>
              </select>
            </label>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="btn-ghost"
                style={{ minHeight:36, display:'inline-flex', alignItems:'center', gap:6, fontSize:'0.75rem' }}
              >
                <X size={13}/> Limpiar filtros ({activeFilterCount})
              </button>
            )}
          </div>

          <div
            role="region"
            aria-label="Dashboard de flota"
            style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(145px, 1fr))', gap:'0.55rem', marginBottom:'0.65rem' }}
          >
            {kpis.map(k => (
              <button
                key={k.label}
                type="button"
                aria-pressed={k.active}
                onClick={k.onClick}
                style={{
                  textAlign:'left',
                  background:'var(--surface)',
                  borderTop:`3px solid ${k.color}`,
                  borderRight: k.active ? `1px solid ${k.color}` : '1px solid var(--border, rgba(128,128,128,0.25))',
                  borderBottom: k.active ? `1px solid ${k.color}` : '1px solid var(--border, rgba(128,128,128,0.25))',
                  borderLeft: k.active ? `1px solid ${k.color}` : '1px solid var(--border, rgba(128,128,128,0.25))',
                  borderRadius:8,
                  padding:'0.65rem 0.9rem',
                  cursor:'pointer',
                }}
              >
                <p style={{ color:'var(--text-dim)', fontSize:'0.62rem', textTransform:'uppercase', letterSpacing:'0.06em', margin:'0 0 4px' }}>{k.label}</p>
                <p style={{ color:k.color, fontWeight:800, fontSize:'1.45rem', lineHeight:1.1, margin:0 }}>{k.value}</p>
                <small style={{ display:'block', color:'var(--text-dim)', fontSize:'0.65rem', marginTop:3 }}>{k.hint}</small>
              </button>
            ))}
          </div>

          <div style={{ background:'var(--surface)', border:'1px solid var(--border, rgba(128,128,128,0.25))', borderRadius:8, padding:'0.75rem 1rem' }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, flexWrap:'wrap', marginBottom:'0.65rem' }}>
              <h3 style={{ margin:0, fontSize:'0.94rem', fontWeight:700, color:'var(--text)' }}>
                Estado y documentación por vehículo{' '}
                <small style={{ fontWeight:400, color:'var(--text-dim)', marginLeft:6 }}>
                  {countLabel}
                </small>
              </h3>
              <div style={{ display:'flex', gap:8, alignItems:'center' }}>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setSort({ key: 'priority', dir: -1 })}
                  style={{ fontSize:'0.74rem' }}
                >
                  Priorizar alertas
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setDashboardHidden(true)}
                  style={{ fontSize:'0.74rem', display:'inline-flex', alignItems:'center', gap:5 }}
                >
                  <ChevronUp size={12}/> Replegar todo
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setFullscreen(true)}
                  style={{ fontSize:'0.74rem', display:'inline-flex', alignItems:'center', gap:5, color:'var(--phosphor)', borderColor:'rgba(57,255,20,0.35)' }}
                >
                  <Maximize2 size={12}/> Pantalla completa
                </button>
              </div>
            </div>

            {tableContent}
          </div>
        </>
      )}

      {modal !== null && (
        <VehiculoModal
          vehiculo={modal?.id ? modal : null}
          sedes={sedes}
          onClose={()=>setModal(null)}
          onSaved={()=>{ setModal(null); load() }}
          onCreateNovedad={onCreateNovedad}
          onReport={downloadSingle}
        />
      )}
      {reportOpen && <ReportModal vehicles={allVehicles} sedes={sedes} initialSiteId={sedeId} initialVehicle={typeof reportOpen === 'object' ? reportOpen : null} onClose={()=>setReportOpen(false)} />}
    </div>
  )
}
