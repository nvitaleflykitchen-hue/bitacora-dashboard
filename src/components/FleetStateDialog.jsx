import React, { useState } from "react";
import { supabase } from "../lib/supabase";

export default function FleetStateDialog({ report, onClose, onSaved }) {
  const [state, S] = useState(report.vehicle.estado),
    [reason, R] = useState(""),
    [evidence, E] = useState(""),
    [ticket, T] = useState(""),
    [busy, B] = useState(false),
    [error, X] = useState("");
  const rehabilitation =
    state === "operativo" && report.vehicle.estado !== "operativo";
  const closed = report.tickets.filter((t) =>
    ["resuelto", "cerrado"].includes(t.estado),
  );
  async function save(e) {
    e.preventDefault();
    B(true);
    X("");
    try {
      const { error } = await supabase.rpc("flota_estado_cambiar", {
        p_activo: report.vehicle.id,
        p_estado: state,
        p_motivo: reason.trim(),
        p_evidencia: evidence || null,
        p_ticket: ticket || null,
      });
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
        <h3>Cambiar estado operativo</h3>
        <p>
          El cambio queda registrado con tu usuario, fecha y motivo. Un
          checklist conforme no rehabilita la unidad.
        </p>
        <label>
          Nuevo estado
          <select value={state} onChange={(e) => S(e.target.value)}>
            <option value="operativo">Operativo</option>
            <option value="en_reparacion">En reparación</option>
            <option value="baja">Fuera de servicio</option>
          </select>
        </label>
        <label>
          Motivo
          <textarea
            required
            minLength={5}
            maxLength={4000}
            value={reason}
            onChange={(e) => R(e.target.value)}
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
              Los tickets críticos deben estar resueltos antes de rehabilitar.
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
          <button
            className="btn-primary"
            disabled={busy || state === report.vehicle.estado}
          >
            {busy ? "Guardando…" : "Confirmar cambio"}
          </button>
        </div>
      </form>
    </div>
  );
}
