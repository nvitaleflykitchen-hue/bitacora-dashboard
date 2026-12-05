import { describe, it, expect } from "vitest";
import {
  controlCalendar,
  controlResult,
  controlItems,
  operativeState,
  controlTickets,
  fleetEvents,
} from "./fleetVehicleDetail";
describe("ficha operativa de flota", () => {
  it("cuenta días únicos, respeta alta y días no exigibles y conserva el peor resultado diario", () => {
    const checks = [
      { created_at: "2026-12-02T10:00:00Z", estado: "apto" },
      { created_at: "2026-12-02T12:00:00Z", estado: "no_apto" },
    ];
    const c = controlCalendar(
      checks,
      7,
      "2026-12-03",
      [1, 2, 3, 4, 5],
      "2026-11-29T12:00:00Z",
    );
    expect(c).toMatchObject({ done: 1, due: 4, missing: 3, percent: 25 });
    expect(c.days.find((d) => d.date === "2026-12-02").result).toBe("no_apto");
    expect(c.days.find((d) => d.date === "2026-11-29").result).toBe(
      "no_exigible",
    );
    expect(c.days[0].result).toBe("no_exigible");
  });
  it("asigna los controles al día de Argentina", () => {
    const c = controlCalendar(
      [{ created_at: "2026-12-03T01:00:00Z", estado: "apto" }],
      2,
      "2026-12-03",
      [0, 1, 2, 3, 4, 5, 6],
    );
    expect(c.days[0].controls).toHaveLength(1);
    expect(c.days[1].result).toBe("sin_registro");
  });
  it("no convierte un checklist limpio en rehabilitación y distingue Operativo condicionado de En reparación", () => {
    expect(
      operativeState({
        vehicle: {
          estado: "en_reparacion",
          estado_notas:
            '{"motivo":"Frenos","proveedor_nombre":"Taller Norte","fecha_ingreso":"2026-12-05"}',
        },
        checks: [{ estado: "apto" }],
      }),
    ).toMatchObject({
      label: "En reparación",
      provider: "Taller Norte",
      entryDate: "2026-12-05",
      reason: "Frenos",
      tone: "bad",
    });
    expect(
      operativeState({
        vehicle: { estado: "operativo" },
        tickets: [{ estado: "abierto", prioridad: "critica" }],
      }),
    ).toMatchObject({
      label: "Operativo condicionado",
      tone: "bad",
    });
    expect(
      operativeState({
        vehicle: { estado: "operativo_condicionado" },
        tickets: [{ estado: "abierto", prioridad: "media" }],
      }),
    ).toMatchObject({
      label: "Operativo condicionado",
      tone: "warn",
    });
  });
  it("prioriza hallazgos y conserva claves históricas fuera de la configuración actual", () => {
    expect(
      controlItems({
        respuestas: { agua: "ok", otro_item: "critico", rampa: "na" },
      }).map((i) => i.id),
    ).toEqual(["otro_item", "agua", "rampa"]);
    expect(
      controlResult({
        resultado: "con_novedades",
        observaciones: "Frenos · critico: Falla",
        respuestas: { frenos: "nc" },
      }),
    ).toBe("no_apto");
  });
  it("enlaza tickets exactos en controles generales y aeroportuarios", () => {
    const tickets = [{ id: "uno" }, { id: "dos" }];
    expect(
      controlTickets(
        { observaciones_puntos: { agua: { ticket_id: "uno" } } },
        tickets,
      ),
    ).toEqual([tickets[0]]);
    expect(
      controlTickets({ observaciones: "Falla (ticket dos)" }, tickets),
    ).toEqual([tickets[1]]);
  });
  it("conserva apertura e intervención como acontecimientos distintos", () => {
    const events = fleetEvents({
      tickets: [
        {
          id: "t",
          numero: 1,
          estado: "resuelto",
          created_at: "2026-12-01",
          fecha_cierre: "2026-12-02",
        },
      ],
    });
    expect(events.map((e) => e.kind)).toEqual(["Intervención", "Ticket"]);
  });
});
