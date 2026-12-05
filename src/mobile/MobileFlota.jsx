import VehicleQrButton from '../components/VehicleQrButton'
import FleetVehicleDetail from '../components/FleetVehicleDetail'
import { useAuth } from '../lib/auth'
import { isQualityOnlyProfile } from '../lib/access'
import VehicleReportOptions, {defaultReportOptions} from '../components/VehicleReportOptions'
import { loadVehicleReport } from '../lib/flotaReportData'
import { downloadVehicleReportPdf } from '../lib/flotaReportPdf'
import { fleetToday } from '../lib/flotaModel'
import React, { lazy, Suspense, useState, useEffect } from 'react'
import { getActivos, getPoes, getSedes } from '../lib/queries'
import { ACTIVO_ESTADO_COLOR, ACTIVO_ESTADO_LABEL, DOC_ESTADO_COLOR } from '../lib/estados'
import { toast } from '../lib/feedback'
import { mensajeError } from '../lib/errores'
import SkeletonTable from '../components/SkeletonTable'
import EmptyState from '../components/EmptyState'
import { Car, FileText, AlertTriangle, MapPin } from 'lucide-react'
import { useBackHandler } from '../lib/backStack'

const VehicleEditor=lazy(()=>import('../views/mantenimiento/MntFlotaGestion').then(m=>({default:m.VehiculoModal})))
const EstacionesEdenred = lazy(() => import('../views/flota/EstacionesEdenred'))

// Flota mobile: vehículos con estado y vencimientos, y documentos/POEs.
// Lectura + alerta de vencimientos; la gestión completa vive en escritorio.

const hoy = fleetToday
const diasHasta = f => f ? Math.ceil((new Date(f) - new Date(hoy())) / 86400000) : null

const VENCIMIENTOS = [
  ['vencimiento_seguro', 'Seguro'],
  ['vencimiento_vtv', 'VTV'],
  ['vencimiento_senasa', 'SENASA'],
  ['vencimiento_rmtsa', 'RMTSA'],
]

function estadoVencimientos(v) {
  let peor = null
  VENCIMIENTOS.forEach(([campo]) => {
    const d = diasHasta(v[campo])
    if (d === null) return
    if (peor === null || d < peor) peor = d
  })
  return peor
}

export default function MobileFlota({ focusContext, onCreateNovedad }) {
  const { rol, perfil, allowedSedeIds } = useAuth()
  const canEdit=!isQualityOnlyProfile(perfil)&&["admin","editor","encargado","flota"].includes(rol)
  const [editing,setEditing]=useState(false),[sedes,setSedes]=useState([])
  const focusType = focusContext?.type
  const focusId = focusContext?.id
  const [tab, setTab] = useState('vehiculos')
  const [vehiculos, setVehiculos] = useState([])
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [sel, setSel] = useState(null)
  const [report,setReport]=useState(null)
  const [reportError,setReportError]=useState('')
  const [reportOptions,setReportOptions]=useState(defaultReportOptions)
  useEffect(()=>{let active=true;setReport(null);setReportError('');if(sel?.id)loadVehicleReport([{id:sel.id}]).then(([data])=>{if(active)setReport(data)}).catch(e=>{if(active)setReportError(e.message)});return()=>{active=false}},[sel?.id])
  useBackHandler(() => setSel(null), !!sel)

  useEffect(() => {
    Promise.all([Array.isArray(allowedSedeIds)&&!allowedSedeIds.length?[]:getActivos({ tipo: 'VEHICULO', ...(allowedSedeIds?.length?{sedeIds:allowedSedeIds}:{}) }), getPoes()])
      .then(([v, d]) => {
        const lista = (v || []).filter(a => a.tipo === 'VEHICULO')
        setVehiculos(lista)
        if (focusType === 'vehiculo') setSel(lista.find(item => String(item.id) === String(focusId)) || null)
        setDocs(d || [])
      })
      .catch(e => toast.error(mensajeError(e)))
      .finally(() => setLoading(false))
  }, [focusType, focusId, allowedSedeIds])

  if (sel) {
    return <div className="mobile-scroll" style={{padding:12,height:'100%'}}>
      <FleetVehicleDetail report={report} loading={!report&&!reportError} error={reportError} onBack={()=>setSel(null)}
        canEdit={canEdit} onEdit={async()=>{try{setSedes(await getSedes(allowedSedeIds));setEditing(true)}catch(e){setReportError(e.message)}}}
        canControl={!isQualityOnlyProfile(perfil)&&['admin','editor','encargado','flota','grupo','sede','operario'].includes(rol)}
        onRefresh={async()=>{setReportError('');try{const [data]=await loadVehicleReport([{id:sel.id}]);setReport(data)}catch(e){setReportError(e.message)}}}
        onCreateNovedad={onCreateNovedad&&sel.sede_id?()=>onCreateNovedad({type:'vehiculo',id:sel.id,label:sel.nombre,sedeId:sel.sede_id,sedeLabel:sel.sede_nombre,returnModule:'flota'}):null}
        reportAction={<><VehicleQrButton vehicle={report?.vehicle||sel}/><button className="btn-ghost" onClick={async()=>{try{const data=await loadVehicleReport([sel]);downloadVehicleReportPdf(data,data[0].vehicle.sede_nombre,reportOptions)}catch(e){setReportError(e.message)}}}>Informe PDF completo</button></>}/>
      {editing&&<Suspense fallback={<p>Cargando edición…</p>}><VehicleEditor initialEditing vehiculo={report.vehicle} sedes={sedes} onClose={()=>setEditing(false)} onSaved={async()=>{setEditing(false);try{const [data]=await loadVehicleReport([{id:sel.id}]);setReport(data)}catch(e){setReportError(e.message)}}}/></Suspense>}
      <details><summary>Documentos / POEs del vehículo</summary>{docs.filter(d=>d.activo_id===sel.id).map(d=><p key={d.id}>{d.titulo} · {d.estado}</p>)}</details>
      <details><summary>Opciones del informe</summary><VehicleReportOptions value={reportOptions} onChange={setReportOptions}/></details>
    </div>
  }

  const lista = tab === 'vehiculos' ? vehiculos : docs

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ padding: '0.75rem 1rem 0', flexShrink: 0 }}>
        <h1 style={{ color: 'var(--text)', fontSize: '1.2rem', fontWeight: 700, marginBottom: 10 }}>Flota</h1>
        <div style={{ display: 'flex', gap: 6, background: 'var(--surface)', padding: '0.2rem', borderRadius: 20, flexWrap:'wrap' }}>
          {[['vehiculos', 'Vehículos', Car], ['edenred', 'Estaciones Edenred', MapPin], ['docs', 'Documentos', FileText]].map(([id, label, Icon]) => (
            <button key={id} onClick={() => setTab(id)} style={{
              flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
              padding: '0.4rem', borderRadius: 16, fontSize: '0.65rem', fontWeight: 700, border: 'none',
              background: tab === id ? 'rgba(57,255,20,0.15)' : 'transparent', color: tab === id ? 'var(--phosphor)' : 'var(--text-dim)',
            }}>
              <Icon size={12} /> {label}
            </button>
          ))}
        </div>
      </div>
      <div className={tab === 'edenred' ? 'flex flex-col min-h-0 overflow-hidden' : 'mobile-scroll'} style={{ flex: 1, padding:tab === 'edenred' ? 0 : '0.75rem 1rem' }}>
        {tab === 'edenred' ? <Suspense fallback={<p role="status">Cargando estaciones…</p>}><EstacionesEdenred /></Suspense> : loading ? <SkeletonTable filas={6} columnas={2} /> : tab === 'vehiculos' ? (
          !vehiculos.length ? <EmptyState icono={Car} titulo="Sin vehículos" detalle="El alta se hace desde escritorio." /> :
          vehiculos.map(v => {
            const peor = estadoVencimientos(v)
            return (
              <button key={v.id} onClick={() => setSel(v)} style={{
                width: '100%', textAlign: 'left', background: 'var(--surface)', borderRadius: 10,
                padding: '0.85rem 1rem', marginBottom: '0.6rem', border: 'none', cursor: 'pointer',
                borderLeft: `3px solid ${ACTIVO_ESTADO_COLOR[v.estado] || '#6B7280'}`,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <p style={{ color: 'var(--text)', fontWeight: 700, fontSize: '0.85rem', margin: 0 }}>{v.nombre}</p>
                  {peor !== null && peor <= 30 && (
                    <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: peor < 0 ? '#FF2A2A' : '#F59E0B', fontSize: '0.62rem', fontWeight: 700 }}>
                      <AlertTriangle size={11} /> {peor < 0 ? 'Doc. vencida' : `Vence en ${peor}d`}
                    </span>
                  )}
                </div>
                <p style={{ color: 'var(--text-dim)', fontSize: '0.68rem', margin: '3px 0 0' }}>
                  {v.marca || ''} {v.modelo || ''} · {ACTIVO_ESTADO_LABEL[v.estado] || v.estado?.replaceAll('_', ' ') || '—'} · {v.sede_nombre || v.sede || ''}
                </p>
              </button>
            )
          })
        ) : (
          !docs.length ? <EmptyState icono={FileText} titulo="Sin documentos" detalle="Los POEs y documentos se cargan desde escritorio." /> :
          docs.map(d => (
            <div key={d.id} style={{ background: 'var(--surface)', borderRadius: 10, padding: '0.85rem 1rem', marginBottom: '0.6rem', borderLeft: `3px solid ${DOC_ESTADO_COLOR[d.estado] || '#6B7280'}` }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <p style={{ color: 'var(--text)', fontWeight: 700, fontSize: '0.8rem', margin: 0, flex: 1 }}>{d.titulo}</p>
                <span style={{ color: DOC_ESTADO_COLOR[d.estado] || 'var(--text-dim)', fontSize: '0.62rem', fontWeight: 700, whiteSpace: 'nowrap' }}>{d.estado}</span>
              </div>
              <p style={{ color: 'var(--text-dim)', fontSize: '0.66rem', margin: '3px 0 0' }}>
                {d.activo_patente || d.tipo || ''}{d.vencimiento ? ` · vence ${d.vencimiento}` : ''}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
