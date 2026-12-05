import {
  FLEET_TZ,
  closedTicket,
  effectiveVehicleState,
  fleetToday,
  parseVehicleStateNotes,
} from "./flotaModel";
import { GENERAL_VEHICLE_ITEMS } from "./generalVehicleChecklist";
import { AIRPORT_ITEMS } from "./airportChecklist";
export const controlDay = (value) =>
  !value
    ? ""
    : /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? value
      : new Intl.DateTimeFormat("en-CA", { timeZone: FLEET_TZ }).format(
          new Date(value),
        );
export const controlTime = (c) => c.creado_at || c.created_at || c.fecha;
export const controlAuthor = (c) =>
  c.conductor || c.responsable || c.visitante || "Sin responsable registrado";
export const RESULT_META = {
  apto: ["Apto", "good"],
  observado: ["Observado", "warn"],
  no_apto: ["No apto", "bad"],
  pendiente: ["Sin determinar", "muted"],
  sin_registro: ["Sin registro", "muted"],
  no_exigible: ["No exigible", "off"],
};
export function controlResult(c) {
  const values = Object.values(c.respuestas || {});
  if (
    values.includes("critico") ||
    c.estado === "no_apto" ||
    (c.resultado && / · critico:/.test(c.observaciones || ""))
  )
    return "no_apto";
  if (
    values.some((v) => ["nc", "observado"].includes(v)) ||
    ["observado", "con_novedades"].includes(c.estado || c.resultado)
  )
    return "observado";
  if (["apto", "sin_novedades"].includes(c.estado || c.resultado))
    return "apto";
  return "pendiente";
}
export function controlItems(c) {
  const config =
    c.plantilla === "control_diario_general" || !c.resultado
      ? GENERAL_VEHICLE_ITEMS
      : AIRPORT_ITEMS;
  const labels = new Map(config.map((i) => [i.id, i.label]));
  const weight = { critico: 0, nc: 1, observado: 1, ok: 2, na: 3 };
  return Object.entries(c.respuestas || {})
    .map(([id, value]) => ({
      id,
      label: labels.get(id) || id.replaceAll("_", " "),
      value,
      detail: c.observaciones_puntos?.[id],
    }))
    .sort((a, b) => (weight[a.value] ?? 4) - (weight[b.value] ?? 4));
}
export function vehicleControls(report) {
  return [...(report.checks || [])].sort((a, b) =>
    String(controlTime(b) || "").localeCompare(String(controlTime(a) || "")),
  );
}
export function controlCalendar(
  checks,
  count = 10,
  today = fleetToday(),
  requiredDays = null,
  createdAt = null,
) {
  const days = Array.from({ length: count }, (_, i) => {
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() - count + 1 + i);
    const key = date.toISOString().slice(0, 10);
    const controls = checks.filter((c) => controlDay(controlTime(c)) === key);
    const required =
      createdAt && key < controlDay(createdAt)
        ? false
        : Array.isArray(requiredDays)
          ? requiredDays.includes(date.getUTCDay())
          : null;
    const rank = { no_apto: 3, observado: 2, pendiente: 1, apto: 0 };
    const result = controls.length
      ? controls.map(controlResult).sort((a, b) => rank[b] - rank[a])[0]
      : required === false
        ? "no_exigible"
        : "sin_registro";
    return { date: key, controls, required, result };
  });
  const due = days.filter((d) => d.required === true),
    done = due.filter((d) => d.controls.length);
  return {
    days,
    due: due.length,
    done: done.length,
    missing: due.length - done.length,
    percent: due.length ? Math.round((done.length / due.length) * 100) : null,
    registered: days.filter((d) => d.controls.length).length,
  };
}
export function operativeState(report) {
  const v = report.vehicle || {},
    open = (report.tickets || []).filter((t) => !closedTicket(t)),
    critical = open.filter((t) => t.prioridad === "critica"),
    notes = parseVehicleStateNotes(v.estado_notas),
    effective = effectiveVehicleState(v, open);
  if (["baja", "fuera_servicio", "no_operativo"].includes(effective))
    return {
      label: "Fuera de servicio",
      tone: "bad",
      reason: notes.motivo || "Restricción registrada en la ficha",
      date: v.estado_cambiado_at,
    };
  if (effective === "en_reparacion")
    return {
      label: "En reparación",
      tone: "bad",
      provider: notes.proveedor_nombre || null,
      entryDate: notes.fecha_ingreso || null,
      reason: notes.motivo || "Ingreso registrado en proveedor",
      date: v.estado_cambiado_at,
    };
  if (effective === "operativo_condicionado")
    return {
      label: "Operativo condicionado",
      tone: critical.length ? "bad" : "warn",
      reason:
        notes.motivo ||
        (critical.length
          ? "Tiene tickets críticos abiertos sin ingreso a proveedor."
          : "Tiene tickets abiertos pendientes sin ingreso a proveedor."),
      date: v.estado_cambiado_at,
    };
  if (effective === "operativo")
    return {
      label: "Operativo",
      tone: "good",
      reason: notes.motivo || null,
      date: v.estado_cambiado_at,
    };
  return {
    label: "Estado no determinado",
    tone: "muted",
    reason: notes.motivo || null,
    date: v.estado_cambiado_at,
  };
}
export function fleetEvents(report) {
  const all = [
    ...(report.checks || []).map((c) => ({
      id: `c-${c.id || controlTime(c)}`,
      date: controlTime(c),
      kind: "Checklist",
      title: RESULT_META[controlResult(c)][0],
      record: c,
    })),
    ...(report.tickets || []).map((t) => ({
      id: `t-${t.id}`,
      date: t.created_at,
      kind: "Ticket",
      title: `#${t.numero || t.id} · ${t.descripcion}`,
      record: t,
    })),
    ...(report.news || []).concat(report.scaleReports || []).map((n) => ({
      id: `n-${n.id}`,
      date: n.fecha_reporte,
      kind: "Novedad",
      title: n.descripcion,
      record: n,
    })),
    ...(report.plans || []).flatMap((p) =>
      (p.executions || []).map((e) => ({
        id: `e-${e.id}`,
        date: e.fecha,
        kind: "Mantenimiento",
        title: p.nombre,
        record: e,
      })),
    ),
    ...(report.tickets || [])
      .filter(
        (t) => ["resuelto", "cerrado"].includes(t.estado) && t.fecha_cierre,
      )
      .map((t) => ({
        id: `r-${t.id}`,
        date: t.fecha_cierre,
        kind: "Intervención",
        title: `Ticket #${t.numero || t.id} · ${t.trabajo_realizado || t.descripcion}`,
        record: t,
      })),
    ...(report.documentation || [])
      .filter((d) => d.updated_at)
      .map((d) => ({
        id: `d-${d.id}`,
        date: d.updated_at,
        kind: "Documentación",
        title: d.titulo,
        record: d,
      })),
    ...(report.stateHistory || []).map((h) => ({
      id: `s-${h.id}`,
      date: h.fecha,
      kind:
        auditData(h).antes?.estado !== auditData(h).despues?.estado
          ? "Cambio de estado"
          : "Actualización de ficha",
      title: auditData(h).motivo || "Actualización de ficha",
      record: { ...h, ...auditData(h) },
    })),
  ];
  if (report.vehicle?.km_lectura_fecha)
    all.push({
      id: "km-ficha",
      date: report.vehicle.km_lectura_fecha,
      kind: "Kilometraje",
      title: `${report.vehicle.km_actual} km`,
      record: report.vehicle,
    });
  return all
    .filter((e) => e.date)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

export function auditData(row) {
  try {
    return JSON.parse(row.observacion.slice(row.observacion.indexOf("::") + 2));
  } catch {
    return { motivo: row.observacion };
  }
}
export function stateReason(value) {
  try {
    return JSON.parse(value).motivo || value;
  } catch {
    return value;
  }
}
export function controlTickets(control, tickets = []) {
  const ids = Object.values(control.observaciones_puntos || {})
    .map((d) => d?.ticket_id)
    .filter(Boolean);
  return tickets.filter(
    (t) =>
      ids.includes(t.id) ||
      String(control.observaciones || "").includes(`(ticket ${t.id})`),
  );
}
export function ticketFindings(ticket, report) {
  const findings = (report.findings || []).filter(
    (h) => auditData(h).ticket_id === ticket.id,
  );
  const ids = new Set(findings.map((h) => h.id));
  const legacy = (report.checks || []).filter(
    (c) =>
      controlTickets(c, [ticket]).length &&
      !Object.values(c.observaciones_puntos || {}).some((d) =>
        ids.has(d?.hallazgo_id),
      ) &&
      ![...ids].some((id) =>
        String(c.observaciones || "").includes(`[hallazgo ${id}]`),
      ),
  );
  return [
    ...findings,
    ...legacy.map((c) => ({ id: c.id, fecha: controlTime(c) })),
  ];
}
export function displayFleetText(value, tickets = []) {
  let text = String(value || "")
    .replace(/\[CHECKLIST:[^\]]+\]\s*/g, "")
    .replace(/\s*\[hallazgo [^\]]+\]/g, "");
  for (const t of tickets)
    text = text.replaceAll(
      `(ticket ${t.id})`,
      `(ticket #${t.numero || "asociado"})`,
    );
  return text;
}
