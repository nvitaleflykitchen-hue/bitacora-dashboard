import { describe, it, expect } from "vitest";
import {
  calendarDays,
  normalizeChecks,
  vehicleRows,
  linkedTicketIds,
  statusLabel,
} from "./fleetChecklistControl";
describe("control de flota", () => {
  it("normaliza fuentes, fecha argentina y ordena controles del mismo día por hora", () => {
    const checks = normalizeChecks(
      [
        {
          id: 1,
          activo_id: "v",
          fecha: "2026-12-05T01:00:00Z",
          observacion: 'CHECKLIST_VEHICULO::{"estado":"no_apto"}',
        },
        {
          id: 2,
          activo_id: "v",
          fecha: "2026-12-04T22:00:00Z",
          observacion: 'CHECKLIST_VEHICULO::{"estado":"apto"}',
        },
      ],
      [
        {
          id: 1,
          activo_id: "a",
          fecha: "2026-12-04",
          creado_at: "2026-12-04T20:00:00Z",
          resultado: "sin_novedades",
        },
      ],
    );
    expect(checks.map((c) => c.key)).toEqual([
      "general-1",
      "general-2",
      "airport-1",
    ]);
    expect(checks[0].fecha).toBe("2026-12-04");
    expect(checks[2].estado).toBe("sin_novedades");
  });
  it("separa estado operativo, resultado y cumplimiento por unidad única", () => {
    const checks = normalizeChecks(
      [
        {
          id: 1,
          activo_id: "v",
          fecha: "2026-12-04T20:00:00Z",
          observacion: 'CHECKLIST_VEHICULO::{"estado":"apto"}',
        },
        {
          id: 2,
          activo_id: "v",
          fecha: "2026-12-04T21:00:00Z",
          observacion: 'CHECKLIST_VEHICULO::{"estado":"apto"}',
        },
      ],
      [],
    );
    const rows = vehicleRows(
      [{ id: "v", nombre: "Unidad", estado: "en_reparacion" }],
      checks,
      [
        { activo_id: "v", estado: "abierto", prioridad: "critica" },
        { activo_id: "v", estado: "cerrado", prioridad: "critica" },
      ],
      "2026-12-04",
    );
    expect(rows[0]).toMatchObject({
      estado: "en_reparacion",
      controlled: true,
      critical: 1,
      last: { estado: "apto" },
    });
    expect(rows[0].history).toHaveLength(2);
    const conditioned = vehicleRows(
      [{ id: "c", nombre: "Unidad en calle", estado: "operativo" }],
      [],
      [{ activo_id: "c", estado: "abierto", prioridad: "alta" }],
      "2026-12-04",
    );
    expect(conditioned[0].estado).toBe("operativo_condicionado");
    expect(statusLabel("operativo_condicionado")).toBe(
      "Operativo condicionado",
    );
  });
  it("calendario semanal cruza año y mensual contempla febrero bisiesto", () => {
    expect(calendarDays("2027-01-01", "week")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(calendarDays("2024-02-20", "month")).toHaveLength(29);
    expect(calendarDays("", "month")).toEqual([]);
  });
  it("solo vincula tickets referenciados explícitamente", () => {
    const id = "b7f9669d-f118-45f1-9c59-c77ab33054a7";
    expect([
      ...linkedTicketIds({
        observaciones: `Frenos (ticket ${id})`,
        observaciones_puntos: { frenos: { ticket_id: id } },
      }),
    ]).toEqual([id]);
    expect(statusLabel("no_apto")).toBe("No apto");
  });
});
