import React, { lazy, Suspense, useMemo, useState } from "react";
import {
  Car,
  MapPin,
  Gauge,
  CalendarDays,
  Fuel,
  User,
  ClipboardCheck,
  Wrench,
  ShieldCheck,
  FileCheck,
  Clock,
  ChevronLeft,
  ArrowUpRight,
  AlertTriangle,
  History,
  Pencil,
  Plus,
} from "lucide-react";
import { fleetDate, fleetToday, closedTicket } from "../lib/flotaModel";
import { checklistDateTime } from "../lib/checklistReading";
import {
  displayFleetText,
  controlDay,
  controlTickets,
  ticketFindings,
  controlCalendar,
  controlItems,
  controlResult,
  controlTime,
  controlAuthor,
  vehicleControls,
  operativeState,
  fleetEvents,
  RESULT_META,
} from "../lib/fleetVehicleDetail";
import { isAirportVehicle } from "../lib/airportChecklist";
import FlotaHistorial from "./FlotaHistorial";
import FleetStateDialog from "./FleetStateDialog";
import FleetControlEvidence from "./FleetControlEvidence";
import "./FleetVehicleDetail.css";
const GeneralControl = lazy(() =>
  import("../views/flota/FlotaChecklist").then((m) => ({
    default: m.GeneralFlotaChecklist,
  })),
);
const AirportControl = lazy(() => import("./AirportVehicleChecklist"));
const Preventive = lazy(() => import("../views/mantenimiento/MntPlanes"));
const TicketEditor = lazy(() =>
  import("../views/mantenimiento/MntVehiculos").then((m) => ({
    default: m.TicketModal,
  })),
);
const answerMeta = {
  ok: ["Conforme", "good"],
  observado: ["Observado", "warn"],
  nc: ["No conforme", "bad"],
  critico: ["Crítico", "bad"],
  na: ["No aplica", "muted"],
};
const daysUntil = (v) =>
  v
    ? Math.ceil(
        (new Date(v.slice(0, 10) + "T12:00:00Z") -
          new Date(fleetToday() + "T12:00:00Z")) /
          86400000,
      )
    : null;
const show = (v) => v ?? "Sin registrar";
function Badge({ result, tone, children }) {
  const meta = RESULT_META[result] || [];
  return (
    <span className={`fv-badge fv-${tone || meta[1] || "muted"}`}>
      {children || meta[0]}
    </span>
  );
}
function Metric({ icon: Icon, label, value, detail, onClick, tone }) {
  return (
    <button className="fv-metric" onClick={onClick}>
      <Icon size={23} />
      <span>
        <small>{label}</small>
        <strong className={tone ? `fv-text-${tone}` : ""}>{value}</strong>
        <small>{detail}</small>
      </span>
      <ArrowUpRight size={14} />
    </button>
  );
}
const scroll = (id) =>
  document
    .getElementById(id)
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
export default function FleetVehicleDetail({
  report,
  loading,
  error,
  canEdit = false,
  canControl = false,
  onEdit,
  onRefresh,
  onCreateNovedad,
  onBack,
  documents,
  reportAction,
}) {
  const [period, setPeriod] = useState(10),
    [selectedDay, setSelectedDay] = useState(""),
    [filter, setResultFilter] = useState(""),
    [author, setAuthorFilter] = useState(""),
    [action, setAction] = useState(null),
    [ticket, setTicket] = useState(null),
    [detail, setControlDetail] = useState(null),
    [showClosed, setShowClosed] = useState(false),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const checks = useMemo(() => vehicleControls(report || {}), [report]);
  const calendar = useMemo(
    () =>
      controlCalendar(
        checks,
        period,
        fleetToday(),
        report?.controlDays ?? [0, 1, 2, 3, 4, 5, 6],
        report?.vehicle?.created_at,
      ),
    [checks, period, report],
  );
  if (loading && !report)
    return (
      <div className="fv-loading" role="status">
        Cargando ficha operativa del vehículo…
      </div>
    );
  if (!report)
    return (
      <div className="fv-loading" role="alert">
        {error || "No se pudo cargar la ficha."}
        <button className="btn-ghost" onClick={onRefresh}>
          Reintentar
        </button>
        {onBack && (
          <button className="btn-ghost" onClick={onBack}>
            Volver a vehículos
          </button>
        )}
      </div>
    );
  const v = report.vehicle,
    last = checks[0],
    state = operativeState(report),
    open = (report.tickets || []).filter((t) => !closedTicket(t)),
    critical = open.filter((t) => t.prioridad === "critica");
  const docs = report.documentation || [],
    expired = docs.filter((d) => daysUntil(d.fecha_vencimiento) < 0),
    soon = docs.filter((d) => {
      const n = daysUntil(d.fecha_vencimiento);
      return n !== null && n >= 0 && n <= 30;
    }),
    valid = docs.filter(
      (d) =>
        d.registered &&
        d.estado === "vigente" &&
        daysUntil(d.fecha_vencimiento) >= 0,
    );
  const plans = (report.plans || []).filter((p) => p.activo !== false),
    next = [...plans]
      .filter((p) => p.proxima_fecha)
      .sort((a, b) => a.proxima_fecha.localeCompare(b.proxima_fecha))[0];
  const history = checks.filter(
    (c) =>
      (!selectedDay ||
        calendar.days
          .find((d) => d.date === selectedDay)
          ?.controls.includes(c)) &&
      (!filter || controlResult(c) === filter) &&
      (!author ||
        controlAuthor(c).toLowerCase().includes(author.toLowerCase())) &&
      (!from || controlDay(controlTime(c)) >= from) &&
      (!to || controlDay(controlTime(c)) <= to) &&
      (from || to || calendar.days.some((d) => d.controls.includes(c))),
  );
  const humanText = (value) => displayFleetText(value, report.tickets);
  const events = fleetEvents(report),
    id = `fv-${v.id}`;
  const reset = () => {
    setAction(null);
    setTicket(null);
    onRefresh?.();
  };
  const Control = isAirportVehicle(v.id) ? AirportControl : GeneralControl;
  if (action === "preventive")
    return (
      <div className="fv-detail">
        <button className="btn-ghost" onClick={reset}>
          Volver a la ficha
        </button>
        <Suspense fallback={<p>Cargando mantenimiento…</p>}>
          <Preventive defaultTipo="VEHICULO" focusId={next?.id} />
        </Suspense>
      </div>
    );
  if (action === "control")
    return (
      <div className="fv-detail">
        <Suspense fallback={<p>Cargando formulario…</p>}>
          <Control activoId={v.id} onBack={reset} />
        </Suspense>
      </div>
    );
  return (
    <section
      className="fv-detail"
      aria-label={`Ficha operativa de ${v.nombre}`}
    >
      {onBack && (
        <button className="fv-back" onClick={onBack}>
          <ChevronLeft size={16} />
          Flota / Vehículos
        </button>
      )}
      {loading && <p role="status">Actualizando ficha…</p>}
      {error && (
        <p role="alert" className="fv-alert">
          {error}
        </p>
      )}
      <header className="fv-hero">
        <div className="fv-photo">
          {v.foto_url ? (
            <img src={v.foto_url} alt={`Vehículo ${v.nombre}`} />
          ) : (
            <>
              <Car size={65} />
              <small>Sin fotografía registrada</small>
            </>
          )}
        </div>
        <div className="fv-identity">
          <div className="fv-title">
            <div>
              <h2>{v.nombre}</h2>
              <p>Patente {v.dominio || "sin registrar"}</p>
              <p>{[v.marca, v.modelo].filter(Boolean).join(" ")}</p>
              <p>
                <MapPin size={16} />
                {v.sede_nombre || v.sede || "Sin sede asignada"} · Interno{" "}
                {show(v.codigo_interno)}
              </p>
            </div>
            <div className={`fv-status fv-${state.tone}`}>
              <ShieldCheck size={28} />
              <div>
                <strong>{state.label}</strong>
                {state.provider && (
                  <small>
                    Proveedor: {state.provider}
                    {state.entryDate
                      ? ` · Ingreso ${fleetDate(state.entryDate)}`
                      : ""}
                  </small>
                )}
                <small>
                  {state.reason || "Estado registrado del vehículo"}
                </small>
                {state.date && <small>{checklistDateTime(state.date)}</small>}
              </div>
            </div>
          </div>
          <div className="fv-facts">
            {[
              [Car, "Tipo", v.categoria || v.tipo],
              [CalendarDays, "Año", v.anio],
              [
                Gauge,
                "Kilometraje",
                report.reading?.km == null
                  ? "Sin registro"
                  : `${Number(report.reading.km).toLocaleString("es-AR")} km`,
              ],
              [Fuel, "Combustible", v.combustible],
              [User, "Responsable", v.responsable],
            ].map(([Icon, label, value]) => (
              <div key={label}>
                <Icon size={20} />
                <span>
                  <small>{label}</small>
                  <strong>{show(value)}</strong>
                </span>
              </div>
            ))}
          </div>
          <div
            className="fv-reading"
            role="region"
            aria-label="Kilometraje del vehículo"
          >
            Última lectura registrada:{" "}
            <strong>
              {report.reading?.km == null
                ? "Sin registro"
                : `${Number(report.reading.km).toLocaleString("es-AR")} km`}
            </strong>{" "}
            · {fleetDate(report.reading?.fecha)} ·{" "}
            {report.reading?.fuente || "Sin origen registrado"}
          </div>
        </div>
      </header>
      <div className="fv-metrics">
        <Metric
          icon={ClipboardCheck}
          label="Último checklist"
          value={last ? RESULT_META[controlResult(last)][0] : "Sin controles"}
          detail={
            last
              ? `${checklistDateTime(controlTime(last))} · hace ${Math.max(0, -(daysUntil(controlTime(last)) || 0))} días · ${controlAuthor(last)}`
              : "No acredita aptitud"
          }
          onClick={() => scroll(`${id}-last`)}
        />
        <Metric
          icon={CalendarDays}
          label={`Cumplimiento · ${period} días`}
          value={
            calendar.percent === null ? "No exigible" : `${calendar.percent}%`
          }
          detail={`${calendar.done}/${calendar.due} días · ${calendar.missing} sin registro`}
          onClick={() => scroll(`${id}-calendar`)}
        />
        <Metric
          icon={Wrench}
          label="Tickets abiertos"
          value={open.length}
          detail={`${critical.length} críticos · prioridad ${critical.length ? "crítica" : open.some((t) => t.prioridad === "alta") ? "alta" : open[0]?.prioridad || "sin pendientes"}`}
          tone={critical.length ? "bad" : null}
          onClick={() => scroll(`${id}-tickets`)}
        />
        <Metric
          icon={FileCheck}
          label="Documentación"
          value={`${expired.length} vencidos`}
          detail={`${soon.length} próximos · ${valid.length} vigentes`}
          onClick={() => scroll(`${id}-docs`)}
        />
        <Metric
          icon={Clock}
          label="Mantenimiento preventivo"
          value={next ? fleetDate(next.proxima_fecha) : "Sin fecha programada"}
          detail={`${plans.filter((p) => daysUntil(p.proxima_fecha) < 0).length} vencidos · ${next ? `${daysUntil(next.proxima_fecha)} días restantes` : `${plans.length} planes`}`}
          onClick={() => scroll(`${id}-plans`)}
        />
      </div>
      <nav className="fv-actions" aria-label="Acciones del vehículo">
        {canControl && (
          <button className="btn-primary" onClick={() => setAction("control")}>
            <ClipboardCheck size={18} />
            Nuevo control
          </button>
        )}
        <button className="btn-ghost" onClick={() => scroll(`${id}-tickets`)}>
          <Wrench size={18} />
          Ver tickets
        </button>
        <button className="btn-ghost" onClick={() => scroll(`${id}-events`)}>
          <History size={18} />
          Historial
        </button>
        {onCreateNovedad && canControl && (
          <button className="btn-ghost" onClick={onCreateNovedad}>
            <Plus size={17} />
            Registrar novedad
          </button>
        )}
        {canEdit && (
          <>
            <button
              className="btn-ghost"
              onClick={() =>
                setTicket({
                  activo_id: v.id,
                  activo_nombre: v.nombre,
                  sede: v.sede_nombre,
                  sede_id: v.sede_id,
                })
              }
            >
              Generar ticket
            </button>
            <button className="btn-ghost" onClick={onEdit}>
              <Pencil size={17} />
              Editar datos
            </button>
            <button className="btn-ghost" onClick={onEdit}>
              Actualizar kilometraje
            </button>
            {v.estado !== "en_reparacion" && (
              <button
                className="btn-ghost"
                onClick={() => setAction("workshop")}
              >
                Registrar ingreso a proveedor
              </button>
            )}
            <button className="btn-ghost" onClick={() => setAction("state")}>
              Cambiar estado
            </button>
          </>
        )}
        {reportAction}
      </nav>
      <div className="fv-columns">
        <section className="fv-panel" id={`${id}-last`}>
          <h3>Resultado del último checklist</h3>
          {last ? (
            <>
              <p className="fv-muted">
                {checklistDateTime(controlTime(last))}
                <br />
                {controlAuthor(last)} · {show(last.km)} km
              </p>
              <Badge result={controlResult(last)} />
              <div className="fv-items">
                {controlItems(last).map((item) => (
                  <div
                    key={item.id}
                    className={`fv-item fv-${answerMeta[item.value]?.[1] || "muted"}`}
                  >
                    <span>{item.label}</span>
                    <Badge tone={answerMeta[item.value]?.[1]}>
                      {answerMeta[item.value]?.[0] || item.value}
                    </Badge>
                    {item.detail?.texto && <small>{item.detail.texto}</small>}
                    {item.detail?.ticket_id && (
                      <button
                        onClick={() =>
                          setTicket(
                            (report.tickets || []).find(
                              (t) =>
                                String(t.id) === String(item.detail.ticket_id),
                            ) || null,
                          )
                        }
                      >
                        Ver ticket asociado
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {last.observaciones && (
                <p className="fv-note">{humanText(last.observaciones)}</p>
              )}
              <button
                className="btn-ghost"
                onClick={() => setControlDetail(last)}
              >
                Detalle y evidencias
              </button>
            </>
          ) : (
            <p className="fv-empty">
              Este vehículo todavía no tiene controles registrados.
            </p>
          )}
        </section>
        <div className="fv-center">
          <section className="fv-panel" id={`${id}-calendar`}>
            <div className="fv-section-head">
              <h3>Cumplimiento de controles</h3>
              <label>
                Período{" "}
                <select
                  aria-label="Período de controles"
                  value={period}
                  onChange={(e) => {
                    setPeriod(Number(e.target.value));
                    setSelectedDay("");
                  }}
                >
                  {[7, 10, 15, 30].map((n) => (
                    <option key={n} value={n}>
                      {n} días
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="fv-days">
              {calendar.days.map((day) => (
                <button
                  key={day.date}
                  aria-pressed={selectedDay === day.date}
                  className={`fv-day fv-${RESULT_META[day.result][1]}`}
                  title={`${fleetDate(day.date)}: ${RESULT_META[day.result][0]}, ${day.controls.length} controles`}
                  onClick={() =>
                    setSelectedDay(selectedDay === day.date ? "" : day.date)
                  }
                >
                  <span>
                    {day.date.slice(8)}/{day.date.slice(5, 7)}
                  </span>
                  <strong>
                    {day.result === "apto"
                      ? "✓"
                      : day.result === "observado"
                        ? "!"
                        : day.result === "no_apto"
                          ? "×"
                          : day.result === "no_exigible"
                            ? "○"
                            : "—"}
                  </strong>
                  <small>{day.controls.length || ""}</small>
                </button>
              ))}
            </div>
            <div className="fv-legend">
              {[
                "apto",
                "observado",
                "no_apto",
                "sin_registro",
                "no_exigible",
              ].map((r) => (
                <Badge key={r} result={r} />
              ))}
            </div>
            <p className="fv-muted">
              Control diario: un día cuenta una vez. Se excluyen días anteriores
              al alta de la unidad. Hoy está en curso; un nuevo control no
              habilita el vehículo.
            </p>
          </section>
          <section className="fv-panel">
            <div className="fv-section-head">
              <h3>Historial de controles</h3>
              {selectedDay && (
                <button className="fv-link" onClick={() => setSelectedDay("")}>
                  Quitar día seleccionado
                </button>
              )}
            </div>
            <div className="fv-filters">
              <label>
                Desde
                <input
                  type="date"
                  value={from}
                  max={to || undefined}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label>
                Hasta
                <input
                  type="date"
                  value={to}
                  min={from || undefined}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
              <select
                aria-label="Resultado de controles"
                value={filter}
                onChange={(e) => setResultFilter(e.target.value)}
              >
                <option value="">Todos los resultados</option>
                {["apto", "observado", "no_apto"].map((r) => (
                  <option key={r} value={r}>
                    {RESULT_META[r][0]}
                  </option>
                ))}
              </select>
              <input
                aria-label="Responsable de controles"
                placeholder="Buscar responsable"
                value={author}
                onChange={(e) => setAuthorFilter(e.target.value)}
              />
            </div>
            <div className="fv-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha y hora</th>
                    <th>Responsable / km</th>
                    <th>Resultado</th>
                    <th>Observaciones / tickets</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((c, i) => (
                    <tr key={c.id || i}>
                      <td>
                        <button
                          className="fv-link"
                          onClick={() => setControlDetail(c)}
                        >
                          {checklistDateTime(controlTime(c))}
                        </button>
                      </td>
                      <td>
                        {controlAuthor(c)}
                        <small>{show(c.km)} km</small>
                      </td>
                      <td>
                        <Badge result={controlResult(c)} />
                      </td>
                      <td>
                        {humanText(c.observaciones) || "Sin observaciones"}
                        {controlTickets(c, report.tickets).map((t) => (
                          <button
                            key={t.id}
                            className="fv-link"
                            onClick={() => setTicket(t)}
                          >
                            Ticket #{t.numero || t.id}
                          </button>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!history.length && (
              <p className="fv-empty">Sin controles para estos filtros.</p>
            )}
          </section>
        </div>
        <aside>
          <section className="fv-panel">
            <h3>
              <ShieldCheck size={20} />
              Gestión de hallazgos
            </h3>
            <p>
              Al confirmar un hallazgo se registra o actualiza el ticket de ese
              punto y la unidad pasa a Operativo condicionado. Solo pasa a En
              reparación cuando se registra su ingreso a un proveedor. La ficha
              conserva por separado el resultado del control y el estado
              operativo.
            </p>
            {critical.length > 0 && (
              <p className="fv-alert">
                <AlertTriangle size={18} />
                {critical.length} tickets críticos requieren atención.
              </p>
            )}
          </section>
          <section className="fv-panel" id={`${id}-tickets`}>
            <div className="fv-section-head">
              <h3>Tickets asociados</h3>
              <label>
                <input
                  type="checkbox"
                  checked={showClosed}
                  onChange={(e) => setShowClosed(e.target.checked)}
                />{" "}
                Cerrados
              </label>
            </div>
            {(showClosed ? report.tickets || [] : open).map((t) => (
              <article
                key={t.id}
                className={`fv-ticket ${t.prioridad === "critica" ? "fv-bad" : ""}`}
              >
                <strong>
                  #{t.numero || t.id} · {t.estado}
                </strong>
                <p>{humanText(t.descripcion)}</p>
                <small>
                  {fleetDate(t.created_at)} ·{" "}
                  {Math.max(0, -(daysUntil(t.created_at) || 0))} días ·{" "}
                  {t.prioridad}
                  <br />
                  {t.responsable || "Sin responsable asignado"}
                  <br />
                  Origen:{" "}
                  {String(t.descripcion).includes("[CHECKLIST:")
                    ? "Checklist"
                    : "Mantenimiento"}{" "}
                  · {Math.max(0, ticketFindings(t, report).length - 1)}{" "}
                  reiteraciones registradas
                </small>
                <button className="btn-ghost" onClick={() => setTicket(t)}>
                  Ver ticket <ArrowUpRight size={15} />
                </button>
              </article>
            ))}
            {!(showClosed ? report.tickets || [] : open).length && (
              <p className="fv-empty">Sin tickets en esta selección.</p>
            )}
          </section>
        </aside>
      </div>
      <details className="fv-panel">
        <summary>Datos técnicos y asignación</summary>
        <p>
          Serie: {v.numero_serie || "Sin registrar"} · Proveedor:{" "}
          {v.proveedor_nombre || "Sin asignar"}
        </p>
        <p>{v.notas_tecnico}</p>
        <p>{v.notas}</p>
        <p>Ubicación: {v.ubicacion_detalle || "Sin registrar"}</p>
        {v.bien_concesionado && (
          <p>
            Bien concesionado · {v.concesion_propietario} ·{" "}
            {v.concesion_referencia}
          </p>
        )}
      </details>
      <div className="fv-bottom">
        <section className="fv-panel" id={`${id}-docs`}>
          <h3>Documentación</h3>
          {documents ||
            docs.map((d) => (
              <details key={d.codigo}>
                <summary>
                  {d.titulo} ·{" "}
                  {daysUntil(d.fecha_vencimiento) < 0
                    ? "Vencido"
                    : d.estado || "Sin cargar"}{" "}
                  · {fleetDate(d.fecha_vencimiento)}
                </summary>
                {(d.attachments || []).map((a, i) => (
                  <a key={i} href={a.url} target="_blank" rel="noreferrer">
                    {a.nombre}
                  </a>
                ))}
              </details>
            ))}
        </section>
        <section className="fv-panel" id={`${id}-plans`}>
          <div className="fv-section-head">
            <h3>Mantenimiento preventivo</h3>
            {canEdit && (
              <button
                className="btn-ghost"
                onClick={() => setAction("preventive")}
              >
                Gestionar mantenimiento
              </button>
            )}
          </div>
          {plans.map((p) => (
            <details key={p.id}>
              <summary>
                {p.nombre} · {fleetDate(p.proxima_fecha)}
              </summary>
              <p>{p.descripcion}</p>
              <p>
                {daysUntil(p.proxima_fecha) == null
                  ? "Sin fecha objetivo"
                  : `${daysUntil(p.proxima_fecha)} días hasta el mantenimiento`}
              </p>
              {(p.executions || []).map((e) => (
                <p key={e.id}>
                  {fleetDate(e.fecha)} · {e.observaciones || e.resultado}
                </p>
              ))}
            </details>
          ))}
          {!plans.length && (
            <p className="fv-empty">Sin plan preventivo asignado.</p>
          )}
        </section>
      </div>
      <details className="fv-panel">
        <summary>Historial técnico, intervenciones y costos</summary>
        <FlotaHistorial
          report={{ ...report, warnings: [], reading: report.reading || {} }}
        />
      </details>
      <section className="fv-panel" id={`${id}-events`}>
        <h3>Historial integral del vehículo</h3>
        {(report.warnings || []).map((w) => (
          <p className="fv-alert" key={w}>
            {w}
          </p>
        ))}
        {events.map((e) => (
          <details key={e.id} className="fv-event">
            <summary>
              <time>{checklistDateTime(e.date)}</time>
              <Badge>{e.kind}</Badge>
              {humanText(e.title)}
            </summary>
            <p>
              {e.record.observaciones ||
                e.record.diagnostico ||
                e.record.trabajo_realizado ||
                e.record.descripcion}
            </p>
            {e.kind === "Checklist" && (
              <button
                className="btn-ghost"
                onClick={() => setControlDetail(e.record)}
              >
                Ver control
              </button>
            )}
            {["Ticket", "Intervención"].includes(e.kind) && (
              <button className="btn-ghost" onClick={() => setTicket(e.record)}>
                Ver ticket
              </button>
            )}
            {e.record.proveedor_nombre && (
              <p>
                Proveedor: {e.record.proveedor_nombre}
                {e.record.fecha_ingreso
                  ? ` · Ingreso: ${fleetDate(e.record.fecha_ingreso)}`
                  : ""}
              </p>
            )}
            {e.record.autor && <p>Registrado por {e.record.autor}</p>}
            {e.record.antes && (
              <p>
                Antes:{" "}
                {Object.entries(e.record.antes)
                  .filter(([k, v]) => v !== e.record.despues?.[k])
                  .map(
                    ([k, v]) =>
                      `${k}: ${v ?? "sin dato"} → ${e.record.despues?.[k] ?? "sin dato"}`,
                  )
                  .join(" · ")}
              </p>
            )}
            {e.record.evidencia && (
              <a href={e.record.evidencia} target="_blank" rel="noreferrer">
                Evidencia de resolución
              </a>
            )}
            {e.kind === "Novedad" && (
              <p>
                Registro original #{e.record.registro_id || e.record.id} ·{" "}
                {e.record.sourceReport?.reportante || e.record.reportante || ""}
              </p>
            )}
            {e.record.evidencia_url && (
              <a href={e.record.evidencia_url} target="_blank" rel="noreferrer">
                Ver evidencia
              </a>
            )}
          </details>
        ))}
        {!events.length && (
          <p className="fv-empty">Sin acontecimientos registrados.</p>
        )}
      </section>
      {(action === "state" || action === "workshop") && (
        <FleetStateDialog
          report={report}
          initialState={action === "workshop" ? "en_reparacion" : null}
          onClose={() => setAction(null)}
          onSaved={reset}
        />
      )}
      {ticket &&
        (canEdit ? (
          <Suspense fallback={<p>Cargando ticket…</p>}>
            <TicketEditor
              ticket={ticket}
              patentes={[v.nombre]}
              onClose={() => setTicket(null)}
              onSaved={reset}
            />
          </Suspense>
        ) : (
          <div className="modal-overlay">
            <div
              role="dialog"
              aria-label="Detalle del ticket"
              className="fv-dialog"
            >
              <button className="btn-ghost" onClick={() => setTicket(null)}>
                Cerrar
              </button>
              <h3>Ticket #{ticket.numero || ticket.id}</h3>
              <p>{humanText(ticket.descripcion)}</p>
              <p>{ticket.diagnostico}</p>
              <p>
                {ticket.estado} · {ticket.prioridad}
              </p>
            </div>
          </div>
        ))}
      {detail && (
        <div className="modal-overlay">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Detalle del control"
            className="fv-dialog"
          >
            <button
              className="btn-ghost"
              onClick={() => setControlDetail(null)}
            >
              Cerrar
            </button>
            <h3>
              {checklistDateTime(controlTime(detail))} · {controlAuthor(detail)}
            </h3>
            <Badge result={controlResult(detail)} />
            <p>
              {show(detail.km)} km ·{" "}
              {humanText(detail.observaciones) || "Sin observaciones"}
            </p>
            {controlItems(detail).map((i) => (
              <p key={i.id}>
                {i.label}: {answerMeta[i.value]?.[0] || i.value}
                {i.detail?.texto ? ` · ${i.detail.texto}` : ""}
              </p>
            ))}
            <FleetControlEvidence key={detail.id} control={detail} />
            {controlTickets(detail, report.tickets).map((t) => (
              <button
                key={t.id}
                className="btn-ghost"
                onClick={() => {
                  setControlDetail(null);
                  setTicket(t);
                }}
              >
                Ver ticket #{t.numero || t.id}
              </button>
            ))}
            {controlTickets(detail, report.tickets).flatMap((t) =>
              (t.attachments || []).map((a, i) => (
                <a
                  key={`${t.id}-${i}`}
                  href={a.url}
                  target="_blank"
                  rel="noreferrer"
                >
                  {a.nombre || "Evidencia del ticket"}
                </a>
              )),
            )}
          </div>
        </div>
      )}
    </section>
  );
}
