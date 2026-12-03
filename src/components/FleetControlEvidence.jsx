import React, { useEffect, useState } from "react";
import { loadAirportPhotos } from "../lib/airportChecklistApi";

export default function FleetControlEvidence({ control }) {
  const [photos, P] = useState([]),
    [error, E] = useState(""),
    [loading, L] = useState(false);
  useEffect(() => {
    let active = true;
    P([]);
    E("");
    if (!control.resultado || !control.creado_por) return;
    L(true);
    loadAirportPhotos(control)
      .then((p) => {
        if (active) P(p);
      })
      .catch((e) => {
        if (active) E(e.message);
      })
      .finally(() => {
        if (active) L(false);
      });
    return () => {
      active = false;
    };
  }, [control]);
  return (
    <div className="fv-evidence">
      {loading && <p role="status">Cargando evidencias…</p>}
      {error && <p role="alert">No se pudieron cargar las fotos: {error}</p>}
      {photos.map((p) => (
        <a key={p.path} href={p.signedUrl} target="_blank" rel="noreferrer">
          <img src={p.signedUrl} alt="Evidencia del control" loading="lazy" />
        </a>
      ))}
      {!loading && !error && !photos.length && (
        <p>Sin fotografías del control registradas.</p>
      )}
    </div>
  );
}
