-- Notifica automáticamente a Responsable de sede, Nicolás y Calidad
-- cuando un matafuego está por vencer (<= 30 días), sin duplicar avisos.

CREATE OR REPLACE FUNCTION bitacora.fn_notificar_matafuegos_por_vencer()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = bitacora, mantenimiento, public
AS $$
DECLARE
  v_count integer := 0;
  v_inserted integer := 0;
BEGIN
  WITH por_vencer AS (
    SELECT
      m.id,
      coalesce(nullif(trim(m.codigo), ''), 'Sin código') AS codigo,
      coalesce(nullif(trim(m.tipo), ''), 'Matafuego') AS tipo,
      coalesce(nullif(trim(m.sede_nombre), ''), nullif(trim(m.sede), ''), 'Sin sede') AS sede_nombre,
      coalesce(nullif(trim(m.ubicacion), ''), 'Sin ubicación') AS ubicacion,
      m.sede_id,
      m.vencimiento,
      (m.vencimiento - CURRENT_DATE) AS dias_restantes
    FROM mantenimiento.matafuegos m
    WHERE m.vencimiento IS NOT NULL
      AND m.vencimiento >= CURRENT_DATE
      AND m.vencimiento <= CURRENT_DATE + 30
      AND coalesce(m.estado, 'operativo') <> 'baja'
  ),
  destinatarios AS (
    SELECT DISTINCT
      pv.id AS matafuego_id,
      p.id AS destinatario_id,
      pv.codigo,
      pv.tipo,
      pv.sede_nombre,
      pv.ubicacion,
      pv.vencimiento,
      pv.dias_restantes
    FROM por_vencer pv
    JOIN bitacora.perfiles p ON p.activo = true
    WHERE (
      -- Responsables activos de la sede (encargado / grupo)
      (pv.sede_id IS NOT NULL AND pv.sede_id = ANY(coalesce(p.sede_ids, '{}'::int[])) AND p.rol IN ('encargado', 'grupo'))
      -- Nicolás y Calidad
      OR lower(coalesce(p.email, '')) IN (
        'nicolasvitale8@gmail.com',
        'calidad@flykitchen.com.ar',
        'calidadfk2026@gmail.com',
        'tecnica@flykitchen.com.ar'
      )
    )
  ),
  ins AS (
    INSERT INTO bitacora.notificaciones (
      destinatario_id,
      modulo,
      entidad_tipo,
      entidad_id,
      titulo,
      cuerpo,
      prioridad,
      url,
      dedupe_key
    )
    SELECT
      d.destinatario_id,
      'mantenimiento',
      'matafuego',
      d.matafuego_id::text,
      format('Matafuego por vencer (%s) · %s', to_char(d.vencimiento, 'DD/MM/YYYY'), d.sede_nombre),
      format(
        'Equipo %s (%s) en %s (%s) vence el %s (en %s días).',
        d.codigo, d.tipo, d.sede_nombre, d.ubicacion,
        to_char(d.vencimiento, 'DD/MM/YYYY'), d.dias_restantes
      ),
      CASE WHEN d.dias_restantes <= 7 THEN 'critica' ELSE 'alta' END,
      '/#mntMatafuegos',
      format('matafuego_vencer:%s:%s', d.matafuego_id, to_char(d.vencimiento, 'YYYY-MM-DD'))
    FROM destinatarios d
    ON CONFLICT (destinatario_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING
    RETURNING 1
  )
  SELECT count(*) INTO v_inserted FROM ins;

  v_count := coalesce(v_inserted, 0);
  RETURN v_count;
END;
$$;

-- Cron diario a las 08:00 hs ART (11:00 UTC)
SELECT cron.schedule(
  'notificar-matafuegos-por-vencer',
  '0 11 * * *',
  $$SELECT bitacora.fn_notificar_matafuegos_por_vencer();$$
);

-- Ejecución inicial inmediata para los que vencen en los próximos 30 días
SELECT bitacora.fn_notificar_matafuegos_por_vencer();
