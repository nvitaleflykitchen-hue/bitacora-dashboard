-- Proyecto exclusivo: mixyhfdlzjarvszinytk (cerdova-db).
-- PENDIENTE DE AUTORIZACIÓN EXPRESA DE NICOLÁS ANTES DE EJECUTAR EN PRODUCCIÓN (AGENTS.md §0.3).
-- Objetivo:
--   1. Incorporar el estado 'operativo_condicionado' en mantenimiento.activos.
--   2. Separar tickets/hallazgos pendientes en sede ('operativo_condicionado') del ingreso real a taller ('en_reparacion').
--   3. Exigir proveedor registrado (mantenimiento.proveedores) y fecha de ingreso para pasar un vehículo a 'en_reparacion'.
--   4. Normalizar unidades activas con tickets abiertos sin ingreso a proveedor registrado, preservando notas e historial inmutable.

BEGIN;

-- 1. Ampliar dominio cerrado de estados en mantenimiento.activos
ALTER TABLE mantenimiento.activos DROP CONSTRAINT IF EXISTS activos_estado_check;
ALTER TABLE mantenimiento.activos
  ADD CONSTRAINT activos_estado_check
  CHECK (estado = ANY (ARRAY['operativo'::text, 'operativo_condicionado'::text, 'en_reparacion'::text, 'baja'::text]));

-- 2. Normalización auditable de vehículos actuales sin proveedor en curso:
--    a) Los 5 vehículos en 'en_reparacion' sin proveedor registrado pasan a 'operativo_condicionado' (si tienen tickets abiertos) u 'operativo'.
--    b) Los vehículos en 'operativo' que hoy tienen tickets abiertos pasan a 'operativo_condicionado' preservando sus observaciones previas.
DROP TRIGGER IF EXISTS flota_auditar_activo ON mantenimiento.activos;
DROP TRIGGER IF EXISTS flota_proteger_historial ON mantenimiento.visitas_activo;

WITH candidatos AS (
  SELECT
    a.id,
    a.estado AS estado_anterior,
    a.sede_id,
    a.responsable,
    a.km_actual,
    a.km_lectura_fecha,
    a.estado_notas,
    (
      SELECT count(*)::int
      FROM mantenimiento.tickets t
      WHERE t.activo_id = a.id
        AND t.estado NOT IN ('resuelto', 'cerrado', 'rechazado', 'cancelado')
    ) AS tickets_abiertos,
    (
      SELECT t.id
      FROM mantenimiento.tickets t
      WHERE t.activo_id = a.id
        AND t.estado NOT IN ('resuelto', 'cerrado', 'rechazado', 'cancelado')
      ORDER BY CASE WHEN t.prioridad = 'critica' THEN 0 ELSE 1 END, t.created_at DESC
      LIMIT 1
    ) AS ticket_ref
  FROM mantenimiento.activos a
  WHERE a.tipo = 'VEHICULO'
    AND a.estado IN ('operativo', 'en_reparacion')
    AND NOT EXISTS (
      SELECT 1
      FROM mantenimiento.tickets t
      WHERE t.activo_id = a.id
        AND t.proveedor_id IS NOT NULL
        AND t.estado = 'en_progreso'
    )
),
objetivos AS (
  SELECT
    c.*,
    CASE
      WHEN c.tickets_abiertos > 0 THEN 'operativo_condicionado'
      ELSE 'operativo'
    END AS estado_nuevo,
    CASE
      WHEN c.estado_notas IS NOT NULL AND c.estado_notas ~ '^\s*\{' THEN
        coalesce((c.estado_notas::jsonb)->>'motivo', 'Normalización operativa: tickets abiertos sin ingreso a proveedor')
      WHEN nullif(btrim(coalesce(c.estado_notas, '')), '') IS NOT NULL THEN
        btrim(c.estado_notas)
      WHEN c.estado_anterior = 'en_reparacion' AND c.tickets_abiertos > 0 THEN
        'Normalización operativa: unidad con tickets abiertos sin ingreso registrado en proveedor'
      WHEN c.estado_anterior = 'en_reparacion' THEN
        'Normalización operativa: unidad sin tickets abiertos ni ingreso registrado en proveedor'
      ELSE
        'Normalización operativa: unidad en servicio con tickets abiertos pendientes'
    END AS motivo_normalizado
  FROM candidatos c
  WHERE (c.estado_anterior = 'en_reparacion')
     OR (c.estado_anterior = 'operativo' AND c.tickets_abiertos > 0)
),
actualizados AS (
  UPDATE mantenimiento.activos a
  SET
    estado = o.estado_nuevo,
    estado_notas = jsonb_build_object(
      'motivo', o.motivo_normalizado,
      'ticket_id', o.ticket_ref
    )::text,
    estado_cambiado_at = clock_timestamp(),
    updated_at = clock_timestamp()
  FROM objetivos o
  WHERE a.id = o.id
    AND a.estado IS DISTINCT FROM o.estado_nuevo
  RETURNING
    a.id,
    o.estado_anterior,
    a.estado AS estado_nuevo,
    o.sede_id,
    o.responsable,
    o.km_actual,
    o.km_lectura_fecha,
    o.motivo_normalizado,
    o.ticket_ref
)
INSERT INTO mantenimiento.visitas_activo (activo_id, fecha, visitante, tipo_visita, created_by, observacion)
SELECT
  u.id,
  clock_timestamp(),
  'Sistema (migración autorizada)',
  'otro',
  NULL,
  'ESTADO_VEHICULO::' || jsonb_build_object(
    'antes', jsonb_build_object(
      'estado', u.estado_anterior,
      'sede_id', u.sede_id,
      'responsable', u.responsable,
      'km_actual', u.km_actual
    ),
    'despues', jsonb_build_object(
      'estado', u.estado_nuevo,
      'sede_id', u.sede_id,
      'responsable', u.responsable,
      'km_actual', u.km_actual,
      'km_lectura_fecha', u.km_lectura_fecha
    ),
    'motivo', u.motivo_normalizado,
    'ticket_id', u.ticket_ref,
    'autor', 'Sistema (migración autorizada)'
  )::text
FROM actualizados u;

-- 3. Trigger de auditoría y reglas de transición sobre mantenimiento.activos
CREATE OR REPLACE FUNCTION public.flota_auditar_activo()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  datos jsonb;
  persona text;
  cerrado boolean;
  proveedor_nombre text;
  fecha_ingreso text;
  cambios jsonb;
BEGIN
  IF NEW.tipo IS DISTINCT FROM 'VEHICULO' THEN
    RETURN NEW;
  END IF;

  cambios = jsonb_build_object(
    'estado', NEW.estado,
    'sede_id', NEW.sede_id,
    'responsable', NEW.responsable,
    'km_actual', NEW.km_actual,
    'km_lectura_fecha', NEW.km_lectura_fecha
  );
  IF cambios = jsonb_build_object(
    'estado', OLD.estado,
    'sede_id', OLD.sede_id,
    'responsable', OLD.responsable,
    'km_actual', OLD.km_actual,
    'km_lectura_fecha', OLD.km_lectura_fecha
  ) THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NULL OR NOT public.flota_puede_operar(OLD.id) THEN
    RAISE EXCEPTION 'No tenés permiso para modificar este vehículo' USING ERRCODE = '42501';
  END IF;

  SELECT coalesce(nullif(nombre, ''), email) INTO persona
  FROM bitacora.perfiles
  WHERE id = auth.uid();

  IF NEW.estado IS DISTINCT FROM OLD.estado THEN
    BEGIN
      datos = NEW.estado_notas::jsonb;
    EXCEPTION WHEN others THEN
      datos = NULL;
    END;

    IF jsonb_typeof(datos) IS DISTINCT FROM 'object' OR length(trim(coalesce(datos->>'motivo', ''))) < 5 THEN
      RAISE EXCEPTION 'Indicá el motivo del cambio de estado (mínimo 5 caracteres)';
    END IF;

    -- Operadores sin permiso de gestión solo pueden condicionar un vehículo operativo cuando registra un ticket abierto.
    IF NOT public.flota_puede_operar(OLD.id, true) AND NOT (
      OLD.estado = 'operativo'
      AND NEW.estado = 'operativo_condicionado'
      AND EXISTS (
        SELECT 1 FROM mantenimiento.tickets t
        WHERE t.activo_id = OLD.id
          AND t.estado NOT IN ('cerrado', 'resuelto', 'cancelado', 'rechazado')
      )
    ) THEN
      RAISE EXCEPTION 'No tenés permiso para cambiar el estado' USING ERRCODE = '42501';
    END IF;

    -- Pasar a "En reparación" exige proveedor real registrado.
    IF NEW.estado = 'en_reparacion' THEN
      SELECT p.nombre INTO proveedor_nombre
      FROM mantenimiento.proveedores p
      WHERE p.id::text = datos->>'proveedor_id';

      IF proveedor_nombre IS NULL THEN
        RAISE EXCEPTION 'Para pasar a En reparación debés seleccionar el proveedor o taller donde ingresa el vehículo';
      END IF;

      fecha_ingreso = coalesce(
        nullif(trim(coalesce(datos->>'fecha_ingreso', '')), ''),
        (clock_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date::text
      );
      datos = datos || jsonb_build_object(
        'proveedor_nombre', proveedor_nombre,
        'fecha_ingreso', fecha_ingreso
      );
      NEW.estado_notas = datos::text;
    END IF;

    -- Volver a "Operativo" pleno exige cero tickets abiertos más ticket resuelto y evidencia HTTPS.
    IF NEW.estado = 'operativo' THEN
      IF EXISTS (
        SELECT 1 FROM mantenimiento.tickets t
        WHERE t.activo_id = OLD.id
          AND t.prioridad = 'critica'
          AND t.estado NOT IN ('cerrado', 'resuelto', 'cancelado', 'rechazado')
      ) THEN
        RAISE EXCEPTION 'Hay tickets críticos pendientes; no se puede rehabilitar';
      END IF;

      IF EXISTS (
        SELECT 1 FROM mantenimiento.tickets t
        WHERE t.activo_id = OLD.id
          AND t.estado NOT IN ('cerrado', 'resuelto', 'cancelado', 'rechazado')
      ) THEN
        RAISE EXCEPTION 'Hay tickets abiertos pendientes; usá Operativo condicionado hasta resolverlos';
      END IF;

      SELECT EXISTS (
        SELECT 1 FROM mantenimiento.tickets t
        WHERE t.id::text = datos->>'ticket_id'
          AND t.activo_id = OLD.id
          AND t.estado IN ('cerrado', 'resuelto')
      ) INTO cerrado;

      IF NOT cerrado OR coalesce(datos->>'evidencia', '') !~ '^https://' THEN
        RAISE EXCEPTION 'La rehabilitación requiere un ticket resuelto del vehículo y una evidencia HTTPS';
      END IF;
    END IF;

    NEW.estado_cambiado_at = clock_timestamp();
  END IF;

  IF NEW.sede_id IS DISTINCT FROM OLD.sede_id OR NEW.responsable IS DISTINCT FROM OLD.responsable THEN
    IF NOT public.flota_puede_operar(OLD.id, true) THEN
      RAISE EXCEPTION 'No tenés permiso para reasignar el vehículo' USING ERRCODE = '42501';
    END IF;
    IF NEW.sede_id IS DISTINCT FROM OLD.sede_id AND NOT public.aero_checklist_acceso(NEW.sede_id) THEN
      RAISE EXCEPTION 'Sede de destino no autorizada' USING ERRCODE = '42501';
    END IF;
  END IF;

  NEW.updated_at = clock_timestamp();

  INSERT INTO mantenimiento.visitas_activo (activo_id, fecha, visitante, tipo_visita, created_by, observacion)
  VALUES (
    NEW.id,
    clock_timestamp(),
    persona,
    'otro',
    auth.uid(),
    'ESTADO_VEHICULO::' || jsonb_build_object(
      'antes', jsonb_build_object(
        'estado', OLD.estado,
        'sede_id', OLD.sede_id,
        'responsable', OLD.responsable,
        'km_actual', OLD.km_actual
      ),
      'despues', cambios,
      'motivo', coalesce(datos->>'motivo', 'Actualización de ficha'),
      'evidencia', datos->>'evidencia',
      'ticket_id', datos->>'ticket_id',
      'proveedor_id', datos->>'proveedor_id',
      'proveedor_nombre', datos->>'proveedor_nombre',
      'fecha_ingreso', datos->>'fecha_ingreso',
      'autor_id', auth.uid(),
      'autor', persona
    )::text
  );

  RETURN NEW;
END $$;

CREATE TRIGGER flota_auditar_activo
  BEFORE UPDATE ON mantenimiento.activos
  FOR EACH ROW EXECUTE FUNCTION public.flota_auditar_activo();

CREATE TRIGGER flota_proteger_historial
  BEFORE INSERT OR UPDATE OR DELETE ON mantenimiento.visitas_activo
  FOR EACH ROW EXECUTE FUNCTION public.flota_proteger_historial();

-- 4. Hallazgos de checklist: pasan 'operativo' -> 'operativo_condicionado' (nunca a 'en_reparacion' sin proveedor)
CREATE OR REPLACE FUNCTION public.flota_hallazgo_registrar(p_id uuid, p_activo uuid, p_item text, p_valor text, p_nota text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  a mantenimiento.activos%ROWTYPE;
  t mantenimiento.tickets%ROWTYPE;
  h mantenimiento.visitas_activo%ROWTYPE;
  datos jsonb;
  persona text;
  marca text;
  entrada text;
BEGIN
  IF NOT public.flota_puede_operar(p_activo) THEN
    RAISE EXCEPTION 'Vehículo no autorizado' USING ERRCODE = '42501';
  END IF;

  IF p_id IS NULL
     OR p_item IS NULL
     OR p_item NOT IN ('balizas','frenos','luces','tablero','aceite','rampa','neumaticos','agua','combustible','matafuego','cabina','caja_limpia','seguro','tarjeta_verde','parking','cubiertas','urea','conos','calzas','hidraulico','caja','patas','grasa')
     OR p_valor IS NULL
     OR p_valor NOT IN ('observado','nc','critico')
     OR length(trim(coalesce(p_nota, ''))) NOT BETWEEN 5 AND 4000 THEN
    RAISE EXCEPTION 'Hallazgo inválido: revisá punto, criticidad y descripción';
  END IF;

  SELECT * INTO a FROM mantenimiento.activos WHERE id = p_activo FOR UPDATE;
  IF a.estado = 'baja' THEN
    RAISE EXCEPTION 'El vehículo está dado de baja';
  END IF;

  SELECT * INTO h FROM mantenimiento.visitas_activo WHERE id = p_id;
  IF FOUND THEN
    IF h.activo_id IS DISTINCT FROM p_activo OR h.created_by IS DISTINCT FROM auth.uid() OR NOT starts_with(h.observacion, 'HALLAZGO_VEHICULO::') THEN
      RAISE EXCEPTION 'Identificador de solicitud en conflicto';
    END IF;
    datos = substring(h.observacion FROM length('HALLAZGO_VEHICULO::') + 1)::jsonb;
    IF datos->>'item' IS DISTINCT FROM p_item OR datos->>'valor' IS DISTINCT FROM p_valor OR datos->>'nota' IS DISTINCT FROM trim(p_nota) THEN
      RAISE EXCEPTION 'Solicitud ya registrada con otro contenido';
    END IF;
    SELECT * INTO t FROM mantenimiento.tickets WHERE id::text = datos->>'ticket_id';
    RETURN to_jsonb(t);
  END IF;

  marca = '[CHECKLIST:' || p_item || ']';
  SELECT coalesce(nullif(nombre, ''), email) INTO persona FROM bitacora.perfiles WHERE id = auth.uid();
  entrada = clock_timestamp()::text || ' · ' || persona || ' · ' || p_valor || ': ' || trim(p_nota);

  SELECT * INTO t
  FROM mantenimiento.tickets
  WHERE activo_id = p_activo
    AND position(marca in descripcion) > 0
    AND estado NOT IN ('resuelto', 'cerrado', 'cancelado', 'rechazado')
  ORDER BY created_at, id
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    UPDATE mantenimiento.tickets
    SET
      diagnostico = concat_ws(E'\n\n', nullif(diagnostico, ''), entrada),
      prioridad = CASE WHEN p_valor = 'critico' OR prioridad = 'critica' THEN 'critica' ELSE 'alta' END,
      updated_at = clock_timestamp()
    WHERE id = t.id
    RETURNING * INTO t;
  ELSE
    INSERT INTO mantenimiento.tickets (
      activo_id, activo_nombre, sede_id, sede, tipo, descripcion, diagnostico, estado, prioridad, categoria, creado_por
    ) VALUES (
      a.id, a.nombre, a.sede_id, coalesce(a.sede_nombre, a.sede), 'correctivo',
      marca || ' ' || p_item || ' · ' || a.nombre,
      entrada, 'abierto',
      CASE WHEN p_valor = 'critico' THEN 'critica' ELSE 'alta' END,
      'Vehiculos', auth.uid()
    )
    RETURNING * INTO t;
  END IF;

  INSERT INTO mantenimiento.visitas_activo (id, activo_id, fecha, visitante, tipo_visita, created_by, observacion)
  VALUES (
    p_id, a.id, clock_timestamp(), persona, 'inspeccion', auth.uid(),
    'HALLAZGO_VEHICULO::' || jsonb_build_object('item', p_item, 'valor', p_valor, 'nota', trim(p_nota), 'ticket_id', t.id)::text
  );

  -- Con ticket/hallazgo abierto en sede el vehículo queda Operativo condicionado, no En reparación.
  IF a.estado = 'operativo' THEN
    UPDATE mantenimiento.activos
    SET
      estado = 'operativo_condicionado',
      estado_notas = jsonb_build_object(
        'motivo', 'Hallazgo ' || p_valor || ': ' || p_item || ' · ' || trim(p_nota),
        'ticket_id', t.id,
        'hallazgo_id', p_id
      )::text
    WHERE id = a.id;
  END IF;

  RETURN to_jsonb(t);
END $$;

-- 5. Sincronización al crear o reabrir un ticket vehicular desde cualquier módulo
CREATE OR REPLACE FUNCTION public.flota_sincronizar_estado_por_ticket()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF NEW.activo_id IS NULL
     OR NEW.estado IN ('resuelto', 'cerrado', 'cancelado', 'rechazado')
     OR starts_with(coalesce(NEW.descripcion, ''), '[CHECKLIST:') THEN
    RETURN NEW;
  END IF;

  IF auth.uid() IS NOT NULL AND public.flota_puede_operar(NEW.activo_id) THEN
    UPDATE mantenimiento.activos
    SET
      estado = 'operativo_condicionado',
      estado_notas = jsonb_build_object(
        'motivo', 'Ticket abierto #' || NEW.numero || ': ' || left(trim(coalesce(NEW.descripcion, 'Incidencia')), 200),
        'ticket_id', NEW.id
      )::text
    WHERE id = NEW.activo_id
      AND tipo = 'VEHICULO'
      AND estado = 'operativo';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_flota_ticket_condicionar ON mantenimiento.tickets;
CREATE TRIGGER trg_flota_ticket_condicionar
  AFTER INSERT OR UPDATE OF estado, activo_id ON mantenimiento.tickets
  FOR EACH ROW EXECUTE FUNCTION public.flota_sincronizar_estado_por_ticket();

-- 6. Cambio explícito de estado operativo (soporta ingreso a proveedor y vinculación de ticket)
DROP FUNCTION IF EXISTS public.flota_estado_cambiar(uuid, text, text, text, uuid);
CREATE OR REPLACE FUNCTION public.flota_estado_cambiar(
  p_activo uuid,
  p_estado text,
  p_motivo text,
  p_evidencia text DEFAULT NULL,
  p_ticket uuid DEFAULT NULL,
  p_proveedor uuid DEFAULT NULL,
  p_fecha_ingreso date DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  a mantenimiento.activos%ROWTYPE;
  v_proveedor_nombre text;
  v_fecha date;
BEGIN
  IF NOT public.flota_puede_operar(p_activo, true) THEN
    RAISE EXCEPTION 'No tenés permiso para cambiar el estado' USING ERRCODE = '42501';
  END IF;

  IF p_estado IS NULL OR p_estado NOT IN ('operativo', 'operativo_condicionado', 'en_reparacion', 'baja') THEN
    RAISE EXCEPTION 'Estado inválido';
  END IF;

  SELECT * INTO a FROM mantenimiento.activos WHERE id = p_activo FOR UPDATE;

  IF p_estado = 'en_reparacion' THEN
    IF p_proveedor IS NULL THEN
      RAISE EXCEPTION 'Para pasar a En reparación debés seleccionar el proveedor o taller donde ingresa el vehículo';
    END IF;
    SELECT p.nombre INTO v_proveedor_nombre
    FROM mantenimiento.proveedores p
    WHERE p.id = p_proveedor;
    IF v_proveedor_nombre IS NULL THEN
      RAISE EXCEPTION 'Proveedor no encontrado';
    END IF;
    v_fecha = coalesce(p_fecha_ingreso, (clock_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date);

    IF p_ticket IS NOT NULL THEN
      UPDATE mantenimiento.tickets
      SET
        proveedor_id = p_proveedor,
        estado = CASE WHEN estado = 'abierto' THEN 'en_progreso' ELSE estado END,
        updated_at = clock_timestamp()
      WHERE id = p_ticket
        AND activo_id = p_activo;
    END IF;
  END IF;

  IF a.estado = p_estado AND (p_estado <> 'en_reparacion' OR coalesce((a.estado_notas::jsonb)->>'proveedor_id', '') = coalesce(p_proveedor::text, '')) THEN
    RETURN to_jsonb(a);
  END IF;

  UPDATE mantenimiento.activos
  SET
    estado = p_estado,
    proveedor_servicio_id = CASE WHEN p_estado = 'en_reparacion' AND p_proveedor IS NOT NULL THEN p_proveedor ELSE proveedor_servicio_id END,
    estado_notas = jsonb_build_object(
      'motivo', trim(p_motivo),
      'evidencia', p_evidencia,
      'ticket_id', p_ticket,
      'proveedor_id', CASE WHEN p_estado = 'en_reparacion' THEN p_proveedor ELSE NULL END,
      'proveedor_nombre', CASE WHEN p_estado = 'en_reparacion' THEN v_proveedor_nombre ELSE NULL END,
      'fecha_ingreso', CASE WHEN p_estado = 'en_reparacion' THEN v_fecha::text ELSE NULL END
    )::text
  WHERE id = p_activo
  RETURNING * INTO a;

  RETURN to_jsonb(a);
END $$;

-- Permisos mínimos de RPC (requieren confirmación expresa de Nicolás antes de aplicar en producción, AGENTS.md §0.3)
REVOKE ALL ON FUNCTION
  public.flota_puede_operar(uuid, boolean),
  public.flota_hallazgo_registrar(uuid, uuid, text, text, text),
  public.flota_estado_cambiar(uuid, text, text, text, uuid, uuid, date),
  public.flota_auditar_activo(),
  public.flota_proteger_historial(),
  public.flota_sincronizar_estado_por_ticket()
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.flota_puede_operar(uuid, boolean),
  public.flota_hallazgo_registrar(uuid, uuid, text, text, text),
  public.flota_estado_cambiar(uuid, text, text, text, uuid, uuid, date)
TO authenticated;

REVOKE ALL ON FUNCTION
  public.flota_auditar_activo(),
  public.flota_proteger_historial(),
  public.flota_sincronizar_estado_por_ticket()
FROM authenticated;

COMMIT;
