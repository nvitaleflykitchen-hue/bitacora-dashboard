import { toast } from '../../lib/feedback'
import { loadVehicleReport, readAll } from '../../lib/flotaReportData'
import { downloadVehicleReportPdf } from '../../lib/flotaReportPdf'
import { isVehicleTicket } from '../../lib/maintenanceTickets'
import { ticketDate, fleetDate, fleetToday, interventionDate, lastReading } from '../../lib/flotaModel'
import React, { useState, useEffect, useCallback } from 'react'
import { supabase, db } from '../../lib/supabase'
import { fmtFecha } from '../../lib/dateUtils'
import { useAuth } from '../../lib/auth'
import { notifyHighPriority } from '../../lib/pushNotifications'
import { isQualityOnlyProfile } from '../../lib/access'
import { AlertTriangle, User, Filter, RefreshCw, Plus, X, Car, Gauge, Clock, History, LayoutGrid, List, Download, Share2 } from 'lucide-react'
import PageHeader from '../../components/PageHeader'
import AdjuntosPanel from '../../components/AdjuntosPanel'
import TicketProveedor from '../../components/TicketProveedor'
import { createTicket, updateTicket } from '../../lib/queries'
import ShareFleetTicketsModal from '../../components/ShareFleetTicketsModal'
import { descargarHistorialVehiculoPdf } from '../../lib/vehiculoHistorialPdf'
import { vehiculoEstadoFromDb, vehiculoEstadoToDb } from '../../lib/vehiculoTicketState'
import usePersistedState from '../../hooks/usePersistedState'
import { confirmarAccionSensible } from '../../lib/sensitiveActions'

const COLS = [
  { id:'abierto',     label:'Nuevo',       color:'#50b4ff' },
  { id:'en progreso', label:'En Progreso',  color:'#ffb400' },
  { id:'bloqueado',   label:'Bloqueado',    color:'#ff5050' },
  { id:'resuelto',    label:'Resuelto',     color:'#39ff14' },
]
const PC = { critica:'#FF2A2A', alta:'#ff5050', media:'#ffb400', baja:'#50b4ff' }
const SLA_HS = { critica:4, alta:24, media:120, baja:240 }

function slaStatus(t) {
  if (!t.created_at || t.estado === 'resuelto' || t.estado === 'rechazado') return null
  const h = (Date.now() - new Date(t.created_at).getTime()) / 3600000
  const lim = SLA_HS[t.prioridad] || 120
  const pct = h / lim
  return pct >= 1 ? 'vencido' : pct >= 0.7 ? 'alerta' : 'ok'
}

// ─── MODAL NUEVO / EDITAR TICKET ─────────────────────────────────────────────
const ticketFormFrom = ticket => ({
    activo_nombre: ticket?.activo_nombre || '',
    descripcion:   ticket?.descripcion   || '',
    diagnostico:   ticket?.diagnostico   || '',
    estado:        vehiculoEstadoFromDb(ticket?.estado) || 'abierto',
    prioridad:     ticket?.prioridad     || 'media',
    tipo:          ticket?.tipo          || 'correctivo',
    lectura_km:    ticket?.lectura_km    ?? '',
    responsable:   ticket?.responsable   || '',
    proveedor_id: ticket?.proveedor_id || null,
    sede:          ticket?.sede          || '',
    costo_real:    ticket?.costo_real    ?? '',
    fecha_limite:  ticket?.fecha_limite ? ticket.fecha_limite.split('T')[0] : '',
    notas_costos:  ticket?.notas_costos  || '',
})

export function TicketModal({ ticket, patentes, onClose, onSaved }) {
  const [savedTicket, setSavedTicket] = useState(ticket)
  const isNew = !savedTicket?.id
  const [initialForm, setInitialForm] = useState(() => ticketFormFrom(ticket))
  const [form, setForm] = useState(initialForm)
  const [saving, setSaving] = useState(false)
  const [err, setErr]       = useState(null)
  const [tab, setTab]       = useState('detalle')
  const [historial, setHistorial] = useState([])
  const [sendToWorkshop, setSendToWorkshop] = useState(false)
  const [workshopDate, setWorkshopDate] = useState(() => fleetToday())

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const canRegisterWorkshop = Boolean(savedTicket?.activo_id && form.estado === 'en progreso' && form.proveedor_id)
  const isDirty = JSON.stringify(form) !== JSON.stringify(initialForm) || (canRegisterWorkshop && sendToWorkshop)
  const requestClose = async () => {
    if (!isDirty || await confirmarAccionSensible({ action:'descartar', subject:'los cambios del ticket', consequence:'Se perderán las modificaciones que todavía no guardaste.', recovery:'El ticket conservará la última versión guardada.', confirmText:'Descartar cambios' })) { if (savedTicket?.id && !ticket?.id) onSaved(); else onClose() }
  }

  useEffect(() => {
    if (tab === 'historial' && savedTicket?.id) {
      let query=supabase.from('mnt_tickets').select('*')
      query=savedTicket.activo_id ? query.eq('activo_id',savedTicket.activo_id) : query.eq('activo_nombre',savedTicket.activo_nombre)
      readAll(query.order('created_at',{ascending:false}).order('id')).then(rows=>setHistorial(rows.sort((a,b)=>String(ticketDate(b)||'').localeCompare(String(ticketDate(a)||''))))).catch(e=>setErr(e.message))
    }
  }, [tab, savedTicket])

  async function save() {
    if (!form.activo_nombre.trim()) { setErr('La patente es obligatoria'); return }
    if (!form.descripcion.trim())   { setErr('La descripción es obligatoria'); return }
    if (!isNew && savedTicket.estado !== form.estado && ['resuelto','rechazado'].includes(form.estado)) {
      if (!await confirmarAccionSensible({ action:form.estado === 'rechazado' ? 'rechazar' : 'cerrar', subject:`el ticket de ${savedTicket.activo_nombre}`, consequence:'Saldrá del tablero activo y el cambio quedará registrado en el historial del vehículo.', recovery:'Puede reabrirse editando nuevamente su estado; el historial anterior se conserva.' })) return
    }
    setSaving(true); setErr(null)
    const payload = {
      ...form,
      ...(savedTicket?.activo_id ? {activo_id:savedTicket.activo_id,activo_nombre:savedTicket.activo_nombre,sede_id:savedTicket.sede_id,sede:savedTicket.sede} : {}),
      estado: vehiculoEstadoToDb(form.estado),
      categoria: savedTicket?.categoria || 'Vehiculos',
      lectura_km: form.lectura_km !== '' ? parseInt(form.lectura_km) : null,
      costo_real: form.costo_real !== '' ? parseFloat(form.costo_real) : null,
      fecha_limite: form.fecha_limite || null,
    }
    try {
      const saved = isNew ? await createTicket(payload) : await updateTicket(savedTicket.id, payload)
      const targetActivoId = saved?.activo_id || savedTicket?.activo_id
      if (sendToWorkshop && form.estado === 'en progreso' && form.proveedor_id && targetActivoId) {
        const { error: stateErr } = await supabase.rpc('flota_estado_cambiar', {
          p_activo: targetActivoId,
          p_estado: 'en_reparacion',
          p_motivo: `Ingreso a proveedor por ticket #${saved?.numero || savedTicket?.numero || saved?.id}: ${form.descripcion.trim()}`,
          p_ticket: saved?.id || savedTicket?.id,
          p_proveedor: form.proveedor_id,
          p_fecha_ingreso: workshopDate || null,
        })
        if (stateErr) throw stateErr
      }
      setSavedTicket(saved)
      setInitialForm({ ...form })
      setSendToWorkshop(false)
      if (isNew) setTab('documentos')
      else onSaved()
    } catch (error) { setErr(error.message || 'No se pudo guardar el ticket.') }
    finally { setSaving(false) }
  }

  const INP = { background:'var(--surface)', border:'1px solid rgba(57,255,20,0.08)', color:'var(--text)', borderRadius:2, padding:'9px 10px', lineHeight:1.45, fontSize:'0.875rem', fontFamily:'Inter,sans-serif', width:'100%', boxSizing:'border-box', outline:'none' }
  const LBL = { fontSize:'0.75rem', color:'var(--paper-muted, rgba(255,255,255,0.65))', letterSpacing:'.08em', textTransform:'uppercase', marginBottom:4, display:'block' }
  const TAB = (active) => ({ padding:'5px 14px', borderRadius:4, fontSize:'0.8rem', cursor:'pointer', fontFamily:'Inter,sans-serif', fontWeight:active?700:400, background: active ? 'rgba(57,255,20,0.1)' : 'transparent', border: active ? '1px solid rgba(57,255,20,0.3)' : '1px solid transparent', color: active ? '#39FF14' : 'rgba(255,255,255,0.65)' })

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.75)', backdropFilter:'blur(4px)', zIndex:1000, display:'flex', alignItems:'center', justifyContent:'center', padding:16 }}
      >
      <div style={{ background:'var(--surface)', border:'1px solid rgba(57,255,20,0.1)', borderRadius:3, width:'100%', maxWidth:1000, maxHeight:'90vh', display:'flex', flexDirection:'column', overflow:'hidden', boxShadow:'0 24px 80px rgba(0,0,0,0.6)' }}>

        {/* Header modal */}
        <div style={{ padding:'16px 20px', borderBottom:'1px solid rgba(57,255,20,0.06)', display:'flex', alignItems:'center', gap:10, flexShrink:0 }}>
          <Car size={14} style={{ color:'rgba(57,255,20,0.5)' }}/>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:'0.75rem', color:'rgba(57,255,20,0.5)', letterSpacing:'.1em', textTransform:'uppercase' }}>{isNew ? 'Nuevo ticket · Flota' : 'Editar ticket · Flota'}</div>
            <div style={{ fontSize:'1rem', fontWeight:700, color:'var(--text)', marginTop:1 }}>{isNew ? 'Nuevo incidente vehicular' : form.activo_nombre}</div>
          </div>
          <button onClick={requestClose} aria-label="Cerrar ticket" style={{ background:'transparent', border:'none', color:'var(--paper-muted, rgba(255,255,255,0.65))', cursor:'pointer', padding:4 }}><X size={16}/></button>
        </div>

        {/* Tabs */}
        <div style={{ padding:'8px 20px 0', borderBottom:'1px solid rgba(57,255,20,0.05)', display:'flex', flexWrap:'wrap', gap:6, flexShrink:0 }}>
          <button style={TAB(tab==='detalle')} onClick={()=>setTab('detalle')}>Detalle</button>
          <button style={TAB(tab==='documentos')} onClick={()=>setTab('documentos')}>Documentos / presupuestos</button>
          {!isNew && <button style={TAB(tab==='historial')} onClick={()=>setTab('historial')}><History size={10} style={{display:'inline',marginRight:4}}/>Historial del vehículo</button>}
        </div>

        <div style={{ flex:1, overflowY:'auto', padding:'16px 20px' }}>
          {tab === 'detalle' && (
            <>
              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:10 }}>
                <div>
                  <label style={LBL}>Patente / Vehículo *</label>
                  {isNew ? (
                    <input readOnly={!!savedTicket?.activo_id} list="patentes-list" style={INP} value={form.activo_nombre} onChange={e=>set('activo_nombre',e.target.value.toUpperCase())} placeholder="AA239RK"/>
                  ) : (
                    <input readOnly={!!savedTicket?.activo_id} style={INP} value={form.activo_nombre} onChange={e=>set('activo_nombre',e.target.value.toUpperCase())}/>
                  )}
                  <datalist id="patentes-list">
                    {(patentes||[]).map(p=><option key={p} value={p}/>)}
                  </datalist>
                </div>
                <div>
                  <label style={LBL}><Gauge size={9} style={{display:'inline',marginRight:3}}/>Lectura KM</label>
                  <input style={INP} type="number" value={form.lectura_km} onChange={e=>set('lectura_km',e.target.value)} placeholder="152000"/>
                </div>
              </div>

              <div style={{ marginBottom:10 }}>
                <label style={LBL}>Descripción del problema *</label>
                <textarea style={{ ...INP, minHeight:60, resize:'vertical' }} value={form.descripcion} onChange={e=>set('descripcion',e.target.value)} placeholder="Describir el problema o trabajo..."/>
              </div>

              <div style={{ marginBottom:10 }}>
                <label style={LBL}>Diagnóstico / Solución</label>
                <textarea style={{ ...INP, minHeight:44, resize:'vertical' }} value={form.diagnostico} onChange={e=>set('diagnostico',e.target.value)} placeholder="Ej: Se cambió batería, falla eléctrica resuelta"/>
              </div>

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10, marginBottom:10 }}>
                <div>
                  <label style={LBL}>Estado</label>
                  <select aria-label="Estado del ticket" style={INP} value={form.estado} onChange={e=>set('estado',e.target.value)}>
                    <option value="abierto">Nuevo</option>
                    <option value="en progreso">En Progreso</option>
                    <option value="bloqueado">Bloqueado</option>
                    <option value="resuelto">Resuelto</option>
                    <option value="rechazado">Rechazado</option>
                  </select>
                </div>
                <div>
                  <label style={LBL}>Prioridad</label>
                  <select style={INP} value={form.prioridad} onChange={e=>set('prioridad',e.target.value)}>
                    <option value="baja">Baja</option>
                    <option value="media">Media</option>
                    <option value="alta">Alta</option>
                    <option value="critica">Crítica</option>
                  </select>
                </div>
                <div>
                  <label style={LBL}>Tipo</label>
                  <select style={INP} value={form.tipo} onChange={e=>set('tipo',e.target.value)}>
                    <option value="correctivo">Correctivo</option>
                    <option value="preventivo">Preventivo</option>
                  </select>
                </div>
              </div>

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:10 }}>
                <div>
                  <label style={LBL}>Responsable / Taller</label>
                  <input style={INP} value={form.responsable} onChange={e=>set('responsable',e.target.value)} placeholder="Técnico o taller"/>
                </div>
                <div>
                  <label style={LBL}>Sede / Ubicación</label>
                  <input readOnly={!!savedTicket?.activo_id} style={INP} value={form.sede} onChange={e=>set('sede',e.target.value)} placeholder="Sede de origen"/>
                </div>
              </div>

              <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:10 }}>
                <div>
                  <label style={LBL}>Costo real ($)</label>
                  <input style={INP} type="number" step="0.01" value={form.costo_real} onChange={e=>set('costo_real',e.target.value)} placeholder="0.00"/>
                </div>
                <div>
                  <label style={LBL}>Fecha límite</label>
                  <input style={INP} type="date" value={form.fecha_limite} onChange={e=>set('fecha_limite',e.target.value)}/>
                </div>
              </div>

              <div style={{ marginBottom:12 }}><TicketProveedor labelStyle={LBL} inputStyle={INP} value={form.proveedor_id} onChange={value => set('proveedor_id', value)} disabled={saving} /></div>
              {canRegisterWorkshop && (
                <div style={{ marginBottom:12, padding:'10px 12px', borderRadius:4, background:'rgba(249,115,22,0.08)', border:'1px solid rgba(249,115,22,0.32)' }}>
                  <label style={{ display:'flex', alignItems:'flex-start', gap:8, cursor:'pointer' }}>
                    <input
                      type="checkbox"
                      checked={sendToWorkshop}
                      onChange={e => setSendToWorkshop(e.target.checked)}
                      style={{ marginTop:3, accentColor:'#F97316' }}
                    />
                    <span style={{ fontSize:'0.8rem', color:'var(--text)' }}>
                      <strong>Registrar ingreso físico del vehículo al proveedor</strong>
                      <span style={{ display:'block', fontSize:'0.72rem', color:'var(--text-dim)', marginTop:2 }}>
                        Pasa el estado operativo de la unidad a «En reparación» con este proveedor. Si el vehículo sigue en la sede (gestión de turno o presupuesto), dejalo sin marcar («Operativo condicionado»).
                      </span>
                    </span>
                  </label>
                  {sendToWorkshop && (
                    <div style={{ marginTop:8, maxWidth:220 }}>
                      <label style={LBL} htmlFor="ticket-workshop-date">Fecha de ingreso al taller</label>
                      <input id="ticket-workshop-date" style={INP} type="date" value={workshopDate} onChange={e => setWorkshopDate(e.target.value)} />
                    </div>
                  )}
                </div>
              )}
              <div style={{ marginBottom:4 }}>
                <label style={LBL}>Notas / OC / Presupuesto</label>
                <textarea style={{ ...INP, minHeight:36, resize:'vertical' }} value={form.notas_costos} onChange={e=>set('notas_costos',e.target.value)} placeholder="Notas adicionales..."/>
              </div>
            </>
          )}

          {tab === 'documentos' && (savedTicket?.id ? <AdjuntosPanel entityType="ticket" entityId={savedTicket.id} label="Presupuestos, notas y comprobantes" /> : <p>Creá el ticket desde Detalle para adjuntar documentación.</p>)}
          {tab === 'historial' && (
            <div>
              <div style={{ fontSize:'0.8rem', color:'var(--paper-muted, rgba(255,255,255,0.65))', marginBottom:10 }}>Todos los tickets registrados para <strong style={{ color:'#39FF14' }}>{savedTicket?.activo_nombre}</strong></div>
              {historial.length === 0 ? (
                <p style={{ color:'var(--paper-muted, rgba(255,255,255,0.2))', fontSize:'0.875rem', textAlign:'center', padding:'2rem 0' }}>Sin historial</p>
              ) : historial.map(h => (
                <div key={h.id} style={{ borderBottom:'1px solid rgba(255,255,255,0.05)', paddingBottom:8, marginBottom:8 }}>
                  <div style={{ fontSize:'0.75rem', color:'var(--paper-muted, rgba(255,255,255,0.25))', marginBottom:3 }}>{fleetDate(interventionDate(h))} · #{h.numero || h.id} · Incorporado: {fleetDate(h.created_at)}</div>
                  <div style={{ fontSize:'0.875rem', color:'var(--text)' }}>{h.descripcion}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div style={{ padding:'12px 20px', borderTop:'1px solid rgba(57,255,20,0.06)', display:'flex', gap:8, justifyContent:'flex-end', flexShrink:0 }}>
          {err && <span style={{ fontSize:'0.8rem', color:'#ff5050', flex:1, alignSelf:'center' }}>{err}</span>}
          <button onClick={requestClose} style={{ background:'transparent', border:'1px solid rgba(57,255,20,0.08)', color:'var(--paper-muted, rgba(255,255,255,0.4))', fontFamily:'Inter,sans-serif', fontSize:'0.8rem', padding:'6px 16px', borderRadius:5, cursor:'pointer' }}>Cancelar</button>
          {tab === 'detalle' && (
            <button onClick={save} disabled={saving} style={{ background:'rgba(57,255,20,0.15)', border:'1px solid rgba(57,255,20,0.4)', color:'#39FF14', fontFamily:'Inter,sans-serif', fontSize:'0.8rem', padding:'6px 18px', borderRadius:5, cursor:'pointer', fontWeight:700 }}>
              {saving ? 'Guardando...' : isNew ? 'Crear ticket' : 'Guardar'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── CARD ─────────────────────────────────────────────────────────────────────
function VehCard({ ticket, onClick, onShare }) {
  const [dragging, setDragging] = useState(false)
  const sla = slaStatus(ticket)
  const pc  = PC[ticket.prioridad] || '#aaa'

  return (
    <div
      draggable
      onDragStart={e => { e.dataTransfer.setData('ticketId', String(ticket.id)); setDragging(true) }}
      onDragEnd={() => setDragging(false)}
      onClick={() => onClick(ticket)}
      style={{ background:'var(--surface)', border:'1px solid rgba(57,255,20,0.06)', borderLeft:`3px solid ${pc}`, borderRadius:2, padding:'9px 11px', cursor:'pointer', marginBottom:7, opacity:dragging?0.5:1, transition:'all 0.15s' }}
      onMouseEnter={e => { e.currentTarget.style.background='rgba(57,255,20,0.06)' }}
      onMouseLeave={e => { e.currentTarget.style.background='rgba(255,255,255,0.03)' }}
    >
      <div style={{ display:'flex', alignItems:'center', gap:6, marginBottom:4 }}>
        <span style={{ fontSize:'0.6rem', padding:'1px 6px', borderRadius:4, fontWeight:700, background:`${pc}22`, color:pc, border:`1px solid ${pc}44` }}>{ticket.prioridad}</span>
        {sla === 'vencido' && <span style={{ width:6,height:6,borderRadius:'50%',background:'#ff5050',display:'inline-block',boxShadow:'0 0 5px #ff5050' }} title="SLA vencido"/>}
        {sla === 'alerta'  && <span style={{ width:6,height:6,borderRadius:'50%',background:'#ffb400',display:'inline-block',boxShadow:'0 0 5px #ffb400' }} title="SLA por vencer"/>}
        <span style={{ marginLeft:'auto', fontSize:'0.6rem', color:'var(--paper-muted, rgba(255,255,255,0.25))' }}>{ticket.created_at ? fmtFecha(ticket.created_at) : ''}</span>
      </div>

      <div style={{ display:'flex', alignItems:'center', gap:5, marginBottom:4 }}>
        <Car size={10} style={{ color:'rgba(57,255,20,0.5)', flexShrink:0 }}/>
        <span style={{ fontSize:'0.72rem', color:'#39FF14', fontWeight:700, fontFamily:'monospace' }}>{ticket.activo_nombre}</span>
        {ticket.lectura_km && (
          <span style={{ marginLeft:'auto', fontSize:'0.6rem', color:'var(--paper-muted, rgba(255,255,255,0.3))' }}>{ticket.lectura_km.toLocaleString()} km</span>
        )}
      </div>

      <p style={{ fontSize:'0.68rem', color:'var(--text)', lineHeight:1.35, marginBottom:5 }}>
        {ticket.descripcion?.substring(0,85)}{ticket.descripcion?.length>85?'…':''}
      </p>

      <div style={{ display:'flex', alignItems:'center', gap:4 }}>
        <User size={9} style={{ color:'var(--paper-muted, rgba(255,255,255,0.3))', flexShrink:0 }}/>
        <span style={{ fontSize:'0.6rem', color: ticket.responsable?'rgba(255,255,255,0.45)':'rgba(255,80,80,0.55)' }}>
          {ticket.responsable || 'Sin asignar'}
        </span>
        {ticket.tipo && <span style={{ fontSize:'0.6rem', color:'var(--paper-muted, rgba(255,255,255,0.2))', marginLeft:'auto' }}>{ticket.tipo}</span>}
      </div>
      <button type="button" draggable={false} onClick={event => { event.stopPropagation(); onShare(ticket) }} style={{ display:'inline-flex', alignItems:'center', gap:5, marginTop:8, background:'rgba(57,255,20,0.07)', border:'1px solid rgba(57,255,20,0.2)', color:'#39ff14', borderRadius:4, padding:'4px 7px', cursor:'pointer', fontSize:'0.62rem' }}>
        <Share2 size={11}/> Compartir
      </button>
    </div>
  )
}

// ─── COLUMNA ──────────────────────────────────────────────────────────────────
function Column({ col, tickets, onDrop, onCardClick, onShare }) {
  const [over, setOver] = useState(false)
  return (
    <div
      onDragOver={e=>{ e.preventDefault(); setOver(true) }}
      onDragLeave={()=>setOver(false)}
      onDrop={e=>{ e.preventDefault(); setOver(false); const id=e.dataTransfer.getData('ticketId'); if(id) onDrop(id, col.id) }}
      style={{ flex:1, minWidth:200, display:'flex', flexDirection:'column', background:over?`${col.color}08`:'transparent', border:`1px solid ${over?col.color+'44':'transparent'}`, borderRadius:3, padding:'0 6px', transition:'all 0.15s' }}
    >
      <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:12, padding:'0 2px' }}>
        <div style={{ width:8,height:8,borderRadius:'50%',background:col.color,boxShadow:`0 0 6px ${col.color}99` }}/>
        <span style={{ fontSize:'0.68rem', color:col.color, fontFamily:'monospace', letterSpacing:'0.08em', fontWeight:600 }}>{col.label}</span>
        <span style={{ marginLeft:'auto', fontSize:'0.62rem', background:`${col.color}22`, color:col.color, border:`1px solid ${col.color}33`, borderRadius:3, padding:'1px 8px', fontWeight:700 }}>{tickets.length}</span>
      </div>
      <div style={{ flex:1, overflowY:'auto', minHeight:80 }}>
        {tickets.map(t=><VehCard key={t.id} ticket={t} onClick={onCardClick} onShare={onShare}/>)}
        {!tickets.length && (
          <div style={{ textAlign:'center', padding:'24px 8px', color:'rgba(57,255,20,0.08)', fontSize:'0.62rem' }}>Arrastrá aquí</div>
        )}
      </div>
    </div>
  )
}


// ─── HISTORIAL POR UNIDAD ─────────────────────────────────────────────────────
const vehicleKey = value => String(value || '').trim().toUpperCase().replace(/\s+/g, ' ')

function HistorialPorUnidad({ tickets, novedades, onCreateNovedad }) {
  const [selected, setSelected] = useState(null)

  const idByName = [...tickets, ...novedades].reduce((acc,item) => {
    const name = vehicleKey(item.activo_nombre)
    if (name && item.activo_id) acc[name] = item.activo_id
    return acc
  }, {})
  const identity = item => {
    const name = vehicleKey(item.activo_nombre) || 'SIN ASIGNAR'
    const id = item.activo_id || idByName[name]
    return id ? `id:${id}` : `nombre:${name}`
  }

  // Group by patente (activo_nombre)
  const byPatente = {}
  const labels = {}
  tickets.forEach(t => {
    const key = identity(t)
    if (!byPatente[key]) byPatente[key] = []
    byPatente[key].push(t)
    labels[key] ||= vehicleKey(t.activo_nombre) || 'SIN ASIGNAR'
  })
  novedades.forEach(n => {
    const key = identity(n)
    if (!byPatente[key]) byPatente[key] = []
    labels[key] ||= vehicleKey(n.activo_nombre) || 'SIN ASIGNAR'
  })
  const novedadesByPatente = novedades.reduce((acc,n) => {
    const key = identity(n)
    ;(acc[key] ||= []).push(n)
    return acc
  }, {})
  const patentes = Object.keys(byPatente).sort((a,b) => labels[a].localeCompare(labels[b], 'es'))

  const hist = selected ? [...byPatente[selected]].sort((a,b)=>String(ticketDate(b)||'').localeCompare(String(ticketDate(a)||''))) : []
  const novedadesUnidad = selected ? (novedadesByPatente[selected] || []) : []
  const unidadOrigen = selected ? [...hist, ...novedadesUnidad][0] : null
  const unidadId = selected?.startsWith('id:') ? selected.slice(3) : unidadOrigen?.activo_id
  const costoTotal = hist.reduce((s,t) => s+(t.costo_real||0), 0)
  const lastKm = lastReading({},hist).km

  const PC = { critica:'#FF2A2A', alta:'#F59E0B', media:'#50b4ff', baja:'var(--text-dim)' }
  const EC = { resuelto:'chip-green', 'en progreso':'chip-yellow', abierto:'chip-blue', bloqueado:'chip-red', rechazado:'chip-gray' }

  return (
    <div style={{ display:'grid', gridTemplateColumns:'220px 1fr', gap:0, minHeight:400, border:'1px solid rgba(57,255,20,0.08)', borderRadius:3 }}>
      {/* Left: vehicle list */}
      <div style={{ borderRight:'1px solid rgba(57,255,20,0.08)', overflowY:'auto' }}>
        <p style={{ padding:'0.6rem 0.75rem', fontSize:'0.6rem', color:'var(--phosphor)', textTransform:'uppercase', letterSpacing:'0.1em', fontFamily:"'Roboto Mono',monospace", borderBottom:'1px solid rgba(57,255,20,0.08)', margin:0 }}>
          Unidades · {patentes.length}
        </p>
        {patentes.length === 0 && (
          <p style={{ color:'var(--text-dim)', fontSize:'0.75rem', padding:'1rem', textAlign:'center' }}>Sin datos</p>
        )}
        {patentes.map(pat => {
          const tks = byPatente[pat]
          const open = tks.filter(t => !['resuelto','rechazado'].includes(t.estado)).length
          const novs = novedadesByPatente[pat] || []
          const isActive = selected === pat
          return (
            <button key={pat} onClick={() => setSelected(pat)}
              style={{ width:'100%', textAlign:'left', padding:'0.6rem 0.75rem', background: isActive ? 'rgba(57,255,20,0.08)' : 'transparent',
                borderLeft: isActive ? '2px solid var(--phosphor)' : '2px solid transparent',
                borderBottom:'1px solid rgba(57,255,20,0.05)', cursor:'pointer', display:'block' }}>
              <p style={{ fontSize:'0.75rem', color: isActive ? 'var(--phosphor)' : 'var(--text)', margin:0, fontFamily:"'Roboto Mono',monospace", fontWeight:600 }}>{labels[pat]}</p>
              <div style={{ display:'flex', gap:4, marginTop:3 }}>
                <span className='chip chip-gray' style={{ borderRadius:2 }}>{tks.length} tickets</span>
                {open > 0 && <span className='chip chip-yellow' style={{ borderRadius:2 }}>{open} abiertos</span>}
                {novs.length > 0 && <span className='chip chip-blue' style={{ borderRadius:2 }}>{novs.length} novedades</span>}
              </div>
            </button>
          )
        })}
      </div>

      {/* Right: history panel */}
      <div style={{ padding:'1rem', overflowY:'auto' }}>
        {!selected ? (
          <p style={{ color:'var(--text-dim)', fontSize:'0.75rem', textAlign:'center', paddingTop:'3rem' }}>Seleccioná una unidad</p>
        ) : (
          <>
            <div style={{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap', alignItems:'stretch' }}>
              <div className='kpi-card' style={{ minWidth:90 }}>
                <p className='kpi-label'>Tickets</p>
                <p className='kpi-value' style={{ fontSize:'1.5rem' }}>{hist.length}</p>
              </div>
              {costoTotal > 0 && (
                <div className='kpi-card' style={{ minWidth:90 }}>
                  <p className='kpi-label'>Costo declarado (no acredita pago)</p>
                  <p className='kpi-value' style={{ fontSize:'1.2rem' }}>${costoTotal.toLocaleString('es-AR')}</p>
                </div>
              )}
              {lastKm > 0 && (
                <div className='kpi-card' style={{ minWidth:90 }}>
                  <p className='kpi-label'>Último KM</p>
                  <p className='kpi-value' style={{ fontSize:'1.2rem' }}>{lastKm.toLocaleString('es-AR')}</p>
                </div>
              )}
              <div className='kpi-card' style={{ minWidth:90 }}>
                <p className='kpi-label'>Novedades</p>
                <p className='kpi-value' style={{ fontSize:'1.5rem' }}>{novedadesUnidad.length}</p>
              </div>
              <button className='btn-ghost' onClick={async () => {try {if(unidadId){const data=await loadVehicleReport([{id:unidadId}]);downloadVehicleReportPdf(data,data[0].vehicle.sede_nombre)}else descargarHistorialVehiculoPdf({vehiculo:labels[selected],tickets:hist,novedades:novedadesUnidad})}catch(e){toast.error(e.message)}}}
                style={{ marginLeft:'auto', alignSelf:'center', display:'flex', alignItems:'center', gap:6 }}>
                <Download size={13}/> Exportar PDF
              </button>
              {onCreateNovedad && unidadId && unidadOrigen?.sede_id && (
                <button className='btn-primary' onClick={() => onCreateNovedad({ type:'vehiculo', id:unidadId, label:labels[selected], sedeId:unidadOrigen.sede_id, sedeLabel:unidadOrigen.sede_nombre, returnView:'mntVehiculos' })}>+ Crear novedad</button>
              )}
            </div>
            <div style={{ marginTop:16 }}>
              <p style={{ color:'var(--phosphor)', fontSize:'0.65rem', textTransform:'uppercase', letterSpacing:'.08em', marginBottom:8 }}>Novedades operativas</p>
              {novedadesUnidad.length === 0 ? (
                <p style={{ color:'var(--text-dim)', fontSize:'0.72rem' }}>Sin novedades registradas para esta unidad.</p>
              ) : novedadesUnidad.map(n => (
                <div key={n.id} className='glass rounded' style={{ padding:'0.65rem 0.8rem', marginBottom:6, borderRadius:3 }}>
                  <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:4 }}>
                    <span className='chip chip-blue' style={{ borderRadius:2 }}>{n.tipo || 'Novedad'}</span>
                    <span style={{ fontSize:'0.65rem', color:'var(--text-dim)' }}>{n.fecha_reporte ? fmtFecha(n.fecha_reporte) : ''}</span>
                    <span style={{ marginLeft:'auto', fontSize:'0.62rem', color:'var(--text-dim)' }}>{n.estado || ''}</span>
                  </div>
                  <p style={{ fontSize:'0.75rem', color:'var(--text)', margin:0 }}>{n.descripcion}</p>
                  <p style={{ fontSize:'0.62rem', color:'var(--text-dim)', margin:'4px 0 0' }}>{[n.reportante,n.sede_nombre].filter(Boolean).join(' · ')}</p>
                </div>
              ))}
            </div>
            <div className='glass rounded overflow-hidden' style={{ borderRadius:3 }}>
              <table className='table-dark w-full'>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Tipo</th>
                    <th>Descripción</th>
                    <th>KM</th>
                    <th>Costo</th>
                    <th>Estado</th>
                    <th>Taller</th>
                  </tr>
                </thead>
                <tbody>
                  {hist.map(t => (
                    <tr key={t.id}>
                      <td style={{ fontFamily:"'Roboto Mono',monospace", fontSize:'0.72rem', whiteSpace:'nowrap' }}>{fleetDate(interventionDate(t))}</td>
                      <td>
                        <span className={`chip ${t.tipo==='correctivo' ? 'chip-red' : 'chip-blue'}`} style={{ borderRadius:2 }}>{t.tipo||'—'}</span>
                      </td>
                      <td>
                        <p style={{ margin:0, fontSize:'0.75rem' }}>{t.descripcion}</p>
                        {t.diagnostico && <p style={{ margin:'2px 0 0', fontSize:'0.65rem', color:'var(--text-dim)' }}>{t.diagnostico}</p>}
                      </td>
                      <td style={{ fontFamily:"'Roboto Mono',monospace", fontSize:'0.72rem' }}>{t.lectura_km ? t.lectura_km.toLocaleString() : '—'}</td>
                      <td style={{ fontFamily:"'Roboto Mono',monospace", fontSize:'0.72rem', color:'var(--phosphor)' }}>{t.costo_real ? `$${t.costo_real.toLocaleString('es-AR')}` : '—'}</td>
                      <td><span className={`chip ${EC[t.estado]||'chip-gray'}`} style={{ borderRadius:2 }}>{t.estado}</span></td>
                      <td style={{ color:'var(--text-dim)', fontSize:'0.72rem' }}>{t.proveedor_nombre || t.responsable || '—'}</td>
                    </tr>
                  ))}
                  {hist.length === 0 && (
                    <tr><td colSpan={7} style={{ textAlign:'center', color:'var(--text-dim)', padding:'2rem' }}>Sin registros</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default function MntVehiculos({ focusId, onCreateNovedad }) {
  const { rol, perfil } = useAuth()
  const canWrite = (rol === 'admin' || rol === 'editor' || rol === 'encargado' || rol === 'flota') && !isQualityOnlyProfile(perfil)

  const [tickets, setTickets]   = useState([])
  const [novedades, setNovedades] = useState([])
  const [loading, setLoading]   = useState(true)
  const [loadError, setLoadError] = useState('')
  const [filterPat, setFilterPat]   = usePersistedState('flotaVehiculos.patente', '')
  const [filterPrior, setFilterPrior] = usePersistedState('flotaVehiculos.prioridad', '')
  const [filterTipo, setFilterTipo]   = usePersistedState('flotaVehiculos.tipo', '')
  const [filterSLA, setFilterSLA]     = usePersistedState('flotaVehiculos.sla', false)
  const [modalTicket, setModalTicket] = useState(null) // null | ticket obj | 'new'
  const [shareInitialIds, setShareInitialIds] = useState(null)
  useEffect(() => {
    if (!focusId || loading) return
    const target = tickets.find(item => String(item.id) === String(focusId))
    if (target) setModalTicket(target)
  }, [focusId, loading, tickets])
  const [viewMode, setViewMode]   = usePersistedState('flotaVehiculos.vista', 'kanban')

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    const [ticketsResult, novedadesResult] = await Promise.all([
      (async()=>{
        const [allTickets,assets,providers]=await Promise.all([
          readAll(supabase.from('mnt_tickets').select('*').order('created_at',{ascending:false}).order('id')),
          readAll(supabase.from('mnt_activos').select('id,tipo').eq('tipo','VEHICULO').order('id')),
          readAll(supabase.from('mnt_proveedores').select('id,nombre').order('id')),
        ])
        return {data:allTickets.filter(t=>isVehicleTicket(t,assets)).map(t=>({...t,proveedor_nombre:providers.find(p=>p.id===t.proveedor_id)?.nombre})),error:null}
      })().catch(error=>({data:[],error})),
      db().from('vehiculo_novedades')
        .select('id,registro_id,activo_id,activo_nombre,tipo,descripcion,estado,reportante,fecha_reporte,created_at,sede_id,sede_nombre')
        .order('fecha_reporte', { ascending:false }),
    ])
    if (ticketsResult.error || novedadesResult.error) {
      setLoadError('No se pudo cargar toda la información de Flota. Reintentá para evitar trabajar con un listado incompleto.')
    }
    setTickets((ticketsResult.data || []).map(t => ({ ...t, estado: vehiculoEstadoFromDb(t.estado) })))
    setNovedades(novedadesResult.data || [])
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const patentes = [...new Set(tickets.map(t=>t.activo_nombre).filter(Boolean))].sort()

  const moveTicket = async (ticketId, newEstado) => {
    if (!canWrite) return
    const currentTicket = tickets.find(t => String(t.id) === String(ticketId))
    try {
      const saved = await updateTicket(ticketId, { estado: vehiculoEstadoToDb(newEstado) })
      setTickets(prev => prev.map(t => String(t.id) === String(ticketId) ? { ...t, ...saved, proveedor_nombre: t.proveedor_nombre, estado: vehiculoEstadoFromDb(saved.estado) } : t))
      if (newEstado === 'en progreso' && currentTicket?.activo_id && currentTicket?.proveedor_id) {
        const registerWorkshop = await confirmarAccionSensible({
          action: 'registrar en taller',
          subject: `el vehículo ${currentTicket.activo_nombre}`,
          consequence: `Pasará a estado operativo «En reparación» en ${currentTicket.proveedor_nombre || 'el proveedor asignado'}. Si todavía sigue en la sede, elegí Cancelar para mantenerlo «Operativo condicionado».`,
          recovery: 'Podés cambiar el estado operativo desde la ficha del vehículo cuando lo necesites.',
          confirmText: 'Sí, ingresó al proveedor',
        })
        if (registerWorkshop) {
          const { error: stateErr } = await supabase.rpc('flota_estado_cambiar', {
            p_activo: currentTicket.activo_id,
            p_estado: 'en_reparacion',
            p_motivo: `Ingreso a proveedor por ticket #${currentTicket.numero || currentTicket.id}: ${currentTicket.descripcion}`,
            p_ticket: currentTicket.id,
            p_proveedor: currentTicket.proveedor_id,
            p_fecha_ingreso: fleetToday(),
          })
          if (stateErr) throw stateErr
          toast.ok('Vehículo registrado En reparación en el proveedor.')
        }
      }
      setLoadError('')
    } catch (error) { setLoadError('No se pudo cambiar el estado: ' + error.message) }
  }

  let filtered = tickets
  if (filterPat)   filtered = filtered.filter(t => t.activo_nombre === filterPat)
  if (filterPrior) filtered = filtered.filter(t => t.prioridad === filterPrior)
  if (filterTipo)  filtered = filtered.filter(t => t.tipo === filterTipo)
  if (filterSLA)   filtered = filtered.filter(t => slaStatus(t) === 'vencido')

  const vencidos   = tickets.filter(t => slaStatus(t) === 'vencido').length
  const abiertos   = tickets.filter(t => t.estado !== 'resuelto' && t.estado !== 'rechazado').length
  const sinAsignar = tickets.filter(t => !t.responsable && t.estado !== 'resuelto' && t.estado !== 'rechazado').length
  const activeFilters = [filterPat, filterPrior, filterTipo, filterSLA].filter(Boolean).length
  const clearFilters = () => { setFilterPat(''); setFilterPrior(''); setFilterTipo(''); setFilterSLA(false) }

  const SEL = { background:'var(--surface)', border:'1px solid rgba(57,255,20,0.08)', color:'var(--text)', borderRadius:2, padding:'5px 10px', fontSize:'0.65rem', fontFamily:'monospace', cursor:'pointer' }

  return (
    <div style={{ padding:'1.5rem 2rem', height:'100%', display:'flex', flexDirection:'column', gap:16 }}>

      {modalTicket && (
        <TicketModal
          ticket={modalTicket === 'new' ? null : modalTicket}
          patentes={patentes}
          onClose={() => setModalTicket(null)}
          onSaved={() => { setModalTicket(null); load() }}
        />
      )}
      {shareInitialIds && (
        <ShareFleetTicketsModal
          tickets={filtered.filter(ticket => ticket.estado !== 'resuelto' && ticket.estado !== 'rechazado')}
          initialIds={shareInitialIds}
          onClose={() => setShareInitialIds(null)}
        />
      )}

      {/* ── HEADER ─────────────────────────────────────────────────────────── */}
      <PageHeader title="Mantenimiento de Vehículos" subtitle={`Flota · ${patentes.length} vehículos · ${abiertos} tickets activos`}>
        <div style={{ display:'flex', alignItems:'center', gap:8 }}>
          {vencidos > 0 && (
            <div style={{ display:'flex', alignItems:'center', gap:6, background:'rgba(255,80,80,0.1)', border:'1px solid rgba(255,80,80,0.3)', borderRadius:2, padding:'5px 12px' }}>
              <AlertTriangle size={12} style={{ color:'#ff5050' }}/>
              <span style={{ fontSize:'0.65rem', color:'#ff5050', fontWeight:600 }}>{vencidos} SLA vencido{vencidos!==1?'s':''}</span>
            </div>
          )}
          {sinAsignar > 0 && (
            <div style={{ display:'flex', alignItems:'center', gap:6, background:'rgba(255,180,0,0.08)', border:'1px solid rgba(255,180,0,0.3)', borderRadius:2, padding:'5px 12px' }}>
              <User size={12} style={{ color:'#ffb400' }}/>
              <span style={{ fontSize:'0.65rem', color:'#ffb400', fontWeight:600 }}>{sinAsignar} sin taller</span>
            </div>
          )}
          {/* Toggle kanban / historial por vehículo */}
          <div style={{ display:'flex', borderRadius:4, overflow:'hidden', border:'1px solid rgba(57,255,20,0.28)', background:'rgba(57,255,20,0.04)' }}>
            {[
              { id:'kanban', label:'Kanban', icon: LayoutGrid },
              { id:'historial', label:'Historial por vehículo', icon: History },
            ].map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" onClick={() => setViewMode(id)}
                title={id === 'historial' ? 'Ver tickets, novedades y exportar el PDF de cada vehículo' : 'Ver tablero de tickets'}
                style={{ display:'flex', alignItems:'center', gap:6, padding:'7px 13px', background: viewMode===id ? 'rgba(57,255,20,0.16)' : 'rgba(255,255,255,0.025)', color: viewMode===id ? '#39FF14' : 'rgba(255,255,255,0.72)', border:'none', cursor:'pointer', fontSize:'0.66rem', fontWeight:viewMode===id?700:600, fontFamily:'monospace', borderRight: id==='kanban' ? '1px solid rgba(57,255,20,0.18)' : 'none' }}>
                <Icon size={12}/>{label}
              </button>
            ))}
          </div>
          {viewMode === 'kanban' && (
            <button type="button" className="btn-ghost" disabled={!filtered.some(ticket => ticket.estado !== 'resuelto' && ticket.estado !== 'rechazado')} onClick={() => setShareInitialIds(filtered.filter(ticket => ticket.estado !== 'resuelto' && ticket.estado !== 'rechazado').map(ticket => ticket.id))} title="Elegir tickets y compartirlos con un contacto de Flota">
              <Share2 size={13}/> Compartir tickets
            </button>
          )}
          {canWrite && (
            <button onClick={() => setModalTicket('new')} className='btn-primary'>
              <Plus size={13}/> Nuevo ticket
            </button>
          )}
        </div>
      </PageHeader>

      {/* ── FILTROS ─────────────────────────────────────────────────────────── */}
      <div style={{ display:'flex', alignItems:'center', gap:10, flexShrink:0, flexWrap:'wrap' }}>
        <Filter size={13} style={{ color:'var(--paper-muted, rgba(255,255,255,0.3))' }}/>
        <select style={SEL} value={filterPat} onChange={e=>setFilterPat(e.target.value)}>
          <option value="">Todos los vehículos</option>
          {patentes.map(p=><option key={p} value={p}>{p}</option>)}
        </select>
        <select style={SEL} value={filterPrior} onChange={e=>setFilterPrior(e.target.value)}>
          <option value="">Toda prioridad</option>
          <option value="critica">Crítica</option>
          <option value="alta">Alta</option>
          <option value="media">Media</option>
          <option value="baja">Baja</option>
        </select>
        <select style={SEL} value={filterTipo} onChange={e=>setFilterTipo(e.target.value)}>
          <option value="">Correctivo + Preventivo</option>
          <option value="correctivo">Correctivo</option>
          <option value="preventivo">Preventivo</option>
        </select>
        <label style={{ display:'flex', alignItems:'center', gap:6, fontSize:'0.65rem', color:'var(--paper-muted, rgba(255,255,255,0.4))', cursor:'pointer' }}>
          <input type="checkbox" checked={filterSLA} onChange={e=>setFilterSLA(e.target.checked)} style={{ accentColor:'#ff5050' }}/>
          Solo SLA vencido
        </label>
        {activeFilters > 0 && <button type="button" onClick={clearFilters} className="btn-ghost" style={{ fontSize:'0.62rem' }}>Limpiar filtros ({activeFilters})</button>}
        <button onClick={load} style={{ ...SEL, marginLeft:'auto', display:'flex', alignItems:'center', gap:5 }}>
          <RefreshCw size={11}/> Actualizar
        </button>
      </div>

      {/* ── CONTENIDO ─────────────────────────────────────────────────────────── */}
      {loadError && (
        <div role="alert" style={{ padding:'0.7rem 0.9rem', border:'1px solid rgba(255,80,80,0.35)', background:'rgba(255,80,80,0.08)', color:'#ff8a8a', fontSize:'0.72rem', display:'flex', alignItems:'center', gap:10 }}>
          <AlertTriangle size={14}/><span style={{ flex:1 }}>{loadError}</span><button type="button" className="btn-ghost" onClick={load}>Reintentar</button>
        </div>
      )}
      {loading ? (
        <p style={{ color:'var(--paper-muted, rgba(255,255,255,0.3))', fontSize:'0.75rem' }}>Cargando flota...</p>
      ) : viewMode === 'kanban' ? (
        <div style={{ flex:1, display:'flex', gap:12, overflowX:'auto', minHeight:0 }}>
          {COLS.map(col => (
            <Column
              key={col.id}
              col={col}
              tickets={filtered.filter(t => t.estado === col.id)}
              onDrop={moveTicket}
              onCardClick={canWrite ? setModalTicket : ()=>{}}
              onShare={ticket => setShareInitialIds([ticket.id])}
            />
          ))}
        </div>
      ) : (
        <HistorialPorUnidad tickets={tickets} novedades={novedades} onCreateNovedad={onCreateNovedad} />
      )}
    </div>
  )
}
