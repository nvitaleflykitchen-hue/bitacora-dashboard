-- El rol grupo se limita a su grupo, no a sede_ids históricos. Conserva los permisos de función ya aprobados.
CREATE OR REPLACE FUNCTION public.flota_puede_operar(p_activo uuid, p_gestion boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS (SELECT 1 FROM bitacora.perfiles p JOIN mantenimiento.activos a ON a.id=p_activo
 WHERE p.id=auth.uid() AND p.activo AND NOT coalesce(p.must_change_password,false)
 AND a.tipo='VEHICULO'
 AND lower(coalesce(p.email,'')) NOT IN ('tecnica@flykitchen.com.ar','fabifranco13@gmail.com','rrhh.higieneyseguridad.emp@gmail.com')
 AND p.rol=ANY(CASE WHEN p_gestion THEN ARRAY['admin','editor','flota','encargado'] ELSE ARRAY['admin','editor','flota','encargado','grupo','sede','operario','mnt_editor'] END)
 AND (p.rol IN ('admin','editor','flota') OR (p.rol IN ('encargado','sede','operario','mnt_editor') AND a.sede_id=ANY(coalesce(p.sede_ids,'{}')))
 OR (p.rol='grupo' AND EXISTS(SELECT 1 FROM bitacora.sedes s WHERE s.id=a.sede_id AND s.grupo_id=p.grupo_id))
 OR EXISTS(SELECT 1 FROM bitacora.perfil_permisos x WHERE x.perfil_id=p.id AND x.modulo='mantenimiento' AND x.accion='manage_all' AND x.activo)))
$$;
