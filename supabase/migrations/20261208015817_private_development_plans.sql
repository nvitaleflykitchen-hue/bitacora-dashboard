-- REVIEW: explicit approval required before applying to mixyhfdlzjarvszinytk.
-- Isolated from CAPA, search, integrations, notifications and shared attachments.
CREATE TABLE bitacora.planes_privados (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo text NOT NULL CHECK (length(titulo) BETWEEN 1 AND 250),
  objetivo text NOT NULL,
  fecha_inicio date NOT NULL,
  duracion_dias integer NOT NULL CHECK (duracion_dias BETWEEN 1 AND 730),
  etapas jsonb NOT NULL CHECK (jsonb_typeof(etapas) = 'array'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE bitacora.planes_privados_miembros (
  plan_id uuid NOT NULL REFERENCES bitacora.planes_privados(id),
  perfil_id uuid NOT NULL REFERENCES bitacora.perfiles(id),
  acceso text NOT NULL CHECK (acceso IN ('participante','supervisor')),
  nombre_visible text NOT NULL,
  PRIMARY KEY (plan_id,perfil_id)
);
CREATE INDEX planes_privados_miembro_perfil ON bitacora.planes_privados_miembros(perfil_id,plan_id);
CREATE TABLE bitacora.planes_privados_entregables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES bitacora.planes_privados(id),
  etapa integer NOT NULL CHECK (etapa BETWEEN 1 AND 24),
  orden integer NOT NULL,
  titulo text NOT NULL CHECK (length(titulo) BETWEEN 1 AND 500),
  dia_limite integer NOT NULL CHECK (dia_limite BETWEEN 1 AND 730),
  UNIQUE(plan_id,id),
  UNIQUE(plan_id,etapa,orden)
);
CREATE TABLE bitacora.planes_privados_avances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL,
  entregable_id uuid NOT NULL,
  autor_id uuid NOT NULL DEFAULT auth.uid() REFERENCES bitacora.perfiles(id),
  autor_nombre text NOT NULL DEFAULT '',
  estado text NOT NULL CHECK (estado IN ('pendiente','en_curso','bloqueado','presentado','validado')),
  progreso integer NOT NULL CHECK (progreso BETWEEN 0 AND 100),
  detalle text NOT NULL CHECK (length(trim(detalle)) BETWEEN 1 AND 5000),
  evidencia text NOT NULL DEFAULT '' CHECK (length(evidencia)<=5000),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  FOREIGN KEY(plan_id,entregable_id) REFERENCES bitacora.planes_privados_entregables(plan_id,id),
  CHECK (estado <> 'validado' OR (progreso=100 AND length(trim(evidencia))>0))
);
CREATE INDEX planes_privados_avances_plan ON bitacora.planes_privados_avances(plan_id,created_at DESC);
CREATE FUNCTION bitacora.registrar_autor_plan_privado() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  NEW.autor_id := auth.uid();
  NEW.autor_nombre := coalesce((SELECT nombre FROM bitacora.perfiles WHERE id=auth.uid()),'Integrante autorizado');
  NEW.created_at := clock_timestamp();
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION bitacora.registrar_autor_plan_privado() FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION bitacora.registrar_autor_plan_privado() TO authenticated;
CREATE TRIGGER planes_privados_autor BEFORE INSERT ON bitacora.planes_privados_avances
FOR EACH ROW EXECUTE FUNCTION bitacora.registrar_autor_plan_privado();
CREATE TABLE bitacora.planes_privados_documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id uuid NOT NULL REFERENCES bitacora.planes_privados(id),
  titulo text NOT NULL,
  audiencia text NOT NULL CHECK (audiencia IN ('todos','supervisores')),
  contenido text NOT NULL,
  archivo_nombre text,
  archivo_base64 text CHECK (length(archivo_base64)<=5000000),
  UNIQUE(plan_id,audiencia)
);

ALTER TABLE bitacora.planes_privados ENABLE ROW LEVEL SECURITY;
ALTER TABLE bitacora.planes_privados_miembros ENABLE ROW LEVEL SECURITY;
ALTER TABLE bitacora.planes_privados_entregables ENABLE ROW LEVEL SECURITY;
ALTER TABLE bitacora.planes_privados_avances ENABLE ROW LEVEL SECURITY;
ALTER TABLE bitacora.planes_privados_documentos ENABLE ROW LEVEL SECURITY;

-- Explicit membership, never a global admin role or site/group assignment.
-- Members only see their own authorization record, avoiding recursive policies.
CREATE POLICY planes_privados_miembro_propio ON bitacora.planes_privados_miembros
FOR SELECT TO authenticated USING (
  perfil_id=(SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM bitacora.perfiles p WHERE p.id=(SELECT auth.uid())
    AND p.activo AND NOT coalesce(p.must_change_password,false)
  )
);
CREATE POLICY planes_privados_lectura ON bitacora.planes_privados
FOR SELECT TO authenticated USING (EXISTS (
  SELECT 1 FROM bitacora.planes_privados_miembros m WHERE m.plan_id=planes_privados.id
));
CREATE POLICY planes_privados_entregables_lectura ON bitacora.planes_privados_entregables
FOR SELECT TO authenticated USING (EXISTS (
  SELECT 1 FROM bitacora.planes_privados_miembros m WHERE m.plan_id=planes_privados_entregables.plan_id
));
CREATE POLICY planes_privados_avances_lectura ON bitacora.planes_privados_avances
FOR SELECT TO authenticated USING (EXISTS (
  SELECT 1 FROM bitacora.planes_privados_miembros m WHERE m.plan_id=planes_privados_avances.plan_id
));
CREATE POLICY planes_privados_avances_alta ON bitacora.planes_privados_avances
FOR INSERT TO authenticated WITH CHECK (
  autor_id=(SELECT auth.uid()) AND EXISTS (
    SELECT 1 FROM bitacora.planes_privados_miembros m
    WHERE m.plan_id=planes_privados_avances.plan_id
    AND (planes_privados_avances.estado<>'validado' OR m.acceso='supervisor')
  )
);
CREATE POLICY planes_privados_documentos_lectura ON bitacora.planes_privados_documentos
FOR SELECT TO authenticated USING (EXISTS (
  SELECT 1 FROM bitacora.planes_privados_miembros m
  WHERE m.plan_id=planes_privados_documentos.plan_id
  AND (planes_privados_documentos.audiencia='todos' OR m.acceso='supervisor')
));

-- Remove inherited default grants as well. Integrations use service_role and
-- must not acquire access to private plans through BYPASSRLS.
REVOKE ALL ON bitacora.planes_privados,bitacora.planes_privados_miembros,
  bitacora.planes_privados_entregables,bitacora.planes_privados_avances,
  bitacora.planes_privados_documentos FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON bitacora.planes_privados,bitacora.planes_privados_miembros,
  bitacora.planes_privados_entregables,bitacora.planes_privados_avances,
  bitacora.planes_privados_documentos TO authenticated;
-- Actor and timestamp are database defaults, never client-supplied values.
GRANT INSERT(plan_id,entregable_id,estado,progreso,detalle,evidencia)
  ON bitacora.planes_privados_avances TO authenticated;
-- No client UPDATE/DELETE, no membership management or public links.
-- Rollback without destroying data: REVOKE ALL ON these five tables FROM authenticated.
