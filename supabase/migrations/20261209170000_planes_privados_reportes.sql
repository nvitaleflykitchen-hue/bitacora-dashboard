-- Reportes diarios privados dentro de Planes Privados (solo visibles para miembros del plan).

CREATE TABLE IF NOT EXISTS bitacora.planes_privados_reportes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES bitacora.planes_privados(id) ON DELETE CASCADE,
  autor_id uuid NOT NULL DEFAULT auth.uid(),
  autor_nombre text NOT NULL DEFAULT '',
  fecha_reporte date NOT NULL DEFAULT CURRENT_DATE,
  estado_dia text NOT NULL DEFAULT 'normal' CHECK (estado_dia IN ('normal', 'desvio', 'critico')),
  resumen text NOT NULL,
  bloqueos text NOT NULL DEFAULT '',
  evidencia text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS planes_privados_reportes_plan_fecha_idx
  ON bitacora.planes_privados_reportes (plan_id, fecha_reporte DESC, created_at DESC);

ALTER TABLE bitacora.planes_privados_reportes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE bitacora.planes_privados_reportes FROM anon;
GRANT SELECT, INSERT ON TABLE bitacora.planes_privados_reportes TO authenticated;

DROP POLICY IF EXISTS planes_privados_reportes_lectura ON bitacora.planes_privados_reportes;
CREATE POLICY planes_privados_reportes_lectura
  ON bitacora.planes_privados_reportes
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM bitacora.planes_privados_miembros m
      WHERE m.plan_id = planes_privados_reportes.plan_id
    )
  );

DROP POLICY IF EXISTS planes_privados_reportes_alta ON bitacora.planes_privados_reportes;
CREATE POLICY planes_privados_reportes_alta
  ON bitacora.planes_privados_reportes
  FOR INSERT
  TO authenticated
  WITH CHECK (
    autor_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM bitacora.planes_privados_miembros m
      WHERE m.plan_id = planes_privados_reportes.plan_id
    )
  );
