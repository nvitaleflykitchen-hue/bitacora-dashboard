import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Clock, AlertTriangle, FileText, RefreshCw, ChevronDown, ChevronUp, ShieldCheck, Calendar, Award } from 'lucide-react'
import { useAuth } from '../lib/auth'
import {
  listPrivatePlans,
  getPrivatePlan,
  readPrivateDocument,
  addPrivateProgress,
  privatePlanDate,
  latestProgress,
  privatePlanDayStatus,
  summarizePrivatePlan,
} from '../lib/privatePlans'
import './PlanesPrivados.css'

const STATES = {
  pendiente: 'Pendiente',
  en_curso: 'En curso',
  bloqueado: 'Bloqueado',
  presentado: 'Presentado',
  validado: 'Validado',
}

const STATE_COLOR = {
  pendiente: 'var(--text-dim)',
  en_curso: '#60A5FA',
  bloqueado: '#FF5A5A',
  presentado: '#FACC15',
  validado: '#39FF14',
}

const TRANSFER_FRONTS = [
  { frente: 'Operación y clientes', etapaRef: 2 },
  { frente: 'Personas y equipo', etapaRef: 2 },
  { frente: 'Calidad e inocuidad', etapaRef: 2 },
  { frente: 'Instalaciones y equipos', etapaRef: 3 },
  { frente: 'Flota y transporte', etapaRef: 3 },
  { frente: 'Aprovisionamiento', etapaRef: 3 },
  { frente: 'Administración aeroportuaria', etapaRef: 4 },
  { frente: 'Gestión económica', etapaRef: 5 },
]

function ProgressForm({ item, planId, supervisor, onSaved }) {
  const initialState = item.latest?.estado && item.latest.estado !== 'validado' ? item.latest.estado : 'en_curso'
  const [form, setForm] = useState({
    estado: initialState,
    progreso: item.latest?.progreso ?? 0,
    detalle: '',
    evidencia: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (key, value) => setForm(previous => ({ ...previous, [key]: value }))

  const applyPreset = pct => {
    setForm(previous => ({
      ...previous,
      progreso: pct,
      estado: pct === 100
        ? (previous.estado === 'validado' && supervisor ? 'validado' : 'presentado')
        : pct > 0 && previous.estado === 'pendiente'
          ? 'en_curso'
          : previous.estado,
    }))
  }

  const submit = async event => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await addPrivateProgress(planId, item.id, form)
      setForm(previous => ({ ...previous, detalle: '', evidencia: '' }))
      await onSaved()
    } catch {
      setError('No se pudo registrar. Verificá tu acceso y los datos e intentá nuevamente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="private-plan-form">
      <div className="pp-presets" aria-label="Atajos de avance">
        <span>Avance rápido:</span>
        {[0, 25, 50, 75, 100].map(pct => (
          <button
            key={pct}
            type="button"
            disabled={busy}
            onClick={() => applyPreset(pct)}
            className={Number(form.progreso) === pct ? 'pp-preset active' : 'pp-preset'}
          >
            {pct === 100 ? '100% (Listo)' : `${pct}%`}
          </button>
        ))}
      </div>
      <div className="private-plan-fields">
        <label>
          Estado
          <select value={form.estado} disabled={busy} onChange={e => set('estado', e.target.value)}>
            {Object.entries(STATES)
              .filter(([key]) => supervisor || key !== 'validado')
              .map(([key, label]) => (
                <option key={key} value={key}>{label}</option>
              ))}
          </select>
        </label>
        <label>
          Avance informado (%)
          <input
            type="number"
            min="0"
            max="100"
            step="1"
            required
            value={form.progreso}
            disabled={busy}
            onChange={e => set('progreso', e.target.value)}
          />
        </label>
      </div>
      <label>
        Avance, bloqueo o devolución
        <textarea
          required
          maxLength={5000}
          rows={3}
          placeholder="Describí qué se completó, qué falta o si hay algún bloqueo…"
          value={form.detalle}
          disabled={busy}
          onChange={e => set('detalle', e.target.value)}
        />
      </label>
      <label>
        Evidencia o referencia verificable
        <textarea
          maxLength={5000}
          rows={2}
          placeholder="Link, ticket, documento o verificación en terreno…"
          required={form.estado === 'validado'}
          value={form.evidencia}
          disabled={busy}
          onChange={e => set('evidencia', e.target.value)}
        />
      </label>
      {form.estado === 'validado' && (
        <p className="pp-hint">Para validar, indicá 100 % de avance y la evidencia revisada.</p>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="btn-primary" disabled={busy}>
        {busy ? 'Guardando…' : 'Registrar avance'}
      </button>
    </form>
  )
}

function Item({ item, plan, updates, supervisor, currentDay, onSaved }) {
  const [open, setOpen] = useState(false)
  const history = updates.filter(row => row.entregable_id === item.id)
  const statusKey = item.latest?.estado || 'pendiente'
  const progress = Number(item.latest?.progreso) || 0
  const color = STATE_COLOR[statusKey] || 'var(--text-dim)'
  const overdue = item.dia_limite < currentDay && statusKey !== 'validado' && statusKey !== 'presentado'

  return (
    <article className={`private-plan-item${statusKey === 'validado' ? ' is-validated' : ''}${overdue ? ' is-overdue' : ''}`}>
      <button
        type="button"
        className="private-plan-item-heading"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      >
        <span className="pp-item-main">
          <span className="pp-item-title-row">
            <span className="pp-status-dot" style={{ background: color }} aria-hidden="true" />
            <strong>{item.titulo}</strong>
            {overdue && <span className="pp-pill pp-pill-danger">Vencido</span>}
          </span>
          <small>
            Objetivo: {privatePlanDate(plan.fecha_inicio, item.dia_limite)} · Día {item.dia_limite}
            {history.length > 0 ? ` · ${history.length} registro${history.length === 1 ? '' : 's'}` : ''}
          </small>
        </span>
        <span className="pp-item-right">
          <span className="pp-item-badge" style={{ color, borderColor: color }}>
            {STATES[statusKey] || 'Pendiente'} · {progress} %
          </span>
          <span className="pp-mini-bar" aria-hidden="true">
            <span style={{ width: `${progress}%`, background: color }} />
          </span>
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        </span>
      </button>
      {open && (
        <div className="private-plan-item-body">
          <ProgressForm item={item} planId={plan.id} supervisor={supervisor} onSaved={onSaved} />
          <h4>Historial de avances y devoluciones ({history.length})</h4>
          {!history.length && <p className="pp-muted">Todavía no hay avances registrados.</p>}
          {history.map(update => (
            <div key={update.id} className="private-plan-update">
              <div className="pp-update-head">
                <strong>{update.autor_nombre} · {STATES[update.estado]} · {update.progreso} %</strong>
                <small>{new Date(update.created_at).toLocaleString('es-AR')}</small>
              </div>
              <p>{update.detalle}</p>
              {update.evidencia && (
                <p className="pp-evidence"><strong>Evidencia: </strong>{update.evidencia}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </article>
  )
}

function downloadDocument(document) {
  const bytes = Uint8Array.from(atob(document.archivo_base64), c => c.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
  const link = window.document.createElement('a')
  link.href = url
  link.download = document.archivo_nombre || 'Plan.docx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function PlanesPrivados() {
  const { user } = useAuth()
  return user ? <PrivatePlansContent key={user.id} /> : null
}

function PrivatePlansContent() {
  const [plans, setPlans] = useState([])
  const [selected, setSelected] = useState(null)
  const selection = useRef(null)
  const [detail, setDetail] = useState(null)
  const [document, setDocument] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [activeStage, setActiveStage] = useState(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const request = useRef(0)
  const docRequest = useRef(0)

  const invalidateRequests = useCallback(() => {
    ++request.current
    ++docRequest.current
  }, [])

  const refresh = useCallback(async () => {
    const current = ++request.current
    ++docRequest.current
    setError('')
    setBusy(true)
    try {
      const rows = await listPrivatePlans()
      if (current !== request.current) return
      setPlans(rows)
      const target = rows.find(row => row.id === selection.current) || rows[0]
      if (!target) {
        setSelected(null)
        setDetail(null)
        setDocument(null)
        return
      }
      const data = await getPrivatePlan(target.id)
      if (current !== request.current) return
      selection.current = target.id
      setSelected(target.id)
      setDetail(data)
      setDocument(previous => (data.documents.some(row => row.id === previous?.id) ? previous : null))
    } catch {
      if (current === request.current) {
        setPlans([])
        setDetail(null)
        setDocument(null)
        setError('No se pudo consultar el plan privado. Verificá tu conexión o acceso.')
      }
    } finally {
      if (current === request.current) setBusy(false)
    }
  }, [])

  useEffect(() => {
    setDetail(null)
    setDocument(null)
    setPlans([])
    refresh()
    return invalidateRequests
  }, [refresh, invalidateRequests])

  useEffect(() => {
    const timer = setInterval(refresh, 60000)
    return () => clearInterval(timer)
  }, [refresh])

  const openDocument = async id => {
    const current = ++docRequest.current
    setDocument(null)
    try {
      const row = await readPrivateDocument(id, selected)
      if (current === docRequest.current) setDocument(row)
    } catch {
      if (current === docRequest.current) setError('No se pudo abrir el documento o ya no tenés acceso.')
    }
  }

  const plan = plans.find(row => row.id === selected)
  const items = useMemo(
    () => (detail ? latestProgress(detail.items, detail.updates) : []),
    [detail]
  )
  const dayStatus = useMemo(
    () => (plan ? privatePlanDayStatus(plan.fecha_inicio, plan.duracion_dias) : null),
    [plan]
  )
  const summary = useMemo(
    () => (plan ? summarizePrivatePlan(items, plan.etapas || []) : null),
    [items, plan]
  )

  const currentStageNumber = useMemo(() => {
    if (!plan?.etapas?.length || !dayStatus) return 1
    const found = plan.etapas.find(s => dayStatus.currentDay >= s.desde && dayStatus.currentDay <= s.hasta)
    return found ? found.numero : plan.etapas[0].numero
  }, [plan, dayStatus])

  const selectedStage = activeStage ?? currentStageNumber

  const stageObj = plan?.etapas?.find(s => s.numero === selectedStage) || null
  const isMendoza = Boolean(plan && /mendoza|misi[oó]n/i.test(`${plan.titulo} ${plan.objetivo}`))
  const isSupervisor = detail?.member?.acceso === 'supervisor'

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter(item => {
      if (selectedStage !== 'all' && item.etapa !== selectedStage) return false
      const st = item.latest?.estado || 'pendiente'
      if (statusFilter && st !== statusFilter) return false
      if (q && !String(item.titulo || '').toLowerCase().includes(q)) return false
      return true
    })
  }, [items, selectedStage, statusFilter, search])

  const recentUpdates = useMemo(() => {
    if (!detail?.updates?.length) return []
    const titleById = new Map(items.map(i => [i.id, i.titulo]))
    return detail.updates.slice(0, 6).map(u => ({
      ...u,
      entregableTitulo: titleById.get(u.entregable_id) || 'Entregable',
    }))
  }, [detail, items])

  const trainingCount = summary ? summary.byStage.filter(s => s.hasTrainingDone).length : 0
  const blockedCount = summary?.counts?.bloqueado || 0
  const overdueCount = dayStatus
    ? items.filter(i => i.dia_limite < dayStatus.currentDay && !['validado', 'presentado'].includes(i.latest?.estado)).length
    : 0

  return (
    <section className="private-plans">
      <header className="private-plan-header">
        <div>
          <div className="pp-eyebrow">
            <span>Planes privados</span>
            {detail?.member && (
              <span className="pp-role-badge">
                {isSupervisor ? 'Supervisor' : 'Participante'}
              </span>
            )}
          </div>
          <h1>{plan ? plan.titulo : 'Planes privados'}</h1>
          <p className="pp-subtitle">
            {plan
              ? `Inicio: ${privatePlanDate(plan.fecha_inicio, 1)} · Cierre previsto: ${privatePlanDate(plan.fecha_inicio, plan.duracion_dias)} · Seguimiento compartido únicamente con cuentas autorizadas.`
              : 'Seguimiento compartido únicamente con las cuentas autorizadas.'}
          </p>
        </div>
        <div className="pp-header-actions">
          {plans.length > 1 && (
            <label className="pp-plan-select">
              <span className="sr-only">Plan</span>
              <select
                aria-label="Plan"
                value={selected || ''}
                onChange={e => {
                  setDetail(null)
                  setDocument(null)
                  setActiveStage(null)
                  selection.current = e.target.value
                  setSelected(e.target.value)
                  refresh()
                }}
              >
                {plans.map(row => (
                  <option key={row.id} value={row.id}>{row.titulo}</option>
                ))}
              </select>
            </label>
          )}
          <button type="button" className="btn-ghost" onClick={refresh} disabled={busy}>
            <RefreshCw size={13} /> Actualizar
          </button>
        </div>
      </header>

      {error && <p role="alert">{error}</p>}
      {busy && !detail && <p role="status">Cargando planes…</p>}
      {!busy && !error && !plans.length && <p>No tenés planes privados asignados.</p>}

      {plan && detail && dayStatus && summary && (
        <>
          {/* Dashboard de 4 tarjetas KPI */}
          <div className="pp-kpis" role="region" aria-label="Tablero de avance del plan">
            <article className="pp-kpi-card pp-kpi-phosphor">
              <div className="pp-kpi-label"><Clock size={13} /> CUENTA REGRESIVA</div>
              <div className="pp-kpi-big">
                DÍA {String(dayStatus.currentDay).padStart(2, '0')} <span>/ {dayStatus.totalDays}</span>
              </div>
              <p className="pp-kpi-sub">
                {dayStatus.remainingDays > 0
                  ? `Faltan ${dayStatus.remainingDays} días para consolidación`
                  : 'Horizonte de consolidación alcanzado'}
              </p>
              <div className="pp-progress-track">
                <div style={{ width: `${dayStatus.elapsedPct}%`, background: 'var(--phosphor)' }} />
              </div>
              <small>
                {dayStatus.daysTo90 > 0 ? `Hito Día 90: faltan ${dayStatus.daysTo90}d · ` : 'Hito Día 90 alcanzado · '}
                Fin: {privatePlanDate(plan.fecha_inicio, plan.duracion_dias)}
              </small>
            </article>

            <article className="pp-kpi-card pp-kpi-blue">
              <div className="pp-kpi-label"><CheckCircle2 size={13} /> AVANCE GLOBAL</div>
              <div className="pp-metric-row">
                <span>Declarado</span>
                <strong>{summary.declaredPct}%</strong>
              </div>
              <div className="pp-progress-track">
                <div style={{ width: `${summary.declaredPct}%`, background: '#60A5FA' }} />
              </div>
              <div className="pp-metric-row" style={{ marginTop: 8 }}>
                <span>Validado (Supervisores)</span>
                <strong style={{ color: 'var(--phosphor)' }}>{summary.validatedPct}%</strong>
              </div>
              <div className="pp-progress-track">
                <div style={{ width: `${summary.validatedPct}%`, background: 'var(--phosphor)' }} />
              </div>
              <small>
                <strong>{summary.validatedCount} de {summary.total} entregables validados</strong>
              </small>
            </article>

            <article className="pp-kpi-card pp-kpi-warn">
              <div className="pp-kpi-label"><AlertTriangle size={13} /> ESTADO Y RIESGOS</div>
              <div className="pp-kpi-stats">
                <span>En curso: <strong>{summary.counts.en_curso}</strong></span>
                <span>Presentados: <strong style={{ color: '#FACC15' }}>{summary.counts.presentado}</strong></span>
                <span>Bloqueados: <strong style={{ color: blockedCount ? '#FF5A5A' : 'inherit' }}>{blockedCount}</strong></span>
                <span>Vencidos: <strong style={{ color: overdueCount ? '#FF5A5A' : 'inherit' }}>{overdueCount}</strong></span>
              </div>
              <small>
                Revisión semanal de avances y bloqueos · Controles obligatorios: 100% exigido
              </small>
            </article>

            <article className="pp-kpi-card pp-kpi-gold">
              <div className="pp-kpi-label"><Award size={13} /> RITMO Y FORMACIÓN</div>
              <div className="pp-kpi-big" style={{ fontSize: '1.35rem' }}>
                {trainingCount} <span>/ {plan.etapas.length} Etapas</span>
              </div>
              <p className="pp-kpi-sub">1 acción formativa / mes obligatoria</p>
              <small>
                {stageObj ? `Actual: ${stageObj.formacion}` : 'Devolución mensual con Coordinación y RR. HH.'}
              </small>
            </article>
          </div>

          {/* Barra de Documentos de referencia */}
          <div className="pp-docs-bar">
            <span className="pp-docs-label"><FileText size={13} /> Documentos del plan:</span>
            <div className="private-plan-documents">
              {detail.documents.map(row => (
                <button
                  type="button"
                  className={document?.id === row.id ? 'btn-primary' : 'btn-ghost'}
                  key={row.id}
                  onClick={() => (document?.id === row.id ? setDocument(null) : openDocument(row.id))}
                >
                  {row.titulo}{row.audiencia === 'supervisores' ? ' · Supervisores' : ''}
                </button>
              ))}
            </div>
          </div>

          {document && (
            <article className="private-plan-document">
              <header>
                <h3>{document.titulo}</h3>
                <div className="pp-doc-actions">
                  {document.archivo_base64 && (
                    <button type="button" className="btn-ghost" onClick={() => downloadDocument(document)}>
                      Descargar original
                    </button>
                  )}
                  <button type="button" className="btn-ghost" onClick={() => setDocument(null)}>
                    Cerrar documento
                  </button>
                </div>
              </header>
              <div>{document.contenido}</div>
            </article>
          )}

          {/* Selector interactivo de Etapas (180 días) */}
          <div className="pp-stages-wrap">
            <div className="pp-stages-head">
              <h2>AVANCE POR ETAPAS ({plan.duracion_dias} DÍAS)</h2>
              <button
                type="button"
                className={selectedStage === 'all' ? 'btn-primary' : 'btn-ghost'}
                onClick={() => setActiveStage(selectedStage === 'all' ? currentStageNumber : 'all')}
              >
                {selectedStage === 'all' ? 'Ver etapa seleccionada' : `Ver los ${items.length} entregables`}
              </button>
            </div>
            <div className="pp-stages-grid" role="tablist" aria-label="Etapas del plan">
              {plan.etapas.map(stage => {
                const stStats = summary.byStage.find(s => s.numero === stage.numero) || { declaredPct: 0, validated: 0, total: 0 }
                const isSelected = selectedStage === stage.numero
                const isCurrent = currentStageNumber === stage.numero
                return (
                  <button
                    key={stage.numero}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`pp-stage-tab${isSelected ? ' active' : ''}`}
                    onClick={() => setActiveStage(stage.numero)}
                  >
                    <div className="pp-stage-tab-top">
                      <strong>E{stage.numero}: {stage.titulo}</strong>
                      <span>{stStats.declaredPct}%</span>
                    </div>
                    <small>
                      Días {stage.desde}–{stage.hasta}
                      {isCurrent && <em className="pp-active-pill"> · ACTIVA</em>}
                    </small>
                    <div className="pp-progress-track" style={{ marginTop: 6 }}>
                      <div style={{ width: `${stStats.declaredPct}%`, background: isSelected ? 'var(--phosphor)' : '#60A5FA' }} />
                    </div>
                    <small>{stStats.validated}/{stStats.total} validados</small>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Espacio de trabajo en 2 columnas */}
          <div className="pp-workspace">
            <section className="private-plan-stage pp-main-col">
              {stageObj ? (
                <div className="pp-stage-intro">
                  <div>
                    <h3>Etapa {stageObj.numero}: {stageObj.titulo}</h3>
                    <p className="pp-stage-dates">
                      <Calendar size={13} /> Días {stageObj.desde}–{stageObj.hasta} · {privatePlanDate(plan.fecha_inicio, stageObj.desde)} al {privatePlanDate(plan.fecha_inicio, stageObj.hasta)}
                    </p>
                  </div>
                  <p>{stageObj.objetivo}</p>
                  <p className="pp-training-line"><strong>Formación: </strong>{stageObj.formacion}</p>
                </div>
              ) : (
                <div className="pp-stage-intro">
                  <h3>Todos los entregables ({items.length})</h3>
                  <p>{plan.objetivo}</p>
                </div>
              )}

              <div className="pp-filter-bar">
                <input
                  type="search"
                  aria-label="Buscar entregable"
                  placeholder="Buscar entregable…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
                <div className="pp-filter-chips">
                  {[['', 'Todos'], ...Object.entries(STATES)].map(([key, label]) => (
                    <button
                      key={key || 'all'}
                      type="button"
                      className={statusFilter === key ? 'pp-chip active' : 'pp-chip'}
                      onClick={() => setStatusFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <p className="pp-muted" style={{ padding: '1rem 0' }}>
                  No hay entregables para los filtros elegidos.
                </p>
              ) : (
                filteredItems.map(item => (
                  <Item
                    key={item.id}
                    item={item}
                    plan={plan}
                    updates={detail.updates}
                    supervisor={isSupervisor}
                    currentDay={dayStatus.currentDay}
                    onSaved={refresh}
                  />
                ))
              )}
            </section>

            <aside className="pp-side-col">
              {isMendoza && (
                <section className="pp-side-card">
                  <div className="pp-side-head">
                    <ShieldCheck size={15} style={{ color: 'var(--phosphor)' }} />
                    <h3>MATRIZ DE TRANSFERENCIA MARIANA → OSCAR</h3>
                  </div>
                  <p className="pp-muted">
                    Regla: Sin transferencia formal firmada, Mariana conserva la responsabilidad.
                  </p>
                  <div className="pp-transfer-list">
                    {TRANSFER_FRONTS.map(row => {
                      const st = summary.byStage.find(s => s.numero === row.etapaRef)
                      const statusText = st && st.validated === st.total && st.total > 0
                        ? 'Listo para validar'
                        : st && st.declaredPct > 0
                          ? `En transición (${st.declaredPct}%)`
                          : 'A cargo de Mariana'
                      return (
                        <div key={row.frente} className="pp-transfer-row">
                          <span>{row.frente}</span>
                          <span className="pp-transfer-pill">{statusText}</span>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              <section className="pp-side-card">
                <div className="pp-side-head">
                  <Clock size={15} style={{ color: '#60A5FA' }} />
                  <h3>ÚLTIMOS MOVIMIENTOS</h3>
                </div>
                {recentUpdates.length === 0 ? (
                  <p className="pp-muted">Todavía no se registraron avances ni devoluciones.</p>
                ) : (
                  <div className="pp-activity-list">
                    {recentUpdates.map(u => (
                      <div key={u.id} className="pp-activity-item">
                        <div className="pp-activity-top">
                          <strong>{u.entregableTitulo}</strong>
                          <span style={{ color: STATE_COLOR[u.estado] || 'var(--text-dim)' }}>
                            {STATES[u.estado]} · {u.progreso}%
                          </span>
                        </div>
                        <small>{u.autor_nombre} · {new Date(u.created_at).toLocaleString('es-AR')}</small>
                        <p>{u.detalle}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </aside>
          </div>
        </>
      )}
    </section>
  )
}
