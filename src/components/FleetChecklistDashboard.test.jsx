import React from "react";
import { beforeEach, it, expect, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  within,
  cleanup,
} from "@testing-library/react";
import FleetChecklistDashboard from "./FleetChecklistDashboard";
import { fleetToday } from "../lib/flotaModel";
const mock = vi.hoisted(() => ({ scope: null, fail: false, assets: vi.fn() }));
vi.mock("../lib/auth", () => ({
  useAuth: () => ({ allowedSedeIds: mock.scope }),
}));
vi.mock("../lib/queries", () => ({ getActivos: mock.assets }));
vi.mock("../lib/supabase", () => ({
  supabase: {
    from: (table) => {
      const q = {
        table,
        select: () => q,
        in: () => q,
        like: () => q,
        order: () => q,
      };
      return q;
    },
  },
}));
vi.mock("../lib/flotaReportData", () => ({
  readAll: async (q) => {
    if (mock.fail) throw Error("Sin conexión");
    return q.table === "mnt_tickets"
      ? [
          {
            id: "t",
            activo_id: "two",
            estado: "abierto",
            prioridad: "critica",
            descripcion: "Frenos",
          },
        ]
      : [1, 2].map((n) => ({
          id: n,
          activo_id: "one",
          fecha: new Date().toISOString(),
          observacion:
            "CHECKLIST_VEHICULO::" +
            JSON.stringify({
              activo_id: "one",
              respuestas: { frenos: "observado" },
              estado: "observado",
            }),
        }));
  },
}));
vi.mock("../lib/airportChecklistApi", () => ({
  loadAirportHistory: async () => [],
  loadAirportPhotos: async () => [],
}));
beforeEach(() => {
  cleanup();
  localStorage.clear();
  vi.stubGlobal("React", React);
  mock.scope = null;
  mock.fail = false;
  mock.assets.mockReset();
  mock.assets.mockResolvedValue([
    {
      id: "one",
      nombre: "Unidad Córdoba",
      dominio: "AA123BB",
      sede_id: 21,
      sede_nombre: "Córdoba",
      estado: "operativo",
    },
    {
      id: "two",
      nombre: "Unidad Salta",
      sede_id: 20,
      sede_nombre: "Salta",
      estado: "en_reparacion",
    },
  ]);
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});
it("cuenta unidades únicas, conserva fecha actual y separa el período histórico", async () => {
  render(<FleetChecklistDashboard onStart={() => {}} />);
  await screen.findByRole("heading", { name: /Situación actual/ });
  expect(screen.getAllByText("1/2")).toHaveLength(2);
  fireEvent.click(screen.getByRole("tab", { name: "Historial" }));
  expect(screen.getByText("Historial del período (2)")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Hasta"), {
    target: { value: "2020-01-01" },
  });
  expect(screen.getByRole("alert")).toHaveTextContent("período válido");
  fireEvent.click(screen.getByRole("tab", { name: "Control diario" }));
  expect(screen.getAllByText("1/2")).toHaveLength(2);
  expect(screen.queryByLabelText("Hasta")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Sede del tablero"), {
    target: { value: "20" },
  });
  expect(screen.getAllByText("0/1")).toHaveLength(2);
  expect(
    screen.queryByRole("option", { name: "Unidad Córdoba" }),
  ).not.toBeInTheDocument();

  fireEvent.click(screen.getAllByRole("button", { name: /Replegar todo/i })[0]);
  expect(
    screen.queryByRole("heading", { name: /Situación actual/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Control de flota" }),
  ).not.toBeInTheDocument();
  expect(screen.getByLabelText("Sede del tablero")).toBeInTheDocument();
  expect(screen.getByRole("table")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: /Desplegar todo/i }));
  expect(
    screen.getByRole("heading", { name: /Situación actual/ }),
  ).toBeInTheDocument();

  fireEvent.click(
    screen.getAllByRole("button", { name: /^Pantalla completa$/i })[0],
  );
  expect(screen.getByText("Comparativa · Control de flota")).toBeInTheDocument();
  expect(screen.getByLabelText("Sede del tablero")).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: /Salir de pantalla completa/i }),
  );
  expect(
    screen.queryByText("Comparativa · Control de flota"),
  ).not.toBeInTheDocument();
});
it("prioriza críticos, busca patente y abre el detalle con respuestas reales", async () => {
  const start = vi.fn();
  render(<FleetChecklistDashboard onStart={start} />);
  await screen.findByRole("heading", { name: /Situación actual/ });
  const table = screen.getByRole("table");
  expect(within(table).getAllByRole("row")[1]).toHaveTextContent(
    "Unidad Salta",
  );
  fireEvent.change(screen.getByPlaceholderText("Vehículo o patente…"), {
    target: { value: "AA123" },
  });
  expect(within(table).queryByText("Unidad Salta")).not.toBeInTheDocument();
  fireEvent.click(
    within(table).getByRole("button", { name: "Detalle de Unidad Córdoba" }),
  );
  expect(screen.getByRole("dialog")).toHaveTextContent(
    "Verificación de frenos",
  );
  expect(screen.getByRole("dialog")).toHaveTextContent("No conforme");
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Realizar control",
    }),
  );
  expect(start).toHaveBeenCalledWith("one");
});
it("muestra barras y matriz sin interpretar futuro como pendiente", async () => {
  render(<FleetChecklistDashboard onStart={() => {}} />);
  await screen.findByRole("heading", { name: /Situación actual/ });
  fireEvent.click(screen.getByRole("tab", { name: "Indicadores" }));
  expect(screen.getByText("Verificación de frenos")).toBeInTheDocument();
  expect(screen.getByLabelText("2 incidencias")).toBeInTheDocument();
  expect(
    screen.getByRole("table", {
      name: "Cumplimiento diario por sede y vehículo",
    }),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Vista"), {
    target: { value: "month" },
  });
  expect(screen.getByLabelText("Fecha de referencia")).toHaveValue(
    fleetToday(),
  );
  fireEvent.change(screen.getByLabelText("Fecha de referencia"), {
    target: { value: "2099-01-01" },
  });
  expect(
    screen
      .getAllByRole("button", { name: /Fecha futura/ })
      .every((b) => b.disabled),
  ).toBe(true);
});
it("no consulta activos con alcance vacío y no muestra datos al fallar", async () => {
  mock.scope = [];
  const { unmount } = render(<FleetChecklistDashboard onStart={() => {}} />);
  await screen.findByText("No hay vehículos para los filtros seleccionados.");
  expect(mock.assets).not.toHaveBeenCalled();
  unmount();
  mock.scope = null;
  mock.fail = true;
  render(<FleetChecklistDashboard onStart={() => {}} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Sin conexión");
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
});
