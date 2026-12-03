-- AUTORIZADA Y APLICADA 2026-12-03: exclusivo mixyhfdlzjarvszinytk (cerdova-db).
-- Reutiliza activos, tickets y visitas. No elimina datos ni cambia políticas RLS.
BEGIN;
CREATE OR REPLACE FUNCTION public.flota_puede_operar(p_activo uuid, p_gestion boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS (SELECT 1 FROM bitacora.perfiles p JOIN mantenimiento.activos a ON a.id=p_activo
 WHERE p.id=auth.uid() AND p.activo AND NOT coalesce(p.must_change_password,false)
 AND a.tipo='VEHICULO'
 AND lower(coalesce(p.email,'')) NOT IN ('tecnica@flykitchen.com.ar','fabifranco13@gmail.com','rrhh.higieneyseguridad.emp@gmail.com')
 AND p.rol=ANY(CASE WHEN p_gestion THEN ARRAY['admin','editor','flota','encargado'] ELSE ARRAY['admin','editor','flota','encargado','grupo','sede','operario','mnt_editor'] END)
 AND (p.rol IN ('admin','editor','flota') OR a.sede_id=ANY(coalesce(p.sede_ids,'{}'))
 OR (p.rol='grupo' AND EXISTS(SELECT 1 FROM bitacora.sedes s WHERE s.id=a.sede_id AND s.grupo_id=p.grupo_id))
 OR EXISTS(SELECT 1 FROM bitacora.perfil_permisos x WHERE x.perfil_id=p.id AND x.modulo='mantenimiento' AND x.accion='manage_all' AND x.activo)))
$$;
CREATE OR REPLACE FUNCTION public.flota_auditar_activo()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE datos jsonb; persona text; cerrado boolean; cambios jsonb;
BEGIN
 IF NEW.tipo IS DISTINCT FROM 'VEHICULO' THEN RETURN NEW; END IF;
 cambios=jsonb_build_object('estado',NEW.estado,'sede_id',NEW.sede_id,'responsable',NEW.responsable,'km_actual',NEW.km_actual,'km_lectura_fecha',NEW.km_lectura_fecha);
 IF cambios=jsonb_build_object('estado',OLD.estado,'sede_id',OLD.sede_id,'responsable',OLD.responsable,'km_actual',OLD.km_actual,'km_lectura_fecha',OLD.km_lectura_fecha) THEN RETURN NEW; END IF;
 IF auth.uid() IS NULL OR NOT public.flota_puede_operar(OLD.id) THEN RAISE EXCEPTION 'No tenés permiso para modificar este vehículo' USING ERRCODE='42501'; END IF;
 SELECT coalesce(nullif(nombre,''),email) INTO persona FROM bitacora.perfiles WHERE id=auth.uid();
 IF NEW.estado IS DISTINCT FROM OLD.estado THEN
   BEGIN datos=NEW.estado_notas::jsonb; EXCEPTION WHEN others THEN datos=NULL; END;
   IF jsonb_typeof(datos) IS DISTINCT FROM 'object' OR length(trim(coalesce(datos->>'motivo','')))<5 THEN RAISE EXCEPTION 'Indicá el motivo del cambio de estado (mínimo 5 caracteres)'; END IF;
   IF NOT public.flota_puede_operar(OLD.id,true) AND NOT (NEW.estado='en_reparacion' AND EXISTS(SELECT 1 FROM mantenimiento.tickets t WHERE t.activo_id=OLD.id AND t.prioridad='critica' AND t.estado NOT IN ('cerrado','resuelto','cancelado','rechazado'))) THEN RAISE EXCEPTION 'No tenés permiso para cambiar el estado' USING ERRCODE='42501'; END IF;
   IF NEW.estado='operativo' THEN
     IF EXISTS(SELECT 1 FROM mantenimiento.tickets t WHERE t.activo_id=OLD.id AND t.prioridad='critica' AND t.estado NOT IN ('cerrado','resuelto','cancelado','rechazado')) THEN RAISE EXCEPTION 'Hay tickets críticos pendientes; no se puede rehabilitar'; END IF;
     SELECT EXISTS(SELECT 1 FROM mantenimiento.tickets t WHERE t.id::text=datos->>'ticket_id' AND t.activo_id=OLD.id AND t.estado IN ('cerrado','resuelto')) INTO cerrado;
     IF NOT cerrado OR coalesce(datos->>'evidencia','') !~ '^https://' THEN RAISE EXCEPTION 'La rehabilitación requiere un ticket resuelto del vehículo y una evidencia HTTPS'; END IF;
   END IF;
   NEW.estado_cambiado_at=clock_timestamp();
 END IF;
 IF NEW.sede_id IS DISTINCT FROM OLD.sede_id OR NEW.responsable IS DISTINCT FROM OLD.responsable THEN
   IF NOT public.flota_puede_operar(OLD.id,true) THEN RAISE EXCEPTION 'No tenés permiso para reasignar el vehículo' USING ERRCODE='42501'; END IF;
   IF NEW.sede_id IS DISTINCT FROM OLD.sede_id AND NOT public.aero_checklist_acceso(NEW.sede_id) THEN RAISE EXCEPTION 'Sede de destino no autorizada' USING ERRCODE='42501'; END IF;
 END IF;
 NEW.updated_at=clock_timestamp();
 INSERT INTO mantenimiento.visitas_activo(activo_id,fecha,visitante,tipo_visita,created_by,observacion)
 VALUES(NEW.id,clock_timestamp(),persona,'otro',auth.uid(),'ESTADO_VEHICULO::'||jsonb_build_object('antes',jsonb_build_object('estado',OLD.estado,'sede_id',OLD.sede_id,'responsable',OLD.responsable,'km_actual',OLD.km_actual),'despues',cambios,'motivo',coalesce(datos->>'motivo','Actualización de ficha'),'evidencia',datos->>'evidencia','ticket_id',datos->>'ticket_id','autor_id',auth.uid(),'autor',persona)::text);
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS flota_auditar_activo ON mantenimiento.activos;
CREATE TRIGGER flota_auditar_activo BEFORE UPDATE ON mantenimiento.activos FOR EACH ROW EXECUTE FUNCTION public.flota_auditar_activo();
CREATE OR REPLACE FUNCTION public.flota_proteger_historial()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP IN ('UPDATE','DELETE') AND (starts_with(coalesce(OLD.observacion,''),'ESTADO_VEHICULO::') OR starts_with(coalesce(OLD.observacion,''),'HALLAZGO_VEHICULO::')) THEN RAISE EXCEPTION 'El historial de flota es inmutable'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF starts_with(coalesce(NEW.observacion,''),'ESTADO_VEHICULO::') AND pg_trigger_depth()<2 THEN RAISE EXCEPTION 'El historial de estado se genera desde el vehículo'; END IF;
 IF starts_with(coalesce(NEW.observacion,''),'HALLAZGO_VEHICULO::') THEN
   IF NOT public.flota_puede_operar(NEW.activo_id) THEN RAISE EXCEPTION 'Vehículo no autorizado' USING ERRCODE='42501'; END IF;
   NEW.created_by=auth.uid(); NEW.fecha=clock_timestamp();
   SELECT coalesce(nullif(nombre,''),email) INTO NEW.visitante FROM bitacora.perfiles WHERE id=auth.uid();
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS flota_proteger_historial ON mantenimiento.visitas_activo;
CREATE TRIGGER flota_proteger_historial BEFORE INSERT OR UPDATE OR DELETE ON mantenimiento.visitas_activo FOR EACH ROW EXECUTE FUNCTION public.flota_proteger_historial();
CREATE OR REPLACE FUNCTION public.flota_hallazgo_registrar(p_id uuid,p_activo uuid,p_item text,p_valor text,p_nota text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a mantenimiento.activos%ROWTYPE; t mantenimiento.tickets%ROWTYPE; h mantenimiento.visitas_activo%ROWTYPE; datos jsonb; persona text; marca text; entrada text;
BEGIN
 IF NOT public.flota_puede_operar(p_activo) THEN RAISE EXCEPTION 'Vehículo no autorizado' USING ERRCODE='42501'; END IF;
 IF p_id IS NULL OR p_item IS NULL OR p_item NOT IN ('balizas','frenos','luces','tablero','aceite','rampa','neumaticos','agua','combustible','matafuego','cabina','caja_limpia','seguro','tarjeta_verde','parking','cubiertas','urea','conos','calzas','hidraulico','caja','patas','grasa') OR p_valor IS NULL OR p_valor NOT IN ('observado','nc','critico') OR length(trim(coalesce(p_nota,''))) NOT BETWEEN 5 AND 4000 THEN RAISE EXCEPTION 'Hallazgo inválido: revisá punto, criticidad y descripción'; END IF;
 -- Mismo bloqueo para hallazgos y rehabilitación; ningún estado se levanta por un control limpio.
 SELECT * INTO a FROM mantenimiento.activos WHERE id=p_activo FOR UPDATE;
 IF a.estado='baja' THEN RAISE EXCEPTION 'El vehículo está dado de baja'; END IF;
 SELECT * INTO h FROM mantenimiento.visitas_activo WHERE id=p_id;
 IF FOUND THEN
   IF h.activo_id IS DISTINCT FROM p_activo OR h.created_by IS DISTINCT FROM auth.uid() OR NOT starts_with(h.observacion,'HALLAZGO_VEHICULO::') THEN RAISE EXCEPTION 'Identificador de solicitud en conflicto'; END IF;
   datos=substring(h.observacion FROM length('HALLAZGO_VEHICULO::')+1)::jsonb;
   IF datos->>'item' IS DISTINCT FROM p_item OR datos->>'valor' IS DISTINCT FROM p_valor OR datos->>'nota' IS DISTINCT FROM trim(p_nota) THEN RAISE EXCEPTION 'Solicitud ya registrada con otro contenido'; END IF;
   SELECT * INTO t FROM mantenimiento.tickets WHERE id::text=datos->>'ticket_id'; RETURN to_jsonb(t);
 END IF;
 marca='[CHECKLIST:'||p_item||']';
 SELECT coalesce(nullif(nombre,''),email) INTO persona FROM bitacora.perfiles WHERE id=auth.uid();
 entrada=clock_timestamp()::text||' · '||persona||' · '||p_valor||': '||trim(p_nota);
 SELECT * INTO t FROM mantenimiento.tickets WHERE activo_id=p_activo AND position(marca in descripcion)>0 AND estado NOT IN ('resuelto','cerrado','cancelado','rechazado') ORDER BY created_at,id LIMIT 1 FOR UPDATE;
 IF FOUND THEN
   UPDATE mantenimiento.tickets SET diagnostico=concat_ws(E'\n\n',nullif(diagnostico,''),entrada),prioridad=CASE WHEN p_valor='critico' OR prioridad='critica' THEN 'critica' ELSE 'alta' END,updated_at=clock_timestamp() WHERE id=t.id RETURNING * INTO t;
 ELSE
   INSERT INTO mantenimiento.tickets(activo_id,activo_nombre,sede_id,sede,tipo,descripcion,diagnostico,estado,prioridad,categoria,creado_por)
   VALUES(a.id,a.nombre,a.sede_id,coalesce(a.sede_nombre,a.sede),'correctivo',marca||' '||p_item||' · '||a.nombre,entrada,'abierto',CASE WHEN p_valor='critico' THEN 'critica' ELSE 'alta' END,'Vehiculos',auth.uid()) RETURNING * INTO t;
 END IF;
 INSERT INTO mantenimiento.visitas_activo(id,activo_id,fecha,visitante,tipo_visita,created_by,observacion)
 VALUES(p_id,a.id,clock_timestamp(),persona,'inspeccion',auth.uid(),'HALLAZGO_VEHICULO::'||jsonb_build_object('item',p_item,'valor',p_valor,'nota',trim(p_nota),'ticket_id',t.id)::text);
 IF p_valor='critico' AND a.estado='operativo' THEN
   UPDATE mantenimiento.activos SET estado='en_reparacion',estado_notas=jsonb_build_object('motivo','Hallazgo crítico: '||p_item||' · '||trim(p_nota),'ticket_id',t.id,'hallazgo_id',p_id)::text WHERE id=a.id;
 END IF;
 RETURN to_jsonb(t);
END $$;
CREATE OR REPLACE FUNCTION public.flota_estado_cambiar(p_activo uuid,p_estado text,p_motivo text,p_evidencia text DEFAULT NULL,p_ticket uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE a mantenimiento.activos%ROWTYPE;
BEGIN
 IF NOT public.flota_puede_operar(p_activo,true) THEN RAISE EXCEPTION 'No tenés permiso para cambiar el estado' USING ERRCODE='42501'; END IF;
 IF p_estado IS NULL OR p_estado NOT IN ('operativo','en_reparacion','baja') THEN RAISE EXCEPTION 'Estado inválido'; END IF;
 SELECT * INTO a FROM mantenimiento.activos WHERE id=p_activo FOR UPDATE;
 IF a.estado=p_estado THEN RETURN to_jsonb(a); END IF;
 UPDATE mantenimiento.activos SET estado=p_estado,estado_notas=jsonb_build_object('motivo',trim(p_motivo),'evidencia',p_evidencia,'ticket_id',p_ticket)::text WHERE id=p_activo RETURNING * INTO a;
 RETURN to_jsonb(a);
END $$;
-- Permisos mínimos de RPC: requieren aprobación explícita según AGENTS.md §0.3.
REVOKE ALL ON FUNCTION public.flota_puede_operar(uuid,boolean),public.flota_hallazgo_registrar(uuid,uuid,text,text,text),public.flota_estado_cambiar(uuid,text,text,text,uuid),public.flota_auditar_activo(),public.flota_proteger_historial() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.flota_puede_operar(uuid,boolean),public.flota_hallazgo_registrar(uuid,uuid,text,text,text),public.flota_estado_cambiar(uuid,text,text,text,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.flota_auditar_activo(),public.flota_proteger_historial() FROM authenticated;
COMMIT;
