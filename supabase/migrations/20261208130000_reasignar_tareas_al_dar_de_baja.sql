-- Reasigna automáticamente tareas abiertas cuando un perfil pasa a activo = false,
-- eligiendo al encargado activo de la misma sede (o fallback a grupo/editor/admin activo de la sede).

CREATE OR REPLACE FUNCTION bitacora.fn_reasignar_tareas_baja_perfil()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = bitacora, public
AS $$
DECLARE
  t_row record;
  v_nuevo_id uuid;
  v_nuevo_nombre text;
BEGIN
  IF OLD.activo IS DISTINCT FROM TRUE OR NEW.activo IS DISTINCT FROM FALSE THEN
    RETURN NEW;
  END IF;

  FOR t_row IN
    SELECT id, sede_id
    FROM bitacora.tareas
    WHERE responsable_id = OLD.id
      AND estado IN ('Pendiente', 'En proceso')
  LOOP
    SELECT p.id, p.nombre
      INTO v_nuevo_id, v_nuevo_nombre
    FROM bitacora.perfiles p
    WHERE p.activo = true
      AND p.id <> OLD.id
      AND (
        (t_row.sede_id IS NOT NULL AND t_row.sede_id = ANY(coalesce(p.sede_ids, '{}'::int[])))
        OR (t_row.sede_id IS NULL AND coalesce(p.sede_ids, '{}'::int[]) && coalesce(OLD.sede_ids, '{}'::int[]))
      )
      AND p.rol IN ('encargado', 'grupo', 'editor', 'admin')
    ORDER BY
      CASE p.rol
        WHEN 'encargado' THEN 1
        WHEN 'grupo' THEN 2
        WHEN 'editor' THEN 3
        ELSE 4
      END,
      p.nombre
    LIMIT 1;

    IF v_nuevo_id IS NOT NULL THEN
      UPDATE bitacora.tareas
      SET responsable_id = v_nuevo_id,
          responsable = v_nuevo_nombre,
          updated_at = now()
      WHERE id = t_row.id;
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_perfiles_reasignar_baja ON bitacora.perfiles;
CREATE TRIGGER trg_perfiles_reasignar_baja
  AFTER UPDATE OF activo ON bitacora.perfiles
  FOR EACH ROW
  WHEN (OLD.activo IS TRUE AND NEW.activo IS FALSE)
  EXECUTE FUNCTION bitacora.fn_reasignar_tareas_baja_perfil();

-- Reasignación inmediata de la tarea #75 (Hospital de Corral de Bustos, sede_id = 9)
-- de Julieta Curetti (inactiva) a Agustina Osenda (encargada activa de la sede).
UPDATE bitacora.tareas
SET responsable_id = 'e7d92d19-efcb-42b7-931f-27148e57b000',
    responsable = 'Agustina Osenda',
    updated_at = now()
WHERE id = 75
  AND responsable_id IS NULL;
