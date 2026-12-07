import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Car,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Maximize2,
  Minimize2,
  RefreshCw,
  Plus,
  X,
  ArrowUpDown,
} from "lucide-react";
import usePersistedState from "../hooks/usePersistedState";
import { useAuth } from "../lib/auth";
import { getActivos } from "../lib/queries";
import { supabase } from "../lib/supabase";
import { readAll } from "../lib/flotaReportData";
import {
  loadAirportHistory,
  loadAirportPhotos,
} from "../lib/airportChecklistApi";
import { isAirportVehicle } from "../lib/airportChecklist";
import { fleetToday, fleetDate, closedTicket } from "../lib/flotaModel";
import { checklistDateTime } from "../lib/checklistReading";
import {
  statusLabel,
  itemLabel,
  normalizeChecks,
  hasFindings,
  vehicleRows,
  calendarDays,
  linkedTicketIds,
} from "../lib/fleetChecklistControl";
import PageHeader from "./PageHeader";
import "./FleetChecklistDashboard.css";
const EMPTY = [];

function Badge({ value, children }) {
  const tone = ["no_apto", "critico", "critica"].includes(value)
    ? "danger"
    : value === "en_reparacion"
      ? "repair"
      : [
            "operativo_condicionado",
            "observado",
            "con_novedades",
            "pendiente",
            "nc",
          ].includes(value)
        ? "warning"
        : ["operativo", "apto", "sin_novedades", "ok", "completo"].includes(
              value,
            )
          ? "success"
          : "neutral";
  return (
    <span className={`fcc-badge fcc-${tone}`}>
      {children || statusLabel(value)}
    </span>
  );
}
function Evidence({ check }) {
  const [photos, setPhotos] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  if (check.source !== "airport")
    return (
      <p className="fcc-muted">
        Este formato de checklist no registra fotografías. Revisá las evidencias
        del ticket en la ficha del vehículo.
      </p>
    );
  const load = async () => {
    setBusy(true);
    setError("");
    try {
      setPhotos(await loadAirportPhotos(check));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <button className="btn-ghost" onClick={load} disabled={busy}>
        {busy
          ? "Cargando fotos…"
          : photos
            ? "Renovar enlaces de fotos"
            : "Ver evidencias fotográficas"}
      </button>
      {error && <p role="alert">{error}</p>}
      {photos?.length === 0 && <p>Sin fotos adjuntas.</p>}
      <div className="fcc-photos">
        {photos?.map((p) => (
          <a key={p.path} href={p.signedUrl} target="_blank" rel="noreferrer">
            <img
              src={p.signedUrl}
              loading="lazy"
              alt="Evidencia fotográfica del checklist"
            />
          </a>
        ))}
      </div>
    </div>
  );
}
function Detail({ row, initialKey, tickets, onClose, onStart, onOpenVehicle }) {
  const dialog = useRef(null),
    [selected, setSelected] = useState(initialKey || row.history[0]?.key || "");
  useEffect(() => {
    const el = dialog.current;
    const previous = document.activeElement;
    el.showModal();
    return () => {
      el.close();
      previous?.focus();
    };
  }, []);
  const check = row.history.find((c) => c.key === selected),
    linked = linkedTicketIds(check);
  const vehicleTickets = tickets.filter(
    (t) => String(t.activo_id) === String(row.id),
  );
  return (
    <dialog
      ref={dialog}
      className="fcc-drawer"
      aria-label={`Detalle de ${row.nombre}`}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div className="fcc-drawer-content">
        <header>
          <div>
            <span className="fcc-eyebrow">Detalle del vehículo</span>
            <h2>{row.nombre}</h2>
            <p>
              {row.plate} · {row.site}
            </p>
          </div>
          <button
            className="btn-ghost"
            onClick={onClose}
            aria-label="Cerrar detalle"
            autoFocus
          >
            <X size={20} />
          </button>
        </header>
        <div className="fcc-detail-body">
          <div className="fcc-detail-summary">
            <div>
              Estado operativo
              <Badge value={row.estado} />
              {row.workshopProvider && (
                <small>
                  Proveedor: {row.workshopProvider}
                  {row.workshopDate ? ` · ${fleetDate(row.workshopDate)}` : ""}
                </small>
              )}
            </div>
            <div>
              Cumplimiento de hoy
              <Badge value={row.controlled ? "completo" : "pendiente"}>
                {row.controlled ? "Controlado" : "Pendiente"}
              </Badge>
            </div>
          </div>
          <div className="fcc-actions">
            {onOpenVehicle && (
              <button
                className="btn-secondary"
                onClick={() => onOpenVehicle(row.id)}
              >
                Ver ficha
              </button>
            )}
            <button className="btn-primary" onClick={() => onStart(row.id)}>
              Realizar control
            </button>
          </div>
          <h3>Historial del vehículo ({row.history.length})</h3>
          {row.history.length ? (
            <label>
              Control a consultar
              <select
                value={selected}
                onChange={(e) => setSelected(e.target.value)}
              >
                {row.history.map((c) => (
                  <option value={c.key} key={c.key}>
                    {checklistDateTime(c.creado_at || c.fecha)} ·{" "}
                    {statusLabel(c.estado)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p>Sin controles registrados.</p>
          )}
          {check && (
            <section key={check.key} className="fcc-check-detail">
              <h3>
                Respuestas del checklist <Badge value={check.estado} />
              </h3>
              <p>
                {check.conductor || "Sin responsable registrado"} ·{" "}
                {check.km != null ? `${check.km} km` : "Sin lectura de km"}
              </p>
              <p className="fcc-note">
                {check.observaciones || "Sin observaciones."}
              </p>
              <dl className="fcc-answers">
                {Object.entries(check.respuestas || {}).map(([id, value]) => (
                  <div key={id}>
                    <dt>{itemLabel(id, check.source)}</dt>
                    <dd>
                      {value === "observado"
                        ? "No conforme"
                        : statusLabel(value)}
                      {check.observaciones_puntos?.[id]?.texto && (
                        <p>{check.observaciones_puntos[id].texto}</p>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
              <h3>Evidencias fotográficas</h3>
              <Evidence check={check} />
              <h3>Tickets vinculados al control</h3>
              {linked.size ? (
                Array.from(linked).map((id) => {
                  const t = vehicleTickets.find((t) => String(t.id) === id);
                  return (
                    <p key={id}>
                      {t
                        ? `#${t.numero || t.id} · ${t.descripcion} · ${statusLabel(t.estado)}`
                        : `Referencia ${id} · Detalle no disponible para esta cuenta`}
                    </p>
                  );
                })
              ) : (
                <p>Sin vínculo explícito registrado para este control.</p>
              )}
            </section>
          )}
          <h3>Tickets del vehículo ({vehicleTickets.length})</h3>
          <p className="fcc-muted">
            Estado actual. No implica que todos provengan del control
            seleccionado.
          </p>
          {vehicleTickets.length ? (
            vehicleTickets.map((t) => (
              <details key={t.id} className="fcc-ticket">
                <summary>
                  <Badge value={t.prioridad} /> #{t.numero || t.id} ·{" "}
                  {t.descripcion}
                </summary>
                <p>
                  Estado: {statusLabel(t.estado)} ·{" "}
                  {closedTicket(t) ? "Finalizado" : "Abierto"}
                </p>
                <p className="fcc-note">
                  {t.diagnostico || "Sin diagnóstico registrado."}
                </p>
              </details>
            ))
          ) : (
            <p>Sin tickets registrados.</p>
          )}
        </div>
      </div>
    </dialog>
  );
}
function Matrix({ rows, today, onDetail }) {
  const [mode, setMode] = useState("week"),
    [anchor, setAnchor] = useState(today);
  const days = calendarDays(anchor, mode);
  const groups = [...new Set(rows.map((r) => r.site))].sort((a, b) =>
    a.localeCompare(b, "es"),
  );
  return (
    <section className="fcc-panel">
      <div className="fcc-section-header">
        <div>
          <h3>Matriz de cumplimiento</h3>
          <p>Un registro por vehículo y día · Calendario de Argentina</p>
        </div>
        <div className="fcc-actions">
          <label>
            Vista
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="week">Semanal</option>
              <option value="month">Mensual</option>
            </select>
          </label>
          <label>
            Fecha de referencia
            <input
              type="date"
              value={anchor}
              onChange={(e) => setAnchor(e.target.value)}
            />
          </label>
        </div>
      </div>
      <p className="fcc-muted">
        ✓ Controlado · ! Controlado con novedades · — Sin registro · · Fecha
        futura. La matriz usa la flota y sede actuales; no presume altas, bajas
        ni asignaciones históricas.
      </p>
      <div className="fcc-table-scroll">
        <table className="fcc-matrix">
          <caption className="sr-only">
            Cumplimiento diario por sede y vehículo
          </caption>
          <thead>
            <tr>
              <th scope="col">Sede / vehículo</th>
              {days.map((d) => (
                <th scope="col" key={d} title={fleetDate(d)}>
                  {d.slice(8)}/{d.slice(5, 7)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {groups.map((site) => (
              <React.Fragment key={site}>
                <tr className="fcc-site-row">
                  <th colSpan={days.length + 1} scope="rowgroup">
                    {site}
                  </th>
                </tr>
                {rows
                  .filter((r) => r.site === site)
                  .map((row) => {
                    const byDay = new Map();
                    row.history.forEach((c) => {
                      if (!byDay.has(c.fecha)) byDay.set(c.fecha, []);
                      byDay.get(c.fecha).push(c);
                    });
                    return (
                      <tr key={row.id}>
                        <th scope="row">
                          {row.nombre}
                          <small>{row.plate}</small>
                        </th>
                        {days.map((d) => {
                          const controls = byDay.get(d) || [],
                            finding = controls.some(hasFindings),
                            future = d > today;
                          const text = future
                            ? "Fecha futura"
                            : controls.length
                              ? finding
                                ? "Controlado con novedades"
                                : "Controlado"
                              : d === today
                                ? "Pendiente hoy"
                                : "Sin registro";
                          return (
                            <td key={d}>
                              <button
                                disabled={future || !controls.length}
                                className={`fcc-cell ${future ? "" : controls.length ? (finding ? "fcc-warning" : "fcc-success") : d === today ? "fcc-warning" : ""}`}
                                aria-label={`${row.nombre}, ${fleetDate(d)}: ${text}`}
                                title={`${fleetDate(d)} · ${text}${controls.length ? ` (${controls.length} controles)` : ""}`}
                                onClick={() => onDetail(row, controls[0]?.key)}
                              >
                                {future
                                  ? "·"
                                  : controls.length
                                    ? finding
                                      ? "!"
                                      : "✓"
                                    : "—"}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && (
        <p className="fcc-empty">
          No hay vehículos para los filtros seleccionados.
        </p>
      )}
    </section>
  );
}
export default function FleetChecklistDashboard({ onStart, onOpenVehicle }) {
  const { allowedSedeIds } = useAuth(),
    [data, setData] = useState({
      vehicles: [],
      checks: [],
      tickets: [],
      scope: null,
    }),
    [busy, setBusy] = useState(true),
    [error, setError] = useState("");
  const [tab, setTab] = useState("daily"),
    [site, setSite] = useState(""),
    [vehicle, setVehicle] = useState(""),
    [search, setSearch] = useState(""),
    [state, setState] = useState(""),
    [compliance, setCompliance] = useState("");
  const [today, setToday] = useState(fleetToday),
    [from, setFrom] = useState(fleetToday),
    [to, setTo] = useState(fleetToday),
    [sort, setSort] = useState({ key: "priority", dir: -1 }),
    [detail, setDetail] = useState(null),
    [historyPage, setHistoryPage] = useState(1),
    [fullscreen, setFullscreen] = useState(false),
    [dashboardHidden, setDashboardHidden] = usePersistedState(
      "flotaChecklist.dashboardOculto",
      false,
      { validate: (v) => typeof v === "boolean" },
    );
  const scope = JSON.stringify(allowedSedeIds ?? null),
    request = useRef(0);
  const load = useCallback(async () => {
    const current = ++request.current;
    setBusy(true);
    setError("");
    setDetail(null);
    try {
      const allowed = JSON.parse(scope);
      const vs =
        Array.isArray(allowed) && !allowed.length
          ? []
          : await getActivos({
              tipo: "VEHICULO",
              ...(allowed?.length ? { sedeIds: allowed } : {}),
            });
      const vehicles = vs.filter(
          (v) => !["baja", "inactivo"].includes(String(v.estado).toLowerCase()),
        ),
        ids = vehicles.map((v) => v.id);
      const [visits, tickets, airport] = ids.length
        ? await Promise.all([
            readAll(
              supabase
                .from("mnt_visitas")
                .select("*")
                .in("activo_id", ids)
                .like("observacion", "CHECKLIST_VEHICULO::%")
                .order("id"),
            ),
            readAll(
              supabase
                .from("mnt_tickets")
                .select("*")
                .in("activo_id", ids)
                .order("id"),
            ),
            Promise.all(ids.filter(isAirportVehicle).map(loadAirportHistory)),
          ])
        : [[], [], []];
      if (current === request.current)
        setData({
          vehicles,
          checks: normalizeChecks(visits, airport.flat()),
          tickets,
          scope,
        });
    } catch (e) {
      if (current === request.current) setError(e.message);
    } finally {
      if (current === request.current) setBusy(false);
    }
  }, [scope]);
  useEffect(() => {
    const sequence = request;
    load();
    return () => {
      sequence.current++;
    };
  }, [load]);
  useEffect(() => {
    const timer = setInterval(() => setToday(fleetToday()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    setHistoryPage(1);
  }, [site, vehicle, search, state, compliance, from, to]);
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e) => {
      if (e.key === "Escape" && !detail) setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen, detail]);
  const safe = data.scope === scope,
    vehicles = safe ? data.vehicles : EMPTY,
    checks = safe ? data.checks : EMPTY,
    tickets = safe ? data.tickets : EMPTY;
  const allRows = useMemo(
    () => vehicleRows(vehicles, checks, tickets, today),
    [vehicles, checks, tickets, today],
  );
  const visible = allRows.filter(
    (r) =>
      (!site || String(r.sede_id ?? "none") === site) &&
      (!vehicle || String(r.id) === vehicle) &&
      (!state || r.estado === state) &&
      (tab !== "daily" ||
        !compliance ||
        (compliance === "done" ? r.controlled : !r.controlled)) &&
      `${r.nombre} ${r.plate}`
        .toLocaleLowerCase("es")
        .includes(search.toLocaleLowerCase("es")),
  );
  const ids = new Set(visible.map((r) => String(r.id))),
    validRange = !!from && !!to && from <= to;
  const period = validRange
    ? checks.filter(
        (c) => ids.has(String(c.activo_id)) && c.fecha >= from && c.fecha <= to,
      )
    : [];
  const controlled = visible.filter((r) => r.controlled).length,
    open = visible.flatMap((r) => r.open),
    critical = open.filter((t) => t.prioridad === "critica").length;
  const sites = [
    ...new Map(
      vehicles.map((v) => [
        String(v.sede_id ?? "none"),
        v.sede_nombre || v.sede || "Sin sede",
      ]),
    ).entries(),
  ].sort((a, b) => a[1].localeCompare(b[1], "es"));
  const sorted = [...visible].sort((a, b) => {
    const value = (r) =>
      sort.key === "last"
        ? r.last?.creado_at || r.last?.fecha || ""
        : sort.key === "result"
          ? statusLabel(r.last?.estado)
          : r[sort.key];
    const av = value(a),
      bv = value(b);
    return (
      (typeof av === "number"
        ? av - bv
        : String(av ?? "").localeCompare(String(bv ?? ""), "es", {
            numeric: true,
          })) * sort.dir || a.nombre.localeCompare(b.nombre, "es")
    );
  });
  const counts = new Map();
  period.forEach((c) =>
    Object.entries(c.respuestas || {}).forEach(([id, value]) => {
      if (["nc", "observado", "critico"].includes(value)) {
        const label = itemLabel(id, c.source);
        counts.set(label, (counts.get(label) || 0) + 1);
      }
    }),
  );
  const frequencies = [...counts].sort((a, b) => b[1] - a[1]),
    max = frequencies[0]?.[1] || 1;
  const showDetail = (row, key) => setDetail({ id: row.id, key });
  const detailRow = allRows.find((r) => r.id === detail?.id);
  const sortBy = (key) =>
    setSort((s) => ({ key, dir: s.key === key ? -s.dir : 1 }));
  const actions = (row) => (
    <div className="fcc-actions">
      <button className="btn-secondary" onClick={() => showDetail(row)}>
        Detalle<span className="sr-only"> de {row.nombre}</span>
      </button>
      <button className="btn-ghost" onClick={() => onStart(row.id)}>
        Controlar<span className="sr-only"> {row.nombre}</span>
      </button>
    </div>
  );
  const activeFilterCount = [
    site,
    vehicle,
    search.trim(),
    state,
    tab === "daily" ? compliance : "",
  ].filter(Boolean).length;
  const clearFilters = () => {
    setSite("");
    setVehicle("");
    setSearch("");
    setState("");
    setCompliance("");
  };
  const isFullscreen = fullscreen && tab === "daily";
  const isCompact = isFullscreen || (dashboardHidden && tab === "daily");
  return (
    <section
      className={`fcc${isFullscreen ? " fcc-fullscreen" : isCompact ? " fcc-compact" : ""}`}
      aria-label="Tablero de checklists de flota"
    >
      {isCompact ? (
        <div className="fcc-fs-bar">
          {isFullscreen ? (
            <div className="fcc-fs-title">
              <strong>Comparativa · Control de flota</strong>
              <small>{visible.length} unid.</small>
            </div>
          ) : (
            <div
              className="fcc-mini-tabs"
              role="tablist"
              aria-label="Vistas de checklist"
            >
              {[
                ["daily", `Control (${visible.length})`],
                ["history", "Historial"],
                ["metrics", "Indicadores"],
              ].map(([id, label]) => (
                <button
                  role="tab"
                  id={`fcc-tab-${id}`}
                  aria-controls={`fcc-panel-${id}`}
                  aria-selected={tab === id}
                  key={id}
                  onClick={() => setTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <select
            aria-label="Sede del tablero"
            value={site}
            onChange={(e) => {
              setSite(e.target.value);
              setVehicle("");
            }}
          >
            <option value="">Todas las sedes</option>
            {sites.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <select
            aria-label="Vehículo del tablero"
            value={vehicle}
            onChange={(e) => setVehicle(e.target.value)}
          >
            <option value="">Todos los vehículos</option>
            {vehicles
              .filter((v) => !site || String(v.sede_id ?? "none") === site)
              .map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nombre}
                </option>
              ))}
          </select>
          <input
            type="search"
            className="fcc-search"
            placeholder="Vehículo o patente…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Estado operativo"
            value={state}
            onChange={(e) => setState(e.target.value)}
          >
            <option value="">Todos los estados</option>
            {[...new Set(allRows.map((r) => r.estado).filter(Boolean))]
              .sort()
              .map((s) => (
                <option key={s} value={s}>
                  {statusLabel(s)}
                </option>
              ))}
          </select>
          <select
            aria-label="Cumplimiento hoy"
            value={compliance}
            onChange={(e) => setCompliance(e.target.value)}
          >
            <option value="">Cumplimiento: Todos</option>
            <option value="pending">Pendientes hoy</option>
            <option value="done">Controlados hoy</option>
          </select>
          {activeFilterCount > 0 && (
            <button type="button" className="btn-ghost" onClick={clearFilters}>
              <X size={12} /> Limpiar ({activeFilterCount})
            </button>
          )}
          <div className="fcc-fs-actions">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setSort({ key: "priority", dir: -1 })}
            >
              Alertas
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => onStart(vehicle)}
            >
              <Plus size={13} /> Checklist
            </button>
            <button className="btn-secondary" onClick={load} disabled={busy} title="Actualizar tablero">
              <RefreshCw size={13} />
            </button>
            {isFullscreen ? (
              <button
                type="button"
                className="btn-primary"
                onClick={() => setFullscreen(false)}
              >
                <Minimize2 size={14} /> Salir de pantalla completa
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setFullscreen(true)}
                >
                  <Maximize2 size={13} /> Pantalla completa
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  aria-expanded={false}
                  onClick={() => setDashboardHidden(false)}
                  style={{ color: "var(--phosphor)", borderColor: "rgba(57,255,20,0.35)" }}
                >
                  <ChevronDown size={13} /> Desplegar todo
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="fcc-top-fixed">
          <PageHeader
            title="Control de flota"
            subtitle="Control vehicular multisede · Flota general y gran porte"
            icon={Car}
          >
            {tab === "daily" && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => setFullscreen(true)}
              >
                <Maximize2 size={15} /> Pantalla completa
              </button>
            )}
            {tab === "daily" && (
              <button
                type="button"
                className="btn-ghost"
                aria-expanded={true}
                onClick={() => setDashboardHidden(true)}
              >
                <ChevronUp size={15} /> Replegar todo
              </button>
            )}
            <button className="btn-secondary" onClick={load} disabled={busy}>
              <RefreshCw size={15} /> Actualizar tablero
            </button>
            <button className="btn-primary" onClick={() => onStart(vehicle)}>
              <Plus size={16} /> Nuevo checklist
            </button>
          </PageHeader>
          <div className="fcc-tabs" role="tablist" aria-label="Vistas de checklist">
            {[
              ["daily", "Control diario"],
              ["history", "Historial"],
              ["metrics", "Indicadores"],
            ].map(([id, label]) => (
              <button
                role="tab"
                id={`fcc-tab-${id}`}
                aria-controls={`fcc-panel-${id}`}
                aria-selected={tab === id}
                key={id}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="fcc-filters">
            <label>
              Sede
              <select
                aria-label="Sede del tablero"
                value={site}
                onChange={(e) => {
                  setSite(e.target.value);
                  setVehicle("");
                }}
              >
                <option value="">Todas las sedes</option>
                {sites.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Vehículo
              <select
                aria-label="Vehículo del tablero"
                value={vehicle}
                onChange={(e) => setVehicle(e.target.value)}
              >
                <option value="">Todos los vehículos</option>
                {vehicles
                  .filter((v) => !site || String(v.sede_id ?? "none") === site)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nombre}
                    </option>
                  ))}
              </select>
            </label>
            <label className="fcc-search">
              Buscar
              <input
                type="search"
                placeholder="Vehículo o patente…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <label>
              Estado operativo
              <select value={state} onChange={(e) => setState(e.target.value)}>
                <option value="">Todos los estados</option>
                {[...new Set(allRows.map((r) => r.estado).filter(Boolean))]
                  .sort()
                  .map((s) => (
                    <option key={s} value={s}>
                      {statusLabel(s)}
                    </option>
                  ))}
              </select>
            </label>
            {tab === "daily" && (
              <label>
                Cumplimiento hoy
                <select
                  value={compliance}
                  onChange={(e) => setCompliance(e.target.value)}
                >
                  <option value="">Todos</option>
                  <option value="pending">Pendientes</option>
                  <option value="done">Controlados</option>
                </select>
              </label>
            )}
            {activeFilterCount > 0 && (
              <button
                type="button"
                className="btn-ghost"
                onClick={clearFilters}
                style={{ minHeight: 38 }}
              >
                <X size={13} /> Limpiar ({activeFilterCount})
              </button>
            )}
          </div>
        </div>
      )}
      {error ? (
        <p role="alert" className="fcc-error">
          No se pudo completar el tablero: {error}. Usá Actualizar tablero para
          reintentar.
        </p>
      ) : busy || !safe ? (
        <p role="status" className="fcc-empty">
          Cargando controles…
        </p>
      ) : (
        <div
          role="tabpanel"
          id={`fcc-panel-${tab}`}
          aria-labelledby={`fcc-tab-${tab}`}
        >
          {tab === "daily" ? (
            <>
              {!isCompact && (
                <div className="fcc-dashboard-summary">
                  <div className="fcc-section-header">
                    <h2>
                      Situación actual <small>{fleetDate(today)}</small>
                    </h2>
                    <span className="fcc-muted">
                      Según los filtros seleccionados
                    </span>
                  </div>
                  <div className="fcc-kpis">
                    {[
                      [
                        "Disponibilidad operativa",
                        `${visible.filter((r) => ["operativo", "operativo_condicionado"].includes(r.estado)).length}/${visible.length}`,
                        visible.some((r) => r.estado === "operativo_condicionado")
                          ? `${visible.filter((r) => r.estado === "operativo_condicionado").length} condicionados · En servicio`
                          : "Estado de la ficha",
                        "success",
                      ],
                      [
                        "Cumplimiento diario",
                        `${controlled}/${visible.length}`,
                        "Unidades controladas hoy",
                        "success",
                      ],
                      [
                        "Controles pendientes",
                        visible.length - controlled,
                        "Unidades sin control hoy",
                        "warning",
                      ],
                      [
                        "Tickets abiertos",
                        open.length,
                        "Estado actual de tickets",
                        "warning",
                      ],
                      [
                        "Tickets críticos",
                        critical,
                        "Abiertos de prioridad crítica",
                        "danger",
                      ],
                    ].map(([label, value, hint, tone]) => (
                      <article key={label} className={`fcc-kpi fcc-${tone}`}>
                        <p>{label}</p>
                        <strong>{value}</strong>
                        <small>{hint}</small>
                      </article>
                    ))}
                  </div>
                  <p className="fcc-muted">
                    Cumplimiento por unidad única, incluso en reparación. Completar
                    un checklist no cambia el estado operativo ni habilita el
                    vehículo.
                  </p>
                </div>
              )}
              <section
                className="fcc-panel fcc-daily-list-panel"
                style={isCompact ? { marginTop: 0 } : undefined}
              >
                {!isCompact && (
                  <div className="fcc-section-header">
                    <h3>
                      Estado por vehículo <small>{visible.length} unidades</small>
                    </h3>
                    <div className="fcc-actions">
                      <button
                        className="btn-ghost"
                        onClick={() => setSort({ key: "priority", dir: -1 })}
                      >
                        Priorizar alertas
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => setDashboardHidden(true)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <ChevronUp size={13} /> Replegar todo
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        onClick={() => setFullscreen(true)}
                        style={{
                          color: "var(--phosphor)",
                          borderColor: "rgba(57,255,20,0.35)",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <Maximize2 size={13} /> Pantalla completa
                      </button>
                    </div>
                  </div>
                )}
                <div className="fcc-table-scroll fcc-desktop">
                  <table>
                    <thead>
                      <tr>
                        {[
                          ["nombre", "Vehículo"],
                          ["plate", "Patente"],
                          ["site", "Sede"],
                          ["estado", "Estado operativo"],
                          ["last", "Último control"],
                          ["result", "Resultado"],
                          ["controlled", "Cumplimiento diario"],
                        ].map(([key, label]) => (
                          <th
                            key={key}
                            scope="col"
                            aria-sort={
                              sort.key === key
                                ? sort.dir === 1
                                  ? "ascending"
                                  : "descending"
                                : "none"
                            }
                          >
                            <button onClick={() => sortBy(key)}>
                              {label}
                              <ArrowUpDown size={12} />
                            </button>
                          </th>
                        ))}
                        <th scope="col">Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sorted.map((row) => (
                        <tr
                          key={row.id}
                          className={row.priority >= 100 ? "fcc-alert-row" : ""}
                        >
                          <th scope="row">
                            <strong>{row.nombre}</strong>
                            {row.critical > 0 && (
                              <small className="fcc-critical-text">
                                {row.critical} tickets críticos
                              </small>
                            )}
                          </th>
                          <td>{row.plate}</td>
                          <td>{row.site}</td>
                          <td>
                            <Badge value={row.estado} />
                            {row.workshopProvider && (
                              <small>
                                {row.workshopProvider}
                                {row.workshopDate
                                  ? ` · ${fleetDate(row.workshopDate)}`
                                  : ""}
                              </small>
                            )}
                          </td>
                          <td>
                            {row.last
                              ? checklistDateTime(
                                  row.last.creado_at || row.last.fecha,
                                )
                              : "Sin registro"}
                          </td>
                          <td>
                            {row.last ? (
                              <Badge value={row.last.estado} />
                            ) : (
                              "Sin registro"
                            )}
                          </td>
                          <td>
                            <Badge
                              value={row.controlled ? "completo" : "pendiente"}
                            >
                              {row.controlled
                                ? "Controlado hoy"
                                : "Pendiente hoy"}
                            </Badge>
                          </td>
                          <td>{actions(row)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="fcc-mobile">
                  {sorted.map((row) => (
                    <article
                      key={row.id}
                      className={`fcc-vehicle-card ${row.priority >= 100 ? "fcc-alert-row" : ""}`}
                    >
                      <h3>{row.nombre}</h3>
                      <p>
                        {row.plate} · {row.site}
                      </p>
                      <div className="fcc-detail-summary">
                        <div>
                          Estado
                          <Badge value={row.estado} />
                        </div>
                        <div>
                          Hoy
                          <Badge
                            value={row.controlled ? "completo" : "pendiente"}
                          >
                            {row.controlled ? "Controlado" : "Pendiente"}
                          </Badge>
                        </div>
                      </div>
                      <p>
                        Último control:{" "}
                        {row.last
                          ? checklistDateTime(
                              row.last.creado_at || row.last.fecha,
                            )
                          : "Sin registro"}
                      </p>
                      <p>
                        Resultado:{" "}
                        {row.last
                          ? statusLabel(row.last.estado)
                          : "Sin registro"}
                      </p>
                      {row.critical > 0 && (
                        <p className="fcc-critical-text">
                          {row.critical} tickets críticos abiertos
                        </p>
                      )}
                      {actions(row)}
                    </article>
                  ))}
                </div>
                {!visible.length && (
                  <p className="fcc-empty">
                    No hay vehículos para los filtros seleccionados.
                  </p>
                )}
              </section>
            </>
          ) : (
            <>
              <div className="fcc-period">
                <div>
                  <h2>Período histórico</h2>
                  <p>
                    Las fechas siguientes afectan únicamente a los controles
                    históricos.
                  </p>
                </div>
                <label>
                  Desde
                  <input
                    type="date"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                </label>
                <label>
                  Hasta
                  <input
                    type="date"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                </label>
              </div>
              {!validRange ? (
                <p role="alert">
                  Seleccioná un período válido: Desde debe ser anterior o igual
                  a Hasta.
                </p>
              ) : tab === "history" ? (
                <section className="fcc-panel">
                  <h3>Historial del período ({period.length})</h3>
                  {period
                    .slice((historyPage - 1) * 30, historyPage * 30)
                    .map((c) => (
                      <button
                        className="fcc-history-row"
                        key={c.key}
                        onClick={() =>
                          showDetail(
                            allRows.find(
                              (r) => String(r.id) === String(c.activo_id),
                            ),
                            c.key,
                          )
                        }
                      >
                        <ClipboardCheck size={18} />
                        <span>
                          <strong>
                            {
                              vehicles.find(
                                (v) => String(v.id) === String(c.activo_id),
                              )?.nombre
                            }
                          </strong>
                          <small>
                            {checklistDateTime(c.creado_at || c.fecha)} ·{" "}
                            {c.conductor || "Sin responsable"}
                          </small>
                        </span>
                        <Badge value={c.estado} />
                        <span>Ver detalle →</span>
                      </button>
                    ))}
                  {!period.length && (
                    <p className="fcc-empty">
                      Sin controles registrados en el período seleccionado.
                    </p>
                  )}
                  {period.length > 30 && (
                    <div className="fcc-actions">
                      <button
                        disabled={historyPage === 1}
                        onClick={() => setHistoryPage((p) => p - 1)}
                      >
                        Anterior
                      </button>
                      <span>
                        Página {historyPage} de {Math.ceil(period.length / 30)}
                      </span>
                      <button
                        disabled={historyPage * 30 >= period.length}
                        onClick={() => setHistoryPage((p) => p + 1)}
                      >
                        Siguiente
                      </button>
                    </div>
                  )}
                </section>
              ) : (
                <>
                  <div className="fcc-kpis fcc-historical">
                    {[
                      ["Controles del período", period.length],
                      [
                        "Unidades con controles",
                        new Set(period.map((c) => String(c.activo_id))).size,
                      ],
                      [
                        "Controles con novedades",
                        period.filter(hasFindings).length,
                      ],
                    ].map(([label, value]) => (
                      <article className="fcc-kpi" key={label}>
                        <p>{label}</p>
                        <strong>{value}</strong>
                      </article>
                    ))}
                  </div>
                  <section className="fcc-panel">
                    <h3>Incidencias frecuentes del período</h3>
                    <p className="fcc-muted">
                      Cantidad de respuestas no conformes por punto; no equivale
                      a tickets únicos.
                    </p>
                    {frequencies.length ? (
                      <div className="fcc-bars">
                        {frequencies.map(([label, n]) => (
                          <div className="fcc-bar-row" key={label}>
                            <span>{label}</span>
                            <div className="fcc-bar-track" aria-hidden="true">
                              <div style={{ width: `${(n / max) * 100}%` }} />
                            </div>
                            <strong aria-label={`${n} incidencias`}>{n}</strong>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="fcc-empty">
                        Sin no conformidades registradas en el período.
                      </p>
                    )}
                  </section>
                </>
              )}
              {tab === "metrics" && (
                <Matrix rows={visible} today={today} onDetail={showDetail} />
              )}
            </>
          )}
        </div>
      )}
      {detailRow && !busy && safe && (
        <Detail
          key={`${detailRow.id}-${detail.key || ""}`}
          row={detailRow}
          initialKey={detail.key}
          tickets={tickets}
          onClose={() => setDetail(null)}
          onStart={onStart}
          onOpenVehicle={onOpenVehicle}
        />
      )}
    </section>
  );
}
