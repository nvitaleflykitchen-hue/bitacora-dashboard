import {
  FLEET_TZ,
  closedTicket,
  effectiveVehicleState,
  parseVehicleStateNotes,
  vehicleIdentity,
} from "./flotaModel";
import { GENERAL_VEHICLE_ITEMS } from "./generalVehicleChecklist";
import { AIRPORT_ITEMS } from "./airportChecklist";

const labels = {
  no_apto: "No apto",
  en_reparacion: "En reparación",
  operativo_condicionado: "Operativo condicionado",
  con_novedades: "Con novedades",
  sin_novedades: "Sin novedades",
  operativo: "Operativo",
  observado: "Observado",
  apto: "Apto",
  pendiente: "Pendiente",
  critico: "Crítico",
  critica: "Crítica",
  ok: "Conforme",
  nc: "No conforme",
  na: "No aplica",
  baja: "Fuera de servicio",
};
export const statusLabel = (value) =>
  labels[value] ||
  (value
    ? String(value)
        .replaceAll("_", " ")
        .replace(/^./, (c) => c.toUpperCase())
    : "Sin informar");
export const itemLabel = (id, source) =>
  (source === "airport" ? AIRPORT_ITEMS : GENERAL_VEHICLE_ITEMS).find(
    (i) => i.id === id,
  )?.label || statusLabel(id);
export function controlDay(value) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat("en-CA", { timeZone: FLEET_TZ }).format(date);
}
export function normalizeChecks(visits, airport) {
  return [
    ...visits.flatMap((row) => {
      try {
        const payload = JSON.parse(
          row.observacion.slice("CHECKLIST_VEHICULO::".length),
        );
        return [
          {
            ...payload,
            activo_id: row.activo_id || payload.activo_id,
            id: row.id,
            key: `general-${row.id}`,
            source: "general",
            creado_at: row.fecha,
            fecha: controlDay(payload.fecha_control || row.fecha),
          },
        ];
      } catch {
        return [];
      }
    }),
    ...airport.map((c) => ({
      ...c,
      key: `airport-${c.id}`,
      source: "airport",
      conductor: c.responsable,
      estado: c.resultado,
      fecha: controlDay(c.fecha || c.creado_at),
    })),
  ].sort(
    (a, b) =>
      String(b.creado_at || b.fecha).localeCompare(
        String(a.creado_at || a.fecha),
      ) || b.key.localeCompare(a.key),
  );
}
export const hasFindings = (c) =>
  Object.values(c.respuestas || {}).some((a) =>
    ["nc", "observado", "critico"].includes(a),
  );
export function vehicleRows(vehicles, checks, tickets, today) {
  const byVehicle = new Map(),
    byTickets = new Map();
  checks.forEach((c) => {
    const id = String(c.activo_id);
    if (!byVehicle.has(id)) byVehicle.set(id, []);
    byVehicle.get(id).push(c);
  });
  tickets
    .filter((t) => !closedTicket(t))
    .forEach((t) => {
      const id = String(t.activo_id);
      if (!byTickets.has(id)) byTickets.set(id, []);
      byTickets.get(id).push(t);
    });
  return vehicles.map((v) => {
    const history = byVehicle.get(String(v.id)) || [],
      open = byTickets.get(String(v.id)) || [];
    const last = history[0],
      controlled = history.some((c) => c.fecha === today),
      critical = open.filter((t) => t.prioridad === "critica").length,
      estado = effectiveVehicleState(v, open),
      notes = parseVehicleStateNotes(v.estado_notas);
    return {
      ...v,
      estado,
      workshopProvider:
        estado === "en_reparacion" ? notes.proveedor_nombre || null : null,
      workshopDate:
        estado === "en_reparacion" ? notes.fecha_ingreso || null : null,
      plate: vehicleIdentity(v).dominio || "Sin patente",
      site: v.sede_nombre || v.sede || "Sin sede",
      history,
      last,
      controlled,
      open,
      critical,
      priority:
        (estado === "no_apto" || last?.estado === "no_apto" || critical
          ? 100
          : 0) +
        (!controlled ? 10 : 0) +
        (estado === "en_reparacion"
          ? 2
          : estado === "operativo_condicionado"
            ? 1
            : 0),
    };
  });
}
export function calendarDays(anchor, mode) {
  const date = new Date(`${anchor}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return [];
  if (mode === "month") date.setUTCDate(1);
  else date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  const count =
    mode === "month"
      ? new Date(
          Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
        ).getUTCDate()
      : 7;
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(date);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}
export function linkedTicketIds(check) {
  const ids = Object.values(check?.observaciones_puntos || {})
    .map((p) => p?.ticket_id)
    .filter(Boolean);
  // Airport records retain the explicit ticket reference in their saved observations.
  for (const match of String(check?.observaciones || "").matchAll(
    /\(ticket ([a-f\d-]{36})\)/gi,
  ))
    ids.push(match[1]);
  return new Set(ids.map(String));
}
