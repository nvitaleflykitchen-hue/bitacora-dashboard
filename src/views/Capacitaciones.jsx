import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { CalendarDays, CheckCircle2, Download, Pencil, Plus, Save, ShieldAlert, Users, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { getPersonasActivasParaCapacitacion, getSedes } from '../lib/queries'
import { useAuth } from '../lib/auth'
import { toast } from '../lib/feedback'
import { mensajeError } from '../lib/errores'
import AdjuntosPanel from '../components/AdjuntosPanel'
import { descargarPlanillaCapacitacion } from '../lib/capacitacionPdf'
import useFormDraft from '../hooks/useFormDraft'
import FormDraftNotice from '../components/FormDraftNotice'
import {
  ESCALAS_COPA,
  PERFILES_COPA,
  CURSOS_COPA,
  HOMOLOGACION_AEROLINEAS,
  CRONOGRAMA_COPA,
  buildScaleMatrix,
  buildAuditLegajoCsv,
  computeExpirationDate,
  inferCourseCode,
} from '../lib/capacitacionEscalas'

const today = () => new Date().toISOString().slice(0, 10)
const emptyForm = () => ({ titulo:'', objetivo:'', sede_id:'', fecha:today(), hora_inicio:'', duracion_minutos:'', instructor_nombre:'', instructor_tipo:'interno', instructor_area:'', instructor_procedencia:'', planificada:true, material_entregado:false, observaciones:'', curso_codigo:'', vigencia_meses:'' })

export default function Capacitaciones({ mobile = false }) {
  const { user, perfil, allowedSedeIds, can } = useAuth()
  const canManage = can('calidad', 'manage')
  const isAdmin = perfil?.rol === 'admin'
  const [items, setItems] = useState([])
  const [sedes, setSedes] = useState([])
  const [selected, setSelected] = useState(null)
  const [attendees, setAttendees] = useState([])
  const [people, setPeople] = useState([])
  const [peopleSearch, setPeopleSearch] = useState('')
  const [form, setForm] = useState(emptyForm)
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingFinished, setEditingFinished] = useState(false)
  const [filterSede, setFilterSede] = useState('')
  const [activeTab, setActiveTab] = useState('sesiones')
  const [scaleCode, setScaleCode] = useState('')
  const [profileFilter, setProfileFilter] = useState('')
  const [matrixSearch, setMatrixSearch] = useState('')
  const [matrixStatusFilter, setMatrixStatusFilter] = useState('')
  const [matrixPeople, setMatrixPeople] = useState([])
  const draft = useFormDraft({
    key:user?.id ? `capacitacion-${user.id}` : null,
    value:form,
    setValue:setForm,
    enabled:creating,
    isMeaningful:value => Boolean(
      value?.titulo?.trim() || value?.sede_id || value?.instructor_nombre?.trim()
      || value?.objetivo?.trim() || value?.hora_inicio || value?.duracion_minutos
      || value?.instructor_area?.trim() || value?.instructor_procedencia?.trim()
      || value?.observaciones?.trim() || value?.material_entregado || value?.planificada === false
    ),
  })

  const load = useCallback(async () => {
    const [{ data, error }, sedeRows] = await Promise.all([
      supabase.schema('bitacora').from('capacitaciones')
        .select('*, sedes(nombre), capacitacion_asistentes(*)')
        .order('fecha', { ascending:false }).order('created_at', { ascending:false }),
      getSedes(allowedSedeIds),
    ])
    if (error) throw error
    setItems(data || []); setSedes(sedeRows || [])
  }, [allowedSedeIds])

  useEffect(() => { load().catch(error => toast.error(mensajeError(error))) }, [load])

  useEffect(() => {
    if (activeTab !== 'matriz' || matrixPeople.length > 0) return
    getPersonasActivasParaCapacitacion()
      .then(rows => setMatrixPeople(rows || []))
      .catch(error => toast.error(mensajeError(error)))
  }, [activeTab, matrixPeople.length])

  const open = useCallback(async item => {
    setEditingFinished(false)
    setSelected(item)
    const [{ data, error }, sedePeople] = await Promise.all([
      supabase.schema('bitacora').from('capacitacion_asistentes')
        .select('*')
        .eq('capacitacion_id', item.id).order('created_at'),
      getPersonasActivasParaCapacitacion(),
    ])
    if (error) throw error
    const byId = new Map((sedePeople || []).map(person => [person.id, person]))
    setAttendees((data || []).map(row => ({ ...row, persona:byId.get(row.persona_id) || { nombre:'Persona', apellido:'no disponible' } })))
    setPeople(sedePeople || [])
    setPeopleSearch('')
  }, [])

  const filtered = useMemo(() => filterSede ? items.filter(item => String(item.sede_id) === filterSede) : items, [filterSede, items])
  const selectedIds = useMemo(() => new Set(attendees.map(item => item.persona_id)), [attendees])
  const visiblePeople = useMemo(() => {
    const selectedSedeId = String(selected?.sede_id || '')
    const term = peopleSearch.trim().toLocaleLowerCase('es')
    return people
      .filter(person => !term || `${person.apellido || ''} ${person.nombre || ''} ${person.puesto || ''}`.toLocaleLowerCase('es').includes(term))
      .sort((a, b) => {
        const aLocal = (a.sede_ids || []).some(id => String(id) === selectedSedeId)
        const bLocal = (b.sede_ids || []).some(id => String(id) === selectedSedeId)
        return Number(bLocal) - Number(aLocal)
          || `${a.apellido || ''} ${a.nombre || ''}`.localeCompare(`${b.apellido || ''} ${b.nombre || ''}`, 'es')
      })
  }, [people, peopleSearch, selected?.sede_id])
  const presentCount = attendees.filter(item => item.estado === 'presente').length
  const percent = attendees.length ? Math.round(presentCount * 100 / attendees.length) : 0
  const canEditAttendance = canManage && (selected?.estado !== 'realizada' || (isAdmin && editingFinished))

  async function createTraining() {
    if (form.titulo.trim().length < 3) return toast.warn('El tema debe tener al menos 3 caracteres.')
    if (!form.sede_id || !form.fecha || !form.instructor_nombre.trim()) return toast.warn('Completá sede, fecha e instructor.')
    setSaving(true)
    try {
      const payload = {
        ...form,
        titulo:form.titulo.trim(),
        instructor_nombre:form.instructor_nombre.trim(),
        sede_id:Number(form.sede_id),
        duracion_minutos:form.duracion_minutos ? Number(form.duracion_minutos) : null,
        hora_inicio:form.hora_inicio || null,
      }
      if (form.curso_codigo) payload.curso_codigo = form.curso_codigo
      else delete payload.curso_codigo
      if (form.vigencia_meses) payload.vigencia_meses = Number(form.vigencia_meses)
      else delete payload.vigencia_meses

      const { data, error } = await supabase.schema('bitacora').from('capacitaciones').insert(payload).select('*, sedes(nombre)').single()
      if (error) throw error
      draft.clearDraft(); setCreating(false); setForm(emptyForm()); await load(); await open(data)
      toast.success('Capacitación creada. Ahora seleccioná a los asistentes.')
    } catch (error) { toast.error(mensajeError(error)) } finally { setSaving(false) }
  }

  async function addPerson(person) {
    if (!canEditAttendance) return toast.error('Sólo un administrador puede editar una capacitación finalizada.')
    try {
      const { data, error } = await supabase.schema('bitacora').from('capacitacion_asistentes')
        .insert({ capacitacion_id:selected.id, persona_id:person.id, estado:'convocado' })
        .select('*').single()
      if (error) throw error
      setAttendees(current => [...current, { ...data, persona:person }])
      toast.success(`${person.apellido || ''}, ${person.nombre || ''} fue agregado a la capacitación.`)
    } catch (error) { toast.error(mensajeError(error)) }
  }

  async function setAttendance(row, estado) {
    if (!canEditAttendance) return toast.error('Sólo un administrador puede editar una capacitación finalizada.')
    const code = inferCourseCode(selected)
    const curso = CURSOS_COPA.find(c => c.codigo === code)
    const vto = estado === 'presente' && (selected?.vigencia_meses || curso?.vigenciaMeses)
      ? computeExpirationDate(selected.fecha, selected?.vigencia_meses || curso?.vigenciaMeses)
      : null
    const patch = { estado, updated_at:new Date().toISOString() }
    if (vto && selected?.curso_codigo) patch.fecha_vencimiento = vto
    const { error } = await supabase.schema('bitacora').from('capacitacion_asistentes').update(patch).eq('id', row.id)
    if (error) return toast.error(mensajeError(error))
    setAttendees(current => current.map(item => item.id === row.id ? { ...item, ...patch } : item))
  }

  async function setAttendanceNote(row, rawNota) {
    if (!canEditAttendance) return
    const nota = rawNota === '' ? null : Number(rawNota)
    const code = inferCourseCode(selected)
    const curso = CURSOS_COPA.find(c => c.codigo === code)
    const aprobado = nota == null ? null : (curso?.notaMinima != null ? nota >= curso.notaMinima : nota >= 60)
    const patch = { nota, aprobado, updated_at:new Date().toISOString() }
    const { error } = await supabase.schema('bitacora').from('capacitacion_asistentes').update(patch).eq('id', row.id)
    if (error) return toast.error(mensajeError(error))
    setAttendees(current => current.map(item => item.id === row.id ? { ...item, ...patch } : item))
  }

  async function finish() {
    if (!attendees.length) return toast.warn('Agregá al menos una persona antes de finalizar.')
    const { error } = await supabase.schema('bitacora').from('capacitaciones').update({ estado:'realizada', finalizada_at:new Date().toISOString(), updated_at:new Date().toISOString() }).eq('id', selected.id)
    if (error) return toast.error(mensajeError(error))
    const updated = { ...selected, estado:'realizada' }; setEditingFinished(false); setSelected(updated); setItems(current => current.map(item => item.id === updated.id ? updated : item)); toast.success('Capacitación finalizada y registrada en los historiales.')
  }

  const matrix = useMemo(
    () => buildScaleMatrix({ people: matrixPeople, trainings: items, scaleCode, profileFilter }),
    [matrixPeople, items, scaleCode, profileFilter]
  )

  const filteredMatrixRows = useMemo(() => {
    const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const term = norm(matrixSearch.trim())
    return matrix.rows.filter(row => {
      if (term) {
        const hay = norm(`${row.person.apellido || ''} ${row.person.nombre || ''} ${row.person.puesto || ''}`)
        if (!hay.includes(term)) return false
      }
      if (matrixStatusFilter === 'blocked' && row.habilitadoRampa) return false
      if (matrixStatusFilter === 'alerts' && row.expiringSoon === 0) return false
      if (matrixStatusFilter === 'expired' && row.missingOrExpired === 0) return false
      if (matrixStatusFilter === 'ok' && (row.missingOrExpired > 0 || row.expiringSoon > 0)) return false
      return true
    })
  }, [matrix.rows, matrixSearch, matrixStatusFilter])

  const exportLegajoCsv = () => {
    const csv = buildAuditLegajoCsv(filteredMatrixRows)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `legajo-pre-iosa-${scaleCode || 'todas-las-escalas'}-${today()}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const input = { width:'100%', minHeight:44 }
  return <div className={mobile ? 'mobile-scroll' : ''} style={{ padding:mobile ? '0 1rem 1rem' : '4px 10px 24px', height:mobile ? '100%' : undefined, overflowY:mobile ? 'auto' : undefined }}>
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, flexWrap:'wrap', marginBottom:16 }}>
      <div><h2 style={{ fontSize:mobile ? '1.15rem' : '1.35rem', fontWeight:800 }}>Capacitaciones</h2><p style={{ color:'var(--text-dim)', fontSize:'.78rem' }}>Formación, asistencia, habilitaciones por escala (Copa/IOSA) y vencimientos</p></div>
      {canManage && <button className="btn-primary" style={{ minHeight:44 }} onClick={() => setCreating(true)}><Plus size={16}/> Nueva capacitación</button>}
    </div>

    <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:16 }}>
      {[
        ['sesiones', 'Sesiones'],
        ['matriz', 'Matriz por Escala (Copa/IOSA)'],
        ['homologacion', 'Multi-Aerolínea (Copa · W2F · Arajet)'],
        ['cronograma', 'Cronograma Anual'],
      ].map(([id, label]) => (
        <button key={id} type="button" className={activeTab === id ? 'btn-primary' : 'btn-ghost'} onClick={() => setActiveTab(id)}>
          {label}
        </button>
      ))}
    </div>

    {activeTab === 'sesiones' && <>
    <select className="input-dark" style={{ ...input, maxWidth:360, marginBottom:16 }} value={filterSede} onChange={event => setFilterSede(event.target.value)}><option value="">Todas las sedes</option>{sedes.map(sede => <option key={sede.id} value={sede.id}>{sede.nombre}</option>)}</select>

    {!filtered.length ? <div className="glass p-5" style={{ textAlign:'center' }}><CalendarDays size={26} style={{ margin:'0 auto 8px', color:'var(--phosphor)' }}/><p>No hay capacitaciones registradas.</p>{canManage && <button className="btn-ghost" style={{ marginTop:10, minHeight:44 }} onClick={() => setCreating(true)}>Crear la primera</button>}</div> :
      <div style={{ display:'grid', gridTemplateColumns:mobile ? '1fr' : 'repeat(auto-fill,minmax(290px,1fr))', gap:10 }}>{filtered.map(item => { const total=item.capacitacion_asistentes?.length || 0; const present=item.capacitacion_asistentes?.filter(row=>row.estado==='presente').length || 0; return <button key={item.id} type="button" onClick={() => open(item).catch(error=>toast.error(mensajeError(error)))} className="glass" style={{ padding:14, textAlign:'left', border:item.estado==='realizada'?'1px solid rgba(57,255,20,.28)':'1px solid var(--line)', minHeight:112 }}><div style={{ display:'flex', justifyContent:'space-between', gap:8 }}><strong>{item.titulo}</strong><span style={{ color:item.estado==='realizada'?'var(--phosphor)':'#F59E0B', fontSize:'.65rem', textTransform:'uppercase' }}>{item.estado}</span></div><p style={{ color:'var(--text-dim)', fontSize:'.75rem', marginTop:8 }}>{item.sedes?.nombre} · {item.fecha}</p><p style={{ color:'var(--text-dim)', fontSize:'.72rem', marginTop:5 }}>{item.instructor_nombre}</p>{total>0 && <p style={{ color:'var(--phosphor)', fontSize:'.72rem', marginTop:6 }}>{present}/{total} presentes · {Math.round(present*100/total)}%</p>}</button>})}</div>}
    </>}

    {activeTab === 'matriz' && (
      <div style={{ display:'grid', gap:14 }}>
        <div style={{ display:'flex', gap:10, flexWrap:'wrap', alignItems:'center', justifyContent:'space-between' }}>
          <div style={{ display:'flex', gap:10, flexWrap:'wrap', flex:1 }}>
            <input
              aria-label="Buscar persona o puesto en matriz"
              className="input-dark"
              style={{ ...input, maxWidth:240 }}
              placeholder="Buscar nombre o puesto…"
              value={matrixSearch}
              onChange={e => setMatrixSearch(e.target.value)}
            />
            <select aria-label="Filtrar por escala" className="input-dark" style={{ ...input, maxWidth:230 }} value={scaleCode} onChange={e => setScaleCode(e.target.value)}>
              <option value="">Todas las escalas (COR, ROS, MDZ, SLA, TUC)</option>
              {ESCALAS_COPA.map(es => <option key={es.code} value={es.code}>{es.label}</option>)}
            </select>
            <select aria-label="Filtrar por perfil operativo" className="input-dark" style={{ ...input, maxWidth:210 }} value={profileFilter} onChange={e => setProfileFilter(e.target.value)}>
              <option value="">Todos los perfiles (P1–P5)</option>
              {PERFILES_COPA.map(pr => <option key={pr.code} value={pr.code}>{pr.label}</option>)}
            </select>
            <select aria-label="Filtrar por estado de cumplimiento" className="input-dark" style={{ ...input, maxWidth:220 }} value={matrixStatusFilter} onChange={e => setMatrixStatusFilter(e.target.value)}>
              <option value="">Todos los estados</option>
              <option value="blocked">Solo no habilitados en rampa</option>
              <option value="alerts">Con alertas (60d / 30d)</option>
              <option value="expired">Con vencidos o sin registro</option>
              <option value="ok">100% vigentes</option>
            </select>
          </div>
          <button type="button" className="btn-ghost" style={{ minHeight:44 }} onClick={exportLegajoCsv} disabled={!filteredMatrixRows.length}>
            <Download size={15} /> Exportar Legajo Pre-IOSA (CSV)
          </button>
        </div>

        <div style={{ display:'grid', gridTemplateColumns:mobile ? '1fr 1fr' : 'repeat(4,1fr)', gap:10 }}>
          <div className="glass p-3"><small style={{ color:'var(--text-dim)' }}>Cumplimiento Global</small><strong style={{ display:'block', fontSize:'1.25rem', color:'var(--phosphor)' }}>{matrix.kpis.compliancePct}%</strong></div>
          <div className="glass p-3"><small style={{ color:'var(--text-dim)' }}>Alertas (60d / 30d)</small><strong style={{ display:'block', fontSize:'1.25rem', color:'#FACC15' }}>{matrix.kpis.expiringCount}</strong></div>
          <div className="glass p-3"><small style={{ color:'var(--text-dim)' }}>Vencidos / Sin registro</small><strong style={{ display:'block', fontSize:'1.25rem', color:'#FF5A5A' }}>{matrix.kpis.expiredOrMissingCount}</strong></div>
          <div className="glass p-3"><small style={{ color:'var(--text-dim)' }}>Bloqueados en rampa</small><strong style={{ display:'block', fontSize:'1.25rem', color:matrix.kpis.blockedCount ? '#FF5A5A' : 'var(--phosphor)' }}>{matrix.kpis.blockedCount} / {matrix.kpis.totalPeople}</strong></div>
        </div>

        {matrix.activeScale && (
          <div className="glass p-3" style={{ fontSize:'.76rem', display:'flex', gap:16, flexWrap:'wrap', justifyContent:'space-between' }}>
            <span><strong>Emisor ADP ({matrix.activeScale.code}):</strong> {matrix.activeScale.adpEmisor}</span>
            <span style={{ color:'var(--phosphor)' }}><strong>Operación homologada:</strong> {matrix.activeScale.aerolineas.join(' · ')}</span>
          </div>
        )}

        <div style={{ fontSize:'.72rem', color:'var(--text-dim)' }}>
          Mostrando <strong style={{ color:'var(--text)' }}>{filteredMatrixRows.length}</strong> de {matrix.rows.length} personas
        </div>

        <div className="glass p-3" style={{ overflowX:'auto', overflowY:'auto', maxHeight: mobile ? '65vh' : '56vh' }}>
          {!filteredMatrixRows.length ? (
            <p style={{ color:'var(--text-dim)', fontSize:'.82rem' }}>No hay personal que coincida con los filtros seleccionados.</p>
          ) : (
            <table className="w-full text-left" style={{ fontSize:'.75rem', borderCollapse:'collapse' }}>
              <thead style={{ position:'sticky', top:0, zIndex:2, background:'var(--bg, #111215)' }}>
                <tr style={{ borderBottom:'1px solid var(--line)', color:'var(--text-dim)' }}>
                  <th className="py-2 pr-3">Personal</th>
                  <th className="py-2 pr-3">Perfil</th>
                  <th className="py-2 pr-3">Rampa / Plataforma</th>
                  {CURSOS_COPA.map(c => <th key={c.codigo} className="py-2 pr-2" title={c.nombre}>{c.codigo}</th>)}
                </tr>
              </thead>
              <tbody>
                {filteredMatrixRows.map(row => (
                  <tr key={row.person.id} style={{ borderBottom:'1px solid rgba(255,255,255,.06)' }}>
                    <td className="py-2 pr-3">
                      <strong>{row.person.apellido}, {row.person.nombre}</strong>
                      <div style={{ color:'var(--text-dim)', fontSize:'.68rem' }}>{row.person.puesto || 'Sin puesto'}</div>
                    </td>
                    <td className="py-2 pr-3">{row.profile}</td>
                    <td className="py-2 pr-3">
                      <span style={{ display:'inline-flex', alignItems:'center', gap:4, fontWeight:700, color:row.habilitadoRampa ? 'var(--phosphor)' : '#FF5A5A' }}>
                        {!row.habilitadoRampa && <ShieldAlert size={13} />}
                        {row.habilitadoRampa ? 'HABILITADO' : 'NO HABILITADO'}
                      </span>
                    </td>
                    {CURSOS_COPA.map(c => {
                      const st = row.coursesStatus[c.codigo]
                      if (!st) return <td key={c.codigo} className="py-2 pr-2" style={{ color:'var(--text-dim)' }}>—</td>
                      return (
                        <td key={c.codigo} className="py-2 pr-2" style={{ color: st.color }} title={st.vencimiento ? `Vence: ${st.vencimiento}` : st.label}>
                          {st.label}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    )}

    {activeTab === 'homologacion' && (
      <div className="glass p-4" style={{ display:'grid', gap:12 }}>
        <div>
          <h3 style={{ fontWeight:800 }}>Homologación Multi-Aerolínea y Jurisdicciones ADP</h3>
          <p style={{ color:'var(--text-dim)', fontSize:'.76rem', marginTop:4 }}>
            Base común homologada (HAB-01..03, SEC-01/02, IATA-01) + requisitos operativos específicos por aerolínea.
          </p>
        </div>
        <div style={{ display:'grid', gap:10 }}>
          {HOMOLOGACION_AEROLINEAS.map(item => (
            <article key={item.aerolinea} className="glass p-3">
              <strong style={{ color:'var(--phosphor)' }}>{item.aerolinea}</strong>
              <p style={{ color:'var(--text-dim)', fontSize:'.72rem', marginTop:4 }}>{item.normativa}</p>
              <p style={{ fontSize:'.76rem', marginTop:6 }}>{item.requisitosClave}</p>
            </article>
          ))}
        </div>
      </div>
    )}

    {activeTab === 'cronograma' && (
      <div className="glass p-4" style={{ overflowX:'auto' }}>
        <h3 style={{ fontWeight:800, marginBottom:10 }}>Cronograma Anual de Gestión y Auditoría (Copa / IOSA)</h3>
        <table className="w-full text-left" style={{ fontSize:'.78rem', borderCollapse:'collapse' }}>
          <thead>
            <tr style={{ borderBottom:'1px solid var(--line)', color:'var(--text-dim)' }}>
              <th className="py-2 pr-3">Mes / Frecuencia</th>
              <th className="py-2 pr-3">Actividad Programada</th>
              <th className="py-2 pr-3">Responsable</th>
              <th className="py-2">Entregable / Evidencia</th>
            </tr>
          </thead>
          <tbody>
            {CRONOGRAMA_COPA.map(item => (
              <tr key={item.periodo} style={{ borderBottom:'1px solid rgba(255,255,255,.06)' }}>
                <td className="py-2 pr-3 font-bold" style={{ color:'var(--phosphor)' }}>{item.periodo}</td>
                <td className="py-2 pr-3">{item.actividad}</td>
                <td className="py-2 pr-3">{item.responsable}</td>
                <td className="py-2" style={{ color:'var(--text-dim)' }}>{item.entregable}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}

    {(creating || selected) && <div className="modal-overlay" style={{ zIndex:1100 }}><div className="glass" style={{ width:'min(760px,96vw)', maxHeight:'92vh', overflowY:'auto', padding:18 }}>
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:8, marginBottom:14 }}><h3 style={{ fontWeight:800 }}>{creating ? 'Nueva capacitación' : selected.titulo}</h3><div style={{ display:'flex', gap:8 }}>{!creating&&isAdmin&&selected.estado==='realizada'&&<button className={editingFinished?'btn-primary':'btn-ghost'} style={{ minHeight:44 }} onClick={()=>setEditingFinished(value=>!value)}><Pencil size={15}/>{editingFinished?'Finalizar edición':'Editar asistencia'}</button>}<button className="btn-ghost" style={{ minWidth:44, minHeight:44 }} onClick={() => { setCreating(false); setSelected(null); setEditingFinished(false); load().catch(error=>toast.error(mensajeError(error))) }}><X size={18}/></button></div></div>
      {creating ? <div style={{ display:'grid', gridTemplateColumns:mobile?'1fr':'1fr 1fr', gap:10 }}>
        <div style={{ gridColumn:mobile?undefined:'1 / -1' }}><FormDraftNotice recovered={draft.recovered} savedAt={draft.savedAt} onDiscard={() => { draft.clearDraft(); setForm(emptyForm()) }} /></div>
        <label style={{ gridColumn:mobile?undefined:'1 / -1' }}>
          Curso del Plan Copa / IOSA (opcional)
          <select
            className="input-dark"
            style={input}
            value={form.curso_codigo}
            onChange={e => {
              const code = e.target.value
              const curso = CURSOS_COPA.find(c => c.codigo === code)
              setForm(f => ({
                ...f,
                curso_codigo: code,
                vigencia_meses: curso ? String(curso.vigenciaMeses) : '',
                titulo: curso ? `${curso.codigo} · ${curso.nombre}` : f.titulo,
                objetivo: curso ? `${curso.entidad}${curso.notaMinima ? ` · Nota mínima ${curso.notaMinima}%` : ''}` : f.objetivo,
              }))
            }}
          >
            <option value="">Capacitación general (sin vincular al plan)</option>
            {CURSOS_COPA.map(c => <option key={c.codigo} value={c.codigo}>{c.codigo} · {c.nombre} ({c.vigenciaMeses}m)</option>)}
          </select>
        </label>
        <label style={{ gridColumn:mobile?undefined:'1 / -1' }}>Tema *<input className="input-dark" style={input} minLength={3} required value={form.titulo} onChange={e=>setForm(f=>({...f,titulo:e.target.value}))}/><small style={{ display:'block', marginTop:4, color:form.titulo.length>0&&form.titulo.trim().length<3?'#F59E0B':'var(--text-dim)' }}>Mínimo 3 caracteres.</small></label>
        <label>Sede *<select className="input-dark" style={input} value={form.sede_id} onChange={e=>setForm(f=>({...f,sede_id:e.target.value}))}><option value="">Seleccionar</option>{sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}</select></label>
        <label>Fecha *<input type="date" className="input-dark" style={input} value={form.fecha} onChange={e=>setForm(f=>({...f,fecha:e.target.value}))}/></label>
        <label>Instructor *<input className="input-dark" style={input} value={form.instructor_nombre} onChange={e=>setForm(f=>({...f,instructor_nombre:e.target.value}))}/></label>
        <label>Tipo<select className="input-dark" style={input} value={form.instructor_tipo} onChange={e=>setForm(f=>({...f,instructor_tipo:e.target.value}))}><option value="interno">Interno</option><option value="externo">Externo</option></select></label>
        <label>Hora<input type="time" className="input-dark" style={input} value={form.hora_inicio} onChange={e=>setForm(f=>({...f,hora_inicio:e.target.value}))}/></label>
        <label>Duración (minutos)<input type="number" min="1" className="input-dark" style={input} value={form.duracion_minutos} onChange={e=>setForm(f=>({...f,duracion_minutos:e.target.value}))}/></label>
        <label style={{ gridColumn:mobile?undefined:'1 / -1' }}>Objetivo<textarea className="input-dark" style={input} rows="2" value={form.objetivo} onChange={e=>setForm(f=>({...f,objetivo:e.target.value}))}/></label>
        <label><input type="checkbox" checked={form.planificada} onChange={e=>setForm(f=>({...f,planificada:e.target.checked}))}/> Planificada</label><label><input type="checkbox" checked={form.material_entregado} onChange={e=>setForm(f=>({...f,material_entregado:e.target.checked}))}/> Se entrega material didáctico</label>
        <button className="btn-primary" style={{ minHeight:46, gridColumn:mobile?undefined:'1 / -1' }} disabled={saving || form.titulo.trim().length < 3 || !form.sede_id || !form.fecha || !form.instructor_nombre.trim()} onClick={createTraining}><Save size={16}/>{saving?'Guardando…':'Guardar y seleccionar asistentes'}</button>
      </div> : <>
        <div style={{ display:'grid', gridTemplateColumns:mobile?'1fr 1fr':'repeat(4,1fr)', gap:8, marginBottom:14 }}><div className="glass p-3"><small>Fecha</small><strong style={{ display:'block' }}>{selected.fecha}</strong></div><div className="glass p-3"><small>Convocados</small><strong style={{ display:'block' }}>{attendees.length}</strong></div><div className="glass p-3"><small>Presentes</small><strong style={{ display:'block' }}>{presentCount}</strong></div><div className="glass p-3"><small>Asistencia</small><strong style={{ display:'block', color:'var(--phosphor)' }}>{percent}%</strong></div></div>
        {canEditAttendance && <><h4 style={{ marginBottom:4 }}>Todo el personal activo</h4><p style={{ color:'var(--text-dim)', fontSize:'.72rem', marginBottom:8 }}>Primero se muestra el personal de {selected.sedes?.nombre}. También podés agregar personas de otra sede o en período de prueba.</p><input className="input-dark" style={{ ...input, marginBottom:8 }} value={peopleSearch} onChange={event=>setPeopleSearch(event.target.value)} placeholder="Buscar por nombre, apellido o puesto…"/><div style={{ maxHeight:240, overflowY:'auto', border:'1px solid var(--line)', marginBottom:14 }}>{visiblePeople.map(person => { const sameSede=(person.sede_ids || []).some(id=>String(id)===String(selected.sede_id)); return <div key={person.id} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:8, padding:'8px 10px', borderBottom:'1px solid var(--line)' }}><span style={{ fontSize:'.78rem' }}>{person.apellido}, {person.nombre} <small style={{ color:'var(--text-dim)' }}>· {person.puesto || 'Sin puesto'} · {sameSede?'Esta sede':'Otra sede / sin sede'}</small></span><button className="btn-ghost" style={{ minHeight:40, flexShrink:0 }} disabled={selectedIds.has(person.id)} onClick={()=>addPerson(person)}>{selectedIds.has(person.id)?'Agregado':'+ Agregar'}</button></div>})}{!visiblePeople.length&&<p style={{ color:'var(--text-dim)', fontSize:'.78rem', padding:12 }}>No se encontró personal con esa búsqueda.</p>}</div></>}
        <h4 style={{ marginBottom:8 }}><Users size={15} style={{ display:'inline', marginRight:6 }}/>Asistencia</h4><div style={{ display:'grid', gap:7 }}>{attendees.map(row => <div key={row.id} className="glass p-3" style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:10, flexWrap:'wrap' }}><div><span style={{ fontSize:'.8rem', fontWeight:600 }}>{row.persona?.apellido}, {row.persona?.nombre}</span>{row.fecha_vencimiento && <small style={{ display:'block', color:'var(--text-dim)', fontSize:'.68rem' }}>Vence: {row.fecha_vencimiento}</small>}</div><div style={{ display:'flex', gap:5, alignItems:'center', flexWrap:'wrap' }}>{selected?.curso_codigo && <input type="number" min="0" max="100" placeholder="Nota %" className="input-dark" style={{ width:78, minHeight:40, fontSize:'.72rem' }} disabled={!canEditAttendance} value={row.nota ?? ''} onChange={e => setAttendanceNote(row, e.target.value)} />}{['convocado','presente','ausente'].map(status=><button key={status} className={row.estado===status?'btn-primary':'btn-ghost'} style={{ minHeight:40, fontSize:'.68rem' }} disabled={!canEditAttendance} onClick={()=>setAttendance(row,status)}>{status}</button>)}</div></div>)}</div>
        {!attendees.length && <p style={{ color:'var(--text-dim)', fontSize:'.8rem', padding:'12px 0' }}>Todavía no hay personas seleccionadas.</p>}
        <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginTop:16 }}><button className="btn-ghost" style={{ minHeight:44 }} onClick={()=>descargarPlanillaCapacitacion(selected,attendees,selected.sedes?.nombre)}><Download size={15}/> Imprimir planilla</button>{canManage&&selected.estado!=='realizada'&&<button className="btn-primary" style={{ minHeight:44 }} onClick={finish}><CheckCircle2 size={15}/> Finalizar capacitación</button>}</div>
        <AdjuntosPanel entityType="capacitacion" entityId={selected.id} readOnly={!canManage} camera label="Material y planilla firmada" />
      </>}
    </div></div>}
  </div>
}
