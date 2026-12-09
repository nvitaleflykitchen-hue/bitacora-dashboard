import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Calendar,
  Award,
  Camera,
  Upload,
  Sparkles,
  GraduationCap,
  ExternalLink,
  X,
} from 'lucide-react'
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
  listPlanTrainings,
  uploadPrivateEvidenceFile,
  computePlanAchievements,
  listPrivateDailyReports,
  addPrivateDailyReport,
} from '../lib/privatePlans'
import { getMendozaPill } from '../lib/mendozaPills'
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

function renderEvidence(text) {
  const value = String(text || '').trim()
  if (!value) return null
  const urlMatch = value.match(/https?:\/\/[^\s)]+/g)
  if (!urlMatch) return <p className="pp-evidence"><strong>Evidencia: </strong>{value}</p>
  const firstUrl = urlMatch[0]
  const isImage = /\.(png|jpe?g|webp|gif)(\?|$)/i.test(firstUrl)
  return (
    <div className="pp-evidence-box">
      <p className="pp-evidence"><strong>Evidencia: </strong>{value}</p>
      <div className="pp-evidence-links">
        {urlMatch.map(url => (
          <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="pp-evidence-link">
            <ExternalLink size={12} /> Abrir archivo / enlace
          </a>
        ))}
      </div>
      {isImage && (
        <a href={firstUrl} target="_blank" rel="noopener noreferrer" className="pp-evidence-thumb">
          <img src={firstUrl} alt="Evidencia adjunta" loading="lazy" />
        </a>
      )}
    </div>
  )
}

function ProgressForm({ item, planId, supervisor, prefill, onSaved }) {
  const initialState = item.latest?.estado && item.latest.estado !== 'validado' ? item.latest.estado : 'en_curso'
  const [form, setForm] = useState({
    estado: initialState,
    progreso: item.latest?.progreso ?? 0,
    detalle: '',
    evidencia: '',
  })
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const photoInputRef = useRef(null)
  const docInputRef = useRef(null)
  const set = (key, value) => setForm(previous => ({ ...previous, [key]: value }))

  useEffect(() => {
    if (!prefill || prefill.itemId !== item.id) return
    setForm(previous => ({
      ...previous,
      estado: supervisor ? 'validado' : 'presentado',
      progreso: 100,
      detalle: prefill.detalle || previous.detalle,
      evidencia: prefill.evidencia || previous.evidencia,
    }))
  }, [prefill, item.id, supervisor])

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

  const handleFileUpload = async event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const uploaded = await uploadPrivateEvidenceFile(planId, item.id, file)
      setForm(previous => ({
        ...previous,
        evidencia: previous.evidencia
          ? `${previous.evidencia}\n${uploaded.name}: ${uploaded.url}`
          : `${uploaded.name}: ${uploaded.url}`,
      }))
    } catch (err) {
      setError(err?.message || 'No se pudo subir el archivo. Podés pegar un enlace directo en Evidencia.')
    } finally {
      setUploading(false)
    }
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
            disabled={busy || uploading}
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
      <div className="pp-upload-row">
        <span>Adjuntar foto o documento:</span>
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={handleFileUpload}
        />
        <input
          ref={docInputRef}
          type="file"
          accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,image/*"
          className="sr-only"
          onChange={handleFileUpload}
        />
        <button
          type="button"
          className="btn-ghost"
          disabled={busy || uploading}
          onClick={() => photoInputRef.current?.click()}
        >
          <Camera size={13} /> {uploading ? 'Subiendo…' : 'Subir foto'}
        </button>
        <button
          type="button"
          className="btn-ghost"
          disabled={busy || uploading}
          onClick={() => docInputRef.current?.click()}
        >
          <Upload size={13} /> {uploading ? 'Subiendo…' : 'Subir documento'}
        </button>
      </div>
      <label>
        Evidencia o referencia verificable
        <textarea
          maxLength={5000}
          rows={2}
          placeholder="Link, foto/documento subido, ticket o verificación en terreno…"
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
      <button className="btn-primary" disabled={busy || uploading}>
        {busy ? 'Guardando…' : 'Registrar avance'}
      </button>
    </form>
  )
}

function Item({ item, plan, updates, supervisor, currentDay, prefill, forceOpen, onSaved }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (forceOpen) setOpen(true)
  }, [forceOpen])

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
          <ProgressForm item={item} planId={plan.id} supervisor={supervisor} prefill={prefill} onSaved={onSaved} />
          <h4>Historial de avances y devoluciones ({history.length})</h4>
          {!history.length && <p className="pp-muted">Todavía no hay avances registrados.</p>}
          {history.map(update => (
            <div key={update.id} className="private-plan-update">
              <div className="pp-update-head">
                <strong>{update.autor_nombre} · {STATES[update.estado]} · {update.progreso} %</strong>
                <small>{new Date(update.created_at).toLocaleString('es-AR')}</small>
              </div>
              <p>{update.detalle}</p>
              {update.evidencia && renderEvidence(update.evidencia)}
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

const DAILY_STATUS = {
  normal: { label: 'Normal', color: '#39FF14' },
  desvio: { label: 'Con desvíos', color: '#FACC15' },
  critico: { label: 'Crítico', color: '#FF5A5A' },
}

function DailyPrivateReportCard({ planId, memberName, reports = [], onSaved }) {
  const [open, setOpen] = useState(false)
  const [estadoDia, setEstadoDia] = useState('normal')
  const [resumen, setResumen] = useState('')
  const [bloqueos, setBloqueos] = useState('')
  const [evidencia, setEvidencia] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef(null)

  const handleUpload = async e => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const uploaded = await uploadPrivateEvidenceFile(planId, 'reporte-diario', file)
      setEvidencia(prev => (prev.trim() ? `${prev.trim()}\n${uploaded.url}` : uploaded.url))
    } catch {
      setError('No se pudo subir el archivo. Verificá tu conexión e intentá de nuevo.')
    } finally {
      setUploading(false)
    }
  }

  const submit = async e => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await addPrivateDailyReport(planId, {
        autor_nombre: memberName,
        estado_dia: estadoDia,
        resumen,
        bloqueos,
        evidencia,
      })
      setResumen('')
      setBloqueos('')
      setEvidencia('')
      setEstadoDia('normal')
      setOpen(false)
      onSaved()
    } catch (err) {
      setError(err?.message || 'No se pudo guardar el reporte diario.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="pp-side-card">
      <div className="pp-side-head" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <FileText size={15} style={{ color: 'var(--phosphor)' }} />
          <h3>REPORTE DIARIO PRIVADO</h3>
        </div>
        <button type="button" className="btn-ghost" onClick={() => setOpen(v => !v)}>
          {open ? 'Cerrar' : '+ Nuevo reporte'}
        </button>
      </div>
      <p className="pp-muted" style={{ marginBottom: 8 }}>
        Solo visible para Oscar y los supervisores del plan.
      </p>

      {open && (
        <form onSubmit={submit} className="private-plan-form" style={{ marginBottom: 12 }}>
          <label>
            Estado del día
            <select value={estadoDia} disabled={busy} onChange={e => setEstadoDia(e.target.value)}>
              <option value="normal">Normal</option>
              <option value="desvio">Con desvíos</option>
              <option value="critico">Crítico</option>
            </select>
          </label>
          <label>
            Novedades y resumen del día
            <textarea
              required
              rows={3}
              maxLength={4000}
              placeholder="Qué se resolvió hoy, clima del equipo, temas clave..."
              value={resumen}
              disabled={busy}
              onChange={e => setResumen(e.target.value)}
            />
          </label>
          <label>
            Bloqueos o apoyo necesario (opcional)
            <input
              maxLength={1000}
              placeholder="Ej: falta definir reemplazo / insumo pendiente"
              value={bloqueos}
              disabled={busy}
              onChange={e => setBloqueos(e.target.value)}
            />
          </label>
          <div className="pp-upload-row">
            <input ref={fileRef} type="file" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt" className="sr-only" onChange={handleUpload} />
            <button type="button" className="btn-ghost" disabled={busy || uploading} onClick={() => fileRef.current?.click()}>
              <Upload size={13} /> {uploading ? 'Subiendo…' : 'Adjuntar foto/archivo'}
            </button>
            <button type="submit" className="btn-primary" disabled={busy || uploading}>
              {busy ? 'Guardando…' : 'Guardar reporte'}
            </button>
          </div>
          {evidencia && <small className="pp-muted">Adjunto listo: {evidencia}</small>}
          {error && <p role="alert" style={{ color: '#FF5A5A', fontSize: '.75rem' }}>{error}</p>}
        </form>
      )}

      {reports.length === 0 ? (
        <p className="pp-muted">Todavía no se cargaron reportes diarios privados.</p>
      ) : (
        <div className="pp-activity-list">
          {reports.slice(0, 10).map(r => {
            const st = DAILY_STATUS[r.estado_dia] || DAILY_STATUS.normal
            return (
              <div key={r.id} className="pp-activity-item">
                <div className="pp-activity-top">
                  <strong>{r.fecha_reporte}</strong>
                  <span style={{ color: st.color }}>{st.label}</span>
                </div>
                <small>{r.autor_nombre || 'Miembro del plan'} · {new Date(r.created_at).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</small>
                <p>{r.resumen}</p>
                {r.bloqueos && <p className="pp-muted"><strong>Bloqueo:</strong> {r.bloqueos}</p>}
                {r.evidencia && renderEvidence(r.evidencia)}
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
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
  const [trainings, setTrainings] = useState([])
  const [dailyReports, setDailyReports] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [activeStage, setActiveStage] = useState(null)
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [pillDayOffset, setPillDayOffset] = useState(0)
  const [prefill, setPrefill] = useState(null)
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
        setTrainings([])
        return
      }
      const isMdz = /mendoza|misi[oó]n/i.test(`${target.titulo} ${target.objetivo}`)
      const [data, trainingRows, reportRows] = await Promise.all([
        getPrivatePlan(target.id),
        listPlanTrainings(target.fecha_inicio, isMdz ? 'mendoza' : ''),
        listPrivateDailyReports(target.id),
      ])
      if (current !== request.current) return
      selection.current = target.id
      setSelected(target.id)
      setDetail(data)
      setTrainings(trainingRows || [])
      setDailyReports(reportRows || [])
      setDocument(previous => (data.documents.some(row => row.id === previous?.id) ? previous : null))
    } catch {
      if (current === request.current) {
        setPlans([])
        setDetail(null)
        setDocument(null)
        setTrainings([])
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
    setTrainings([])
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
  const achievements = useMemo(
    () => (summary ? computePlanAchievements(summary, items, detail?.updates || []) : []),
    [summary, items, detail]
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

  const completedTrainings = trainings.filter(t => t.estado === 'realizada').length
  const trainingCount = Math.max(
    summary ? summary.byStage.filter(s => s.hasTrainingDone).length : 0,
    completedTrainings
  )
  const blockedCount = summary?.counts?.bloqueado || 0
  const overdueCount = dayStatus
    ? items.filter(i => i.dia_limite < dayStatus.currentDay && !['validado', 'presentado'].includes(i.latest?.estado)).length
    : 0

  const shownPillDay = dayStatus
    ? Math.min(180, Math.max(1, dayStatus.currentDay + pillDayOffset))
    : 1
  const dailyPill = isMendoza ? getMendozaPill(shownPillDay) : ''

  const linkTrainingToItem = training => {
    const targetItem =
      items.find(i => i.etapa === selectedStage && /capacitaci[oó]n|formaci[oó]n/i.test(i.titulo || '')) ||
      items.find(i => /capacitaci[oó]n|formaci[oó]n/i.test(i.titulo || ''))
    if (!targetItem) return
    setActiveStage(targetItem.etapa)
    setStatusFilter('')
    setPrefill({
      itemId: targetItem.id,
      nonce: Date.now(),
      detalle: `Capacitación vinculada desde T+D: "${training.titulo}" (${training.fecha}), dictada por ${training.instructor_nombre || 'instructor designado'}.`,
      evidencia: `Módulo Capacitaciones · ${training.titulo} · ${training.fecha} · Estado: ${training.estado || 'registrada'}`,
    })
  }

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
                  setPillDayOffset(0)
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
          {/* Píldora diaria de conducción + estímulo */}
          {dailyPill && (
            <section className="pp-pill-banner" aria-label="Píldora diaria de conducción">
              <div className="pp-pill-content">
                <div className="pp-pill-badge">
                  <Sparkles size={14} />
                  <strong>PÍLDORA DE CONDUCCIÓN · DÍA {shownPillDay}</strong>
                  {shownPillDay === dayStatus.currentDay && <span className="pp-pill-today">HOY</span>}
                </div>
                <p className="pp-pill-quote">“{dailyPill}”</p>
              </div>
              <div className="pp-pill-nav">
                <button
                  type="button"
                  className="btn-ghost"
                  aria-label="Día anterior"
                  disabled={shownPillDay <= 1}
                  onClick={() => setPillDayOffset(o => o - 1)}
                >
                  <ChevronLeft size={14} />
                </button>
                {pillDayOffset !== 0 && (
                  <button type="button" className="btn-ghost" onClick={() => setPillDayOffset(0)}>
                    Hoy
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ghost"
                  aria-label="Día siguiente"
                  disabled={shownPillDay >= 180}
                  onClick={() => setPillDayOffset(o => o + 1)}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </section>
          )}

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
              <div className="pp-kpi-label"><AlertTriangle size={13} /> AUTOGESTIÓN Y LOGROS</div>
              <div className="pp-achievements">
                {achievements.map(a => (
                  <span key={a.id} className={`pp-ach${a.done ? ' done' : ''}`} title={a.detail}>
                    {a.done ? '✓' : '○'} {a.label}
                  </span>
                ))}
              </div>
              <small>
                En curso: {summary.counts.en_curso} · Presentados: {summary.counts.presentado} · Bloqueados: {blockedCount} · Vencidos: {overdueCount}
              </small>
            </article>

            <article className="pp-kpi-card pp-kpi-gold">
              <div className="pp-kpi-label"><Award size={13} /> RITMO Y FORMACIÓN</div>
              <div className="pp-kpi-big" style={{ fontSize: '1.35rem' }}>
                {trainingCount} <span>/ {plan.etapas.length} Meses</span>
              </div>
              <p className="pp-kpi-sub">
                {trainings.length > 0
                  ? `${trainings.length} capacitación(es) en T+D (${completedTrainings} realizadas)`
                  : '1 acción formativa / mes obligatoria'}
              </p>
              <small>
                {stageObj ? `Actual: ${stageObj.formacion}` : 'Devolución mensual con Coordinación y RR. HH.'}
              </small>
            </article>
          </div>

          {/* Barra de Documentos de referencia (abren en modal para no tapar el tablero) */}
          <div className="pp-docs-bar">
            <span className="pp-docs-label"><FileText size={13} /> Documentos del plan:</span>
            <div className="private-plan-documents">
              {detail.documents.map(row => (
                <button
                  type="button"
                  className={document?.id === row.id ? 'btn-primary' : 'btn-ghost'}
                  key={row.id}
                  onClick={() => openDocument(row.id)}
                >
                  {row.titulo}{row.audiencia === 'supervisores' ? ' · Supervisores' : ''}
                </button>
              ))}
            </div>
          </div>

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
                    prefill={prefill}
                    forceOpen={prefill?.itemId === item.id ? prefill.nonce : 0}
                    onSaved={refresh}
                  />
                ))
              )}
            </section>

            <aside className="pp-side-col">
              {/* Cruce automático con Capacitaciones (T+D) */}
              <section className="pp-side-card">
                <div className="pp-side-head">
                  <GraduationCap size={15} style={{ color: '#facc15' }} />
                  <h3>CAPACITACIONES (T+D)</h3>
                </div>
                <p className="pp-muted">
                  Cursos registrados en Capacitaciones desde el inicio del plan. Podés vincularlos directo al entregable de formación.
                </p>
                {trainings.length === 0 ? (
                  <p className="pp-muted" style={{ marginTop: 8 }}>
                    Sin capacitaciones registradas desde {privatePlanDate(plan.fecha_inicio, 1)}.
                  </p>
                ) : (
                  <div className="pp-training-list">
                    {trainings.slice(0, 5).map(t => (
                      <div key={t.id} className="pp-training-item">
                        <div className="pp-activity-top">
                          <strong>{t.titulo}</strong>
                          <span className="pp-transfer-pill">{t.estado || 'registrada'}</span>
                        </div>
                        <small>{t.fecha} · {t.instructor_nombre || 'Sin instructor'}{t.sedes?.nombre ? ` · ${t.sedes.nombre}` : ''}</small>
                        <button
                          type="button"
                          className="btn-ghost pp-link-btn"
                          onClick={() => linkTrainingToItem(t)}
                        >
                          Vincular al entregable de formación
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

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

              <DailyPrivateReportCard
                planId={plan.id}
                memberName={detail.member?.nombre_visible || ''}
                reports={dailyReports}
                onSaved={refresh}
              />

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

      {/* Modal limpio para leer/descargar documentos sin ocultar el tablero */}
      {document && (
        <div className="modal-overlay" onClick={() => setDocument(null)}>
          <article
            role="dialog"
            aria-modal="true"
            aria-label={document.titulo}
            className="private-plan-document pp-doc-modal"
            onClick={e => e.stopPropagation()}
          >
            <header>
              <h3>{document.titulo}</h3>
              <div className="pp-doc-actions">
                {document.archivo_base64 && (
                  <button type="button" className="btn-ghost" onClick={() => downloadDocument(document)}>
                    Descargar original
                  </button>
                )}
                <button type="button" className="btn-ghost" onClick={() => setDocument(null)}>
                  <X size={14} /> Cerrar documento
                </button>
              </div>
            </header>
            <div className="pp-doc-body">{document.contenido}</div>
          </article>
        </div>
      )}
    </section>
  )
}
