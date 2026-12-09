-- Reportes confidenciales en bitacora.registros:
-- Cuando confidencial = true, solo pueden verlos (e insertarlos)
-- Oscar Alegre, Nicolás Vitale y Benjamín García Abalos.

ALTER TABLE bitacora.registros
  ADD COLUMN IF NOT EXISTS confidencial boolean NOT NULL DEFAULT false;

-- Permitir reportes confidenciales sin chocar con el índice único de reportes públicos por sede/turno/día
DROP INDEX IF EXISTS bitacora.registros_sede_turno_dia_uq;
CREATE UNIQUE INDEX registros_sede_turno_dia_uq
  ON bitacora.registros USING btree (
    sede_id,
    turno,
    (((fecha_reporte AT TIME ZONE 'America/Argentina/Buenos_Aires'::text))::date)
  )
  WHERE (turno IS NOT NULL AND sede_id IS NOT NULL AND NOT confidencial);

-- Política RESTRICTIVE: se combina con AND sobre todas las políticas permisivas existentes,
-- garantizando que nadie fuera de los 3 autorizados pueda leer filas con confidencial = true.
DROP POLICY IF EXISTS registros_confidencial_select ON bitacora.registros;
CREATE POLICY registros_confidencial_select
  ON bitacora.registros
  AS RESTRICTIVE
  FOR SELECT
  TO authenticated
  USING (
    NOT confidencial
    OR lower(coalesce(auth.jwt() ->> 'email', '')) IN (
      'alegre.oscar@yahoo.com.ar',
      'nicolasvitale8@gmail.com',
      'gerencia@flykitchen.com.ar'
    )
  );

DROP POLICY IF EXISTS registros_confidencial_insert ON bitacora.registros;
CREATE POLICY registros_confidencial_insert
  ON bitacora.registros
  AS RESTRICTIVE
  FOR INSERT
  TO authenticated
  WITH CHECK (
    NOT confidencial
    OR lower(coalesce(auth.jwt() ->> 'email', '')) IN (
      'alegre.oscar@yahoo.com.ar',
      'nicolasvitale8@gmail.com',
      'gerencia@flykitchen.com.ar'
    )
  );
