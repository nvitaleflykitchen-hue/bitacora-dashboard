import React, { useState } from "react";
import { supabase } from "../lib/supabase";
import { closedTicket, fleetToday, parseVehicleStateNotes } from "../lib/flotaModel";
import TicketProveedor from "./TicketProveedor";

export default function FleetStateDialog({
  report,
  initialState = null,
  onClose,
  onSaved,
}) {
  const existingNotes = parseVehicleStateNotes(report.vehicle.estado_notas);
  const openTickets = (report.tickets || []).filter((t) => !closedTicket(t));
  const closed = (report.tickets || []).filter((t) =>
    ["resuelto", "cerrado"].includes(t.estado),
  );
  const [state, S] = useState(initialState || report.vehicle.estado),
    [reason, R] = useState(""),
    [evidence, E] = useState(""),
    [ticket, T] = useState(""),
    [openTicketId, O] = useState(openTickets[0]?.id || ""),
    [provider, P] = useState(
      existingNotes.proveedor_id || report.vehicle.proveedor_servicio_id || "",
    ),
    [entryDate, D] = useState(existingNotes.fecha_ingreso || fleetToday()),
    [busy, B] = useState(false),
    [error, X] = useState("");
  const rehabilitation =
    state === "operativo" && report.vehicle.estado !== "operativo";
  const inWorkshop = state === "en_reparacion";
  const sameState =
    state === report.vehicle.estado &&
    (!inWorkshop || String(provider || "") === String(existingNotes.proveedor_id || ""));

  async function save(e) {
    e.preventDefault();
    if (inWorkshop && !provider) {
      X("Seleccioná el proveedor o taller donde ingresa el vehículo.");
      return;
    }
    B(true);
    X("");
    try {
      const payload = {
        p_activo: report.vehicle.id,
        p_estado: state,
        p_motivo: reason.trim(),
        p_evidencia: evidence || null,
        p_ticket:
          (rehabilitation ? ticket : inWorkshop ? openTicketId : null) || null,
      };
      if (inWorkshop) {
        payload.p_proveedor = provider;
        payload.p_fecha_ingreso = entryDate || null;
      }
      const { error } = await supabase.rpc("flota_estado_cambiar", payload);
      if (error) throw error;
      onSaved();
    } catch (e) {
      X(e.message);
    } finally {
      B(false);
    }
  }

  return (
    <div className="modal-overlay">
      <form
        className="fv-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Cambiar estado operativo"
        onSubmit={save}
      >
        <h3>
          {initialState === "en_reparacion"
            ? "Registrar ingreso a proveedor"
            : "Cambiar estado operativo"}
        </h3>
        <p>
          El cambio queda registrado con tu usuario, fecha y motivo. Un
          checklist conforme no rehabilita la unidad; «En reparación» se usa
          únicamente cuando el vehículo ingresa a un proveedor.
        </p>
        <label>
          Nuevo estado
          <select value={state} onChange={(e) => S(e.target.value)}>
            <option value="operativo">Operativo</option>
            <option value="operativo_condicionado">
              Operativo condicionado (en servicio con pendientes)
            </option>
            <option value="en_reparacion">En reparación (en proveedor)</option>
            <option value="baja">Fuera de servicio</option>
          </select>
        </label>
        {inWorkshop && (
          <>
            <TicketProveedor
              value={provider}
              onChange={(val) => P(val || "")}
              disabled={busy}
            />
            <label>
              Fecha de ingreso al proveedor
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => D(e.target.value)}
              />
            </label>
            {openTickets.length > 0 && (
              <label>
                Ticket abierto a vincular (pasa a En Progreso)
                <select
                  value={openTicketId}
                  onChange={(e) => O(e.target.value)}
                >
                  <option value="">Sin vincular ticket específico</option>
                  {openTickets.map((t) => (
                    <option key={t.id} value={t.id}>
                      #{t.numero || t.id} · {t.descripcion}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        <label>
          Motivo
          <textarea
            required
            minLength={5}
            maxLength={4000}
            value={reason}
            onChange={(e) => R(e.target.value)}
            placeholder={
              inWorkshop
                ? "Detalle del trabajo o motivo de ingreso al taller…"
                : "Indicá el motivo del cambio…"
            }
          />
        </label>
        {rehabilitation && (
          <>
            <label>
              Ticket resuelto
              <select
                required
                value={ticket}
                onChange={(e) => T(e.target.value)}
              >
                <option value="">Seleccionar intervención</option>
                {closed.map((t) => (
                  <option key={t.id} value={t.id}>
                    #{t.numero} · {t.descripcion}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Evidencia de resolución (enlace HTTPS)
              <input
                type="url"
                pattern="https://.*"
                required
                value={evidence}
                onChange={(e) => E(e.target.value)}
              />
            </label>
            <p>
              Todos los tickets abiertos deben estar resueltos antes de volver a
              Operativo pleno. Si quedan pendientes menores, elegí «Operativo
              condicionado».
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="fv-alert">
            {error}
          </p>
        )}
        <div className="fv-actions">
          <button
            type="button"
            className="btn-ghost"
            disabled={busy}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button className="btn-primary" disabled={busy || sameState}>
            {busy ? "Guardando…" : "Confirmar cambio"}
          </button>
        </div>
      </form>
    </div>
  );
}
