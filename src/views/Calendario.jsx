import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  format,
  addMonths,
  subMonths,
  addWeeks,
  subWeeks,
  startOfWeek,
  endOfWeek,
  getYear,
  getMonth,
  startOfMonth,
} from 'date-fns'
import { es } from 'date-fns/locale'
import { getCumplimientoCalendario, getEventosCalendario } from '../lib/queries'
import RegistroModal from '../components/RegistroModal'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  RefreshCw,
  Search,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react'

const DIAS_SEMANA = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM']

const CATEGORIAS = [
  { id: 'mantenimiento', label: 'Mantenimiento', color: '#38bdf8', target: 'mantenimiento' },
  { id: 'tareas',        label: 'Tareas',        color: '#34d399', target: 'bandeja' },
  { id: 'calidad',       label: 'Calidad / CAPA',color: '#a78bfa', target: 'calidad' },
  { id: 'compras',       label: 'Compras',       color: '#fb7185', target: 'compras' },
  { id: 'vencimientos',  label: 'Vencimientos',  color: '#ff4d4f', target: 'flota' },
  { id: 'rrhh',          label: 'RRHH',          color: '#e879f9', target: 'equipo' },
]

const CAT_META = Object.fromEntries(CATEGORIAS.map(c => [c.id, c]))

export default function Calendario({ onNavigate }) {
  const [fecha, setFecha] = useState(() => new Date())
  const [vista, setVista] = useState('mes') // 'mes' | 'semana' | 'agenda'
  const [dias, setDias] = useState([])
  const [loading, setLoading] = useState(true)
  const [diaSeleccionado, setDiaSeleccionado] = useState(() => new Date())
  const [eventosMnt, setEventosMnt] = useState({})
  const [selRegistro, setSelRegistro] = useState(null)
  const [catFiltro, setCatFiltro] = useState('')
  const [busqueda, setBusqueda] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [data, mntEvt] = await Promise.all([
        getCumplimientoCalendario(getYear(fecha), getMonth(fecha) + 1),
        getEventosCalendario(getYear(fecha), getMonth(fecha) + 1),
      ])
      setDias(data || [])
      setEventosMnt(mntEvt || {})
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [fecha])

  useEffect(() => {
    load()
  }, [load])

  const hoyStr = format(new Date(), 'yyyy-MM-dd')
  const primerDia = startOfMonth(fecha)
  const offset = (primerDia.getDay() + 6) % 7

  const filterEvents = useCallback(
    list => {
      const q = busqueda.trim().toLowerCase()
      return (list || []).filter(ev => {
        if (catFiltro && ev.categoria !== catFiltro) return false
        if (q) {
          const text = `${ev.label || ''} ${ev.sub || ''} ${ev.categoria || ''}`.toLowerCase()
          if (!text.includes(q)) return false
        }
        return true
      })
    },
    [catFiltro, busqueda]
  )

  const categoryCounts = useMemo(() => {
    const counts = { total: 0 }
    for (const c of CATEGORIAS) counts[c.id] = 0
    Object.values(eventosMnt).forEach(list => {
      for (const ev of list || []) {
        counts.total += 1
        if (counts[ev.categoria] !== undefined) counts[ev.categoria] += 1
      }
    })
    return counts
  }, [eventosMnt])

  const diasVisibles = useMemo(() => {
    if (vista !== 'semana') return dias
    const ref = diaSeleccionado && getMonth(diaSeleccionado) === getMonth(fecha) && getYear(diaSeleccionado) === getYear(fecha)
      ? diaSeleccionado
      : fecha
    const ini = format(startOfWeek(ref, { weekStartsOn: 1 }), 'yyyy-MM-dd')
    const fin = format(endOfWeek(ref, { weekStartsOn: 1 }), 'yyyy-MM-dd')
    return dias.filter(d => d.diaStr >= ini && d.diaStr <= fin)
  }, [dias, vista, diaSeleccionado, fecha])

  const agendaDays = useMemo(() => {
    return dias
      .map(d => ({
        ...d,
        events: filterEvents(eventosMnt[d.diaStr]),
      }))
      .filter(d => d.events.length > 0 || d.tieneEscalamiento || d.tieneTareaVencida || d.diaStr === hoyStr)
  }, [dias, eventosMnt, filterEvents, hoyStr])

  const diaSelStr = diaSeleccionado ? format(diaSeleccionado, 'yyyy-MM-dd') : null
  const diaActual = diaSelStr ? dias.find(d => d.diaStr === diaSelStr) : null
  const eventosDiaSel = diaSelStr ? filterEvents(eventosMnt[diaSelStr]) : []

  const colorEstado = estado => {
    if (estado === 'todas') return 'var(--phosphor)'
    if (estado === 'algunas') return 'var(--warn)'
    if (estado === 'ninguna') return 'var(--alert)'
    return 'var(--surface2)'
  }

  const irHoy = () => {
    const hoy = new Date()
    setFecha(hoy)
    setDiaSeleccionado(hoy)
  }

  const stepPeriod = dir => {
    if (vista === 'semana') {
      const base = diaSeleccionado || fecha
      const next = dir > 0 ? addWeeks(base, 1) : subWeeks(base, 1)
      setDiaSeleccionado(next)
      setFecha(next)
    } else {
      setFecha(f => (dir > 0 ? addMonths(f, 1) : subMonths(f, 1)))
    }
  }

  return (
    <div className="flex-1 overflow-y-auto p-3 md:p-5 fade-in">
      {/* Barra superior unificada */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h1 className="font-title font-bold text-lg" style={{ color: 'var(--text)', margin: 0 }}>
            Calendario operativo unificado
          </h1>
          <p className="font-metric text-xs" style={{ color: 'var(--text-dim)', marginTop: 2 }}>
            {categoryCounts.total} eventos y vencimientos en {format(fecha, 'MMMM yyyy', { locale: es })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector de vista */}
          <div className="flex items-center rounded overflow-hidden" style={{ border: '1px solid var(--line)', background: 'var(--surface)' }} role="group" aria-label="Vista de calendario">
            {[
              ['mes', 'Mes'],
              ['semana', 'Semana'],
              ['agenda', 'Agenda'],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setVista(id)}
                className="font-metric text-xs px-3 py-1.5"
                style={{
                  background: vista === id ? 'rgba(57,255,20,0.12)' : 'transparent',
                  color: vista === id ? 'var(--phosphor)' : 'var(--text-dim)',
                  fontWeight: vista === id ? 700 : 500,
                  borderRight: id !== 'agenda' ? '1px solid var(--line)' : 'none',
                  cursor: 'pointer',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <button type="button" onClick={irHoy} className="btn-ghost" style={{ padding: '0.35rem 0.7rem', fontSize: '0.72rem' }}>
            Hoy
          </button>

          <div className="flex items-center gap-1.5">
            <button type="button" aria-label="Período anterior" onClick={() => stepPeriod(-1)} className="btn-ghost" style={{ padding: '0.35rem 0.5rem' }}>
              <ChevronLeft size={14} />
            </button>
            <span className="font-metric text-sm capitalize" style={{ color: 'var(--phosphor)', minWidth: 130, textAlign: 'center', fontWeight: 700 }}>
              {format(fecha, 'MMMM yyyy', { locale: es })}
            </span>
            <button type="button" aria-label="Período siguiente" onClick={() => stepPeriod(1)} className="btn-ghost" style={{ padding: '0.35rem 0.5rem' }}>
              <ChevronRight size={14} />
            </button>
          </div>

          <button type="button" aria-label="Actualizar calendario" onClick={load} disabled={loading} className="btn-ghost" style={{ padding: '0.35rem 0.6rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <RefreshCw size={13} />
          </button>
        </div>
      </div>

      {/* Filtros interactivos por área + buscador */}
      <div className="flex flex-wrap items-center gap-2 mb-4 p-2.5 rounded" style={{ background: 'var(--surface)', border: '1px solid var(--line)' }}>
        <div className="relative flex-1" style={{ minWidth: 190 }}>
          <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-dim)' }} />
          <input
            type="search"
            aria-label="Buscar en calendario"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar ticket, vehículo, CAPA, sede, entrevista…"
            className="input-dark"
            style={{ paddingLeft: 28, fontSize: '0.76rem', minHeight: 32 }}
          />
        </div>

        <button
          type="button"
          onClick={() => setCatFiltro('')}
          className="font-metric text-xs px-2.5 py-1 rounded-full"
          style={{
            border: !catFiltro ? '1px solid var(--phosphor)' : '1px solid var(--line)',
            background: !catFiltro ? 'rgba(57,255,20,0.1)' : 'transparent',
            color: !catFiltro ? 'var(--phosphor)' : 'var(--text-dim)',
            cursor: 'pointer',
          }}
        >
          Todos ({categoryCounts.total})
        </button>

        {CATEGORIAS.map(cat => {
          const active = catFiltro === cat.id
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCatFiltro(active ? '' : cat.id)}
              className="font-metric text-xs px-2.5 py-1 rounded-full flex items-center gap-1.5"
              style={{
                border: active ? `1px solid ${cat.color}` : '1px solid var(--line)',
                background: active ? `${cat.color}1a` : 'transparent',
                color: active ? cat.color : 'var(--text-dim)',
                cursor: 'pointer',
              }}
            >
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: cat.color, display: 'inline-block' }} />
              {cat.label} ({categoryCounts[cat.id] || 0})
            </button>
          )
        })}
      </div>

      <div className="flex flex-col xl:flex-row gap-4">
        {/* Área principal del calendario */}
        <div className="flex-1 min-w-0">
          {loading ? (
            <div className="flex justify-center py-20">
              <div className="w-8 h-8 rounded-full border-2 animate-spin" style={{ borderColor: 'var(--phosphor)', borderTopColor: 'transparent' }} />
            </div>
          ) : vista === 'agenda' ? (
            <div className="space-y-2.5">
              {agendaDays.length === 0 ? (
                <div className="glass rounded p-8 text-center" style={{ color: 'var(--text-dim)' }}>
                  No hay eventos ni vencimientos para los filtros seleccionados este mes.
                </div>
              ) : (
                agendaDays.map(d => {
                  const isHoy = d.diaStr === hoyStr
                  const isSel = diaSelStr === d.diaStr
                  return (
                    <div
                      key={d.diaStr}
                      onClick={() => setDiaSeleccionado(d.dia)}
                      className="glass rounded p-3 cursor-pointer"
                      style={{
                        border: isSel ? '1px solid var(--phosphor)' : '1px solid var(--line)',
                        background: isHoy ? 'rgba(57,255,20,0.04)' : undefined,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                        <div className="flex items-center gap-2">
                          <strong className="font-metric text-xs uppercase" style={{ color: isHoy ? 'var(--phosphor)' : 'var(--text)' }}>
                            {format(d.dia, "EEEE d 'de' MMMM", { locale: es })}
                          </strong>
                          {isHoy && (
                            <span className="chip chip-green" style={{ fontSize: '0.58rem' }}>HOY</span>
                          )}
                          {d.tieneEscalamiento && (
                            <span className="chip chip-red" style={{ fontSize: '0.58rem' }}>Escalamiento</span>
                          )}
                          {d.tieneTareaVencida && (
                            <span className="chip chip-yellow" style={{ fontSize: '0.58rem' }}>Tarea vencida</span>
                          )}
                        </div>
                        {d.estado !== 'futuro' && (
                          <span className="font-metric text-xs" style={{ color: colorEstado(d.estado) }}>
                            Bitácora: {d.sedesQueReportaron}/{d.totalSedes} sedes
                          </span>
                        )}
                      </div>
                      {d.events.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                          {d.events.map((ev, idx) => (
                            <div
                              key={idx}
                              className="rounded px-2.5 py-1.5 flex items-start gap-2"
                              style={{ background: 'rgba(255,255,255,0.025)', borderLeft: `3px solid ${ev.color}` }}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium truncate" style={{ color: 'var(--text)', margin: 0 }}>{ev.label}</p>
                                {ev.sub && <p className="text-xs truncate" style={{ color: 'var(--text-dim)', fontSize: '0.68rem', margin: 0 }}>{ev.sub}</p>}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs" style={{ color: 'var(--text-dim)', margin: 0 }}>Sin vencimientos ni eventos cargados.</p>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          ) : (
            <div className="glass rounded" style={{ borderRadius: 6, overflow: 'hidden', border: '1px solid var(--line)' }}>
              {/* Cabecera días */}
              <div className="grid grid-cols-7" style={{ borderBottom: '1px solid var(--line)', background: 'var(--surface2)' }}>
                {DIAS_SEMANA.map(d => (
                  <div key={d} className="text-center py-2 font-metric text-xs" style={{ color: 'var(--text-dim)', fontSize: '0.66rem', letterSpacing: '0.08em', fontWeight: 700 }}>
                    {d}
                  </div>
                ))}
              </div>

              {/* Grid Mes o Semana */}
              <div className="grid grid-cols-7">
                {vista === 'mes' && Array.from({ length: offset }).map((_, i) => (
                  <div key={`empty-${i}`} style={{ borderRight: '1px solid var(--line-soft)', borderBottom: '1px solid var(--line-soft)', minHeight: 112, background: 'rgba(0,0,0,0.14)' }} />
                ))}

                {diasVisibles.map(({ dia, diaStr, estado, sedesQueReportaron, totalSedes, tieneEscalamiento, tieneTareaVencida }) => {
                  const isHoy = diaStr === hoyStr
                  const isSel = diaSelStr === diaStr
                  const color = colorEstado(estado)
                  const dayEvents = filterEvents(eventosMnt[diaStr])
                  const maxChips = vista === 'semana' ? 12 : 3
                  const visibleEvents = dayEvents.slice(0, maxChips)
                  const extraCount = dayEvents.length - visibleEvents.length

                  return (
                    <div
                      key={diaStr}
                      onClick={() => setDiaSeleccionado(dia)}
                      className="cursor-pointer relative flex flex-col"
                      style={{
                        borderRight: '1px solid var(--line-soft)',
                        borderBottom: '1px solid var(--line-soft)',
                        minHeight: vista === 'semana' ? 250 : 112,
                        padding: '6px 7px',
                        background: isSel ? 'rgba(57,255,20,0.09)' : isHoy ? 'rgba(57,255,20,0.04)' : undefined,
                        transition: 'background 0.15s',
                      }}
                    >
                      {/* Encabezado de celda: número + estado bitácora */}
                      <div className="flex items-center justify-between gap-1 mb-1">
                        <div className="flex items-center gap-1">
                          <span
                            className="font-metric text-xs font-bold"
                            style={{
                              color: isHoy ? '#0A0A0E' : 'var(--text)',
                              background: isHoy ? 'var(--phosphor)' : 'transparent',
                              borderRadius: 4,
                              padding: isHoy ? '0 5px' : 0,
                              lineHeight: '18px',
                            }}
                          >
                            {format(dia, 'd')}
                          </span>
                          {(tieneEscalamiento || tieneTareaVencida) && (
                            <AlertTriangle size={11} style={{ color: tieneEscalamiento ? 'var(--warn)' : 'var(--alert)' }} title={tieneEscalamiento ? 'Escalamiento' : 'Tarea vencida'} />
                          )}
                        </div>
                        {estado !== 'futuro' && (
                          <span
                            className="font-metric"
                            title={`Reportes de sedes: ${sedesQueReportaron}/${totalSedes}`}
                            style={{
                              fontSize: '0.6rem',
                              color,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                            }}
                          >
                            <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, display: 'inline-block' }} />
                            {sedesQueReportaron}/{totalSedes}
                          </span>
                        )}
                      </div>

                      {/* Chips legibles con texto real del evento */}
                      <div className="flex flex-col gap-1 min-w-0">
                        {visibleEvents.map((ev, idx) => (
                          <div
                            key={idx}
                            title={`${ev.label}${ev.sub ? ` (${ev.sub})` : ''}`}
                            style={{
                              fontSize: '0.66rem',
                              lineHeight: 1.25,
                              padding: '2px 5px',
                              borderRadius: 3,
                              borderLeft: `3px solid ${ev.color}`,
                              background: `${ev.color}18`,
                              color: 'var(--text)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {ev.label}
                          </div>
                        ))}
                        {extraCount > 0 && (
                          <span className="font-metric" style={{ fontSize: '0.62rem', color: 'var(--phosphor)', paddingLeft: 2 }}>
                            +{extraCount} más
                          </span>
                        )}
                      </div>

                      {isSel && (
                        <div style={{ position: 'absolute', inset: 0, border: '1.5px solid var(--phosphor)', borderRadius: 2, pointerEvents: 'none' }} />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Panel lateral del día seleccionado */}
        <aside className="xl:w-96 glass rounded flex flex-col" style={{ borderRadius: 6, border: '1px solid var(--line)', alignSelf: 'flex-start', maxHeight: 'calc(100vh - 210px)' }}>
          {diaActual ? (
            <>
              <div className="px-4 py-3 flex items-center justify-between gap-2" style={{ borderBottom: '1px solid var(--line)' }}>
                <div>
                  <p className="font-metric font-bold text-xs tracking-wider uppercase" style={{ color: 'var(--phosphor)', margin: 0 }}>
                    {format(diaSeleccionado, "EEEE d 'de' MMMM", { locale: es })}
                  </p>
                  <p className="font-metric text-xs mt-0.5" style={{ color: 'var(--text-dim)', margin: 0 }}>
                    {diaActual.sedesQueReportaron} de {diaActual.totalSedes} sedes reportaron · {eventosDiaSel.length} evento(s)
                  </p>
                </div>
                {diaActual.diaStr === hoyStr && (
                  <span className="chip chip-green" style={{ fontSize: '0.58rem' }}>HOY</span>
                )}
              </div>

              <div className="p-3 space-y-3 overflow-y-auto flex-1">
                {/* Eventos, vencimientos e hitos */}
                <div>
                  <p className="font-metric text-xs mb-2" style={{ color: 'var(--text-dim)', fontSize: '0.62rem', letterSpacing: '0.08em' }}>
                    COMPROMISOS, VENCIMIENTOS E HITOS ({eventosDiaSel.length})
                  </p>
                  {eventosDiaSel.length > 0 ? (
                    <div className="space-y-1.5">
                      {eventosDiaSel.map((ev, i) => {
                        const meta = CAT_META[ev.categoria]
                        return (
                          <div
                            key={i}
                            className="rounded px-2.5 py-2 flex items-start justify-between gap-2"
                            style={{ background: 'rgba(255,255,255,0.03)', borderLeft: `3px solid ${ev.color}` }}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 mb-0.5">
                                {meta && (
                                  <span style={{ fontSize: '0.58rem', color: ev.color, fontWeight: 700, textTransform: 'uppercase' }}>
                                    {meta.label}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-medium" style={{ color: 'var(--text)', margin: 0 }}>{ev.label}</p>
                              {ev.sub && <p style={{ fontSize: '0.68rem', color: 'var(--text-dim)', margin: '2px 0 0' }}>{ev.sub}</p>}
                            </div>
                            {onNavigate && meta?.target && (
                              <button
                                type="button"
                                title={`Ir a ${meta.label}`}
                                onClick={() => onNavigate(meta.target)}
                                className="btn-ghost"
                                style={{ padding: '3px 6px', fontSize: '0.65rem', flexShrink: 0 }}
                              >
                                <ExternalLink size={11} />
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="text-xs py-2" style={{ color: 'var(--text-dim)' }}>
                      Sin eventos ni vencimientos para este día.
                    </p>
                  )}
                </div>

                {/* Registros de Bitácora */}
                <div style={{ borderTop: '1px solid var(--line)', paddingTop: '0.75rem' }}>
                  <p className="font-metric text-xs mb-2" style={{ color: 'var(--text-dim)', fontSize: '0.62rem', letterSpacing: '0.08em' }}>
                    REPORTES DE BITÁCORA ({diaActual.registros?.length || 0})
                  </p>
                  {diaActual.registros?.length > 0 ? (
                    <div className="space-y-1.5">
                      {diaActual.registros.map(r => (
                        <div
                          key={r.id || r.sede_id}
                          className="rounded p-2.5 cursor-pointer"
                          style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--line)' }}
                          onClick={() => setSelRegistro(r)}
                        >
                          <p className="text-xs font-medium" style={{ color: 'var(--text)', margin: 0 }}>{r.sede_nombre}</p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {r.turno && <span className="font-metric" style={{ fontSize: '0.62rem', color: 'var(--text-dim)' }}>{r.turno}</span>}
                            {r.reportante && <span className="font-metric" style={{ fontSize: '0.62rem', color: 'var(--phosphor)' }}>· {r.reportante}</span>}
                          </div>
                          {r.estado_general && r.estado_general !== 'Sin novedades' && r.estado_general !== 'Sin novedad' && (
                            <p className="font-metric mt-1" style={{ fontSize: '0.62rem', color: 'var(--warn)', margin: 0 }}>{r.estado_general}</p>
                          )}
                          {r.requiere_escalamiento && (
                            <span className="chip chip-red mt-1" style={{ fontSize: '0.58rem' }}>Escalamiento</span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs py-2" style={{ color: 'var(--text-dim)' }}>
                      Sin reportes de bitácora este día.
                    </p>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="p-6 text-center" style={{ color: 'var(--text-dim)' }}>
              <CalendarDays size={22} style={{ margin: '0 auto 8px', opacity: 0.6 }} />
              <p className="text-xs">Seleccioná un día del calendario para ver su detalle.</p>
            </div>
          )}
        </aside>
      </div>

      {selRegistro && (
        <RegistroModal registro={selRegistro} onClose={() => setSelRegistro(null)} />
      )}
    </div>
  )
}
