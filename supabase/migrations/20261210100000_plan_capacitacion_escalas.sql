-- Plan Integral de Capacitación y Control de Habilitaciones Aeroportuarias — Fly Kitchen
-- Homologado para Copa Airlines, World2Fly (W2F) y Arajet
-- Escalas: COR (21, 24), ROS (10), MDZ (19), SLA (20), TUC (18)

CREATE TABLE IF NOT EXISTS bitacora.capacitacion_cursos (
  codigo text PRIMARY KEY,
  nombre text NOT NULL,
  categoria text NOT NULL DEFAULT 'Aerolínea',
  perfiles_obligados text[] NOT NULL,
  vigencia_meses integer NOT NULL CHECK (vigencia_meses IN (12, 24)),
  nota_minima integer,
  retencion_meses integer NOT NULL DEFAULT 36,
  tolerancia_cero boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE bitacora.capacitacion_cursos
  ADD COLUMN IF NOT EXISTS categoria text NOT NULL DEFAULT 'Aerolínea';

INSERT INTO bitacora.capacitacion_cursos (codigo, nombre, categoria, perfiles_obligados, vigencia_meses, nota_minima, retencion_meses, tolerancia_cero)
VALUES
  ('HAB-01', 'Carnet de Conducir Nacional', 'Habilitación', ARRAY['P3','P5'], 12, NULL, 36, true),
  ('HAB-02', 'Curso ANAC (Operación/Manejo en Aeródromo)', 'Habilitación', ARRAY['P3','P5'], 12, NULL, 36, true),
  ('HAB-03', 'ADP — Autorización de Conducción en Plataforma', 'Habilitación', ARRAY['P3','P5'], 12, NULL, 36, true),
  ('SEC-01', 'PSA 001 — Seguridad de la Aviación Básico', 'Seguridad', ARRAY['P2','P3','P4','P5'], 12, NULL, 36, true),
  ('SEC-02', 'PSA 004 — Supervisor en Seguridad Aeroportuaria', 'Seguridad', ARRAY['P5'], 12, NULL, 36, true),
  ('COPA-01', 'AVSEC y Control de Precintos — Copa Airlines', 'Aerolínea', ARRAY['P2','P3','P4','P5'], 12, NULL, 36, true),
  ('COPA-02', 'SMS y Respuesta a Emergencias — Copa Airlines', 'Aerolínea', ARRAY['P1','P2','P3','P4','P5'], 12, NULL, 36, false),
  ('COPA-03', 'Seguridad en Rampa (Airside) — Copa Airlines', 'Aerolínea', ARRAY['P3','P4','P5'], 12, NULL, 36, true),
  ('COPA-04', 'Estándares Operativos AAB y Cocinas Copa', 'Aerolínea', ARRAY['P1','P2','P3','P4','P5'], 12, NULL, 36, false),
  ('IATA-01', 'Mercancías Peligrosas (IATA CBTA — Hielo Seco UN 1845)', 'IATA', ARRAY['P2','P3','P5'], 24, 80, 36, true),
  ('CAL-01', 'Inocuidad, BPM, Alérgenos y Comidas Especiales', 'Calidad', ARRAY['P1','P2','P5'], 12, NULL, 36, false)
ON CONFLICT (codigo) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  categoria = EXCLUDED.categoria,
  perfiles_obligados = EXCLUDED.perfiles_obligados,
  vigencia_meses = EXCLUDED.vigencia_meses,
  nota_minima = EXCLUDED.nota_minima,
  retencion_meses = EXCLUDED.retencion_meses,
  tolerancia_cero = EXCLUDED.tolerancia_cero;

ALTER TABLE bitacora.capacitacion_cursos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE bitacora.capacitacion_cursos FROM anon;
GRANT SELECT ON TABLE bitacora.capacitacion_cursos TO authenticated;
DROP POLICY IF EXISTS capacitacion_cursos_lectura ON bitacora.capacitacion_cursos;
CREATE POLICY capacitacion_cursos_lectura ON bitacora.capacitacion_cursos FOR SELECT TO authenticated USING (true);

ALTER TABLE bitacora.capacitaciones
  ADD COLUMN IF NOT EXISTS curso_codigo text REFERENCES bitacora.capacitacion_cursos(codigo),
  ADD COLUMN IF NOT EXISTS vigencia_meses integer;

ALTER TABLE bitacora.capacitacion_asistentes
  ADD COLUMN IF NOT EXISTS nota numeric(5,2),
  ADD COLUMN IF NOT EXISTS aprobado boolean,
  ADD COLUMN IF NOT EXISTS fecha_vencimiento date;

ALTER TABLE equipo.personas
  ADD COLUMN IF NOT EXISTS perfil_operativo_copa text
  CHECK (perfil_operativo_copa IS NULL OR perfil_operativo_copa IN ('P1','P2','P3','P4','P5'));

-- Alertas automáticas a 60, 30 y 15 días de capacitaciones/habilitaciones por vencer en escalas
CREATE OR REPLACE FUNCTION bitacora.fn_notificar_vencimientos_capacitacion()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = bitacora, equipo, public
AS $$
DECLARE
  v_inserted integer := 0;
BEGIN
  WITH vencimientos AS (
    SELECT
      ca.id AS asistente_id,
      ca.persona_id,
      trim(coalesce(p.apellido, '') || ' ' || coalesce(p.nombre, '')) AS persona_nombre,
      p.sede_ids,
      c.id AS capacitacion_id,
      coalesce(cur.nombre, c.titulo) AS curso_nombre,
      ca.fecha_vencimiento,
      (ca.fecha_vencimiento - CURRENT_DATE) AS dias_restantes,
      CASE
        WHEN (ca.fecha_vencimiento - CURRENT_DATE) <= 15 THEN '15d'
        WHEN (ca.fecha_vencimiento - CURRENT_DATE) <= 30 THEN '30d'
        ELSE '60d'
      END AS ventana
    FROM bitacora.capacitacion_asistentes ca
    JOIN bitacora.capacitaciones c ON c.id = ca.capacitacion_id
    LEFT JOIN bitacora.capacitacion_cursos cur ON cur.codigo = c.curso_codigo
    JOIN equipo.personas p ON p.id = ca.persona_id AND p.activo = true
    WHERE ca.estado = 'presente'
      AND coalesce(ca.aprobado, true) = true
      AND ca.fecha_vencimiento IS NOT NULL
      AND ca.fecha_vencimiento >= CURRENT_DATE
      AND ca.fecha_vencimiento <= CURRENT_DATE + 60
  ),
  destinatarios AS (
    SELECT DISTINCT
      v.asistente_id,
      v.persona_nombre,
      v.curso_nombre,
      v.fecha_vencimiento,
      v.dias_restantes,
      v.ventana,
      perf.id AS destinatario_id
    FROM vencimientos v
    JOIN bitacora.perfiles perf ON perf.activo = true
    WHERE (
      (coalesce(v.sede_ids, '{}'::int[]) && coalesce(perf.sede_ids, '{}'::int[]) AND perf.rol IN ('encargado', 'grupo'))
      OR lower(coalesce(perf.email, '')) IN (
        'nicolasvitale8@gmail.com',
        'calidad@flykitchen.com.ar',
        'calidadfk2026@gmail.com',
        'tecnica@flykitchen.com.ar',
        'rrhh.gerencia.emp@gmail.com'
      )
    )
  ),
  ins AS (
    INSERT INTO bitacora.notificaciones (
      destinatario_id, modulo, entidad_tipo, entidad_id,
      titulo, cuerpo, prioridad, url, dedupe_key
    )
    SELECT
      d.destinatario_id,
      'calidad',
      'capacitacion',
      d.asistente_id::text,
      format('Habilitación/Curso por vencer (%s) · %s', d.ventana, d.persona_nombre),
      format(
        '%s tiene "%s" con vencimiento el %s (en %s días).',
        d.persona_nombre, d.curso_nombre, to_char(d.fecha_vencimiento, 'DD/MM/YYYY'), d.dias_restantes
      ),
      CASE WHEN d.dias_restantes <= 30 THEN 'critica' ELSE 'alta' END,
      '/#capacitaciones',
      format('cap_vencer:%s:%s:%s', d.asistente_id, to_char(d.fecha_vencimiento, 'YYYY-MM-DD'), d.ventana)
    FROM destinatarios d
    ON CONFLICT (destinatario_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO v_inserted FROM ins;

  RETURN coalesce(v_inserted, 0);
END;
$$;

SELECT cron.schedule(
  'notificar-capacitacion-escalas',
  '15 11 * * *',
  $$SELECT bitacora.fn_notificar_vencimientos_capacitacion();$$
);
