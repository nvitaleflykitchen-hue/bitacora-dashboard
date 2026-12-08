-- Tabla privada de cortes operativos publicados por Fly-Ops (OpenCode)
-- Solo legible y editable por nicolasvitale8@gmail.com (y service_role desde /api/copiloto-briefing).

CREATE TABLE IF NOT EXISTS bitacora.copiloto_briefings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_email text NOT NULL DEFAULT 'nicolasvitale8@gmail.com' CHECK (owner_email = 'nicolasvitale8@gmail.com'),
  titulo text NOT NULL,
  agente text NOT NULL DEFAULT 'Fly-Ops',
  modelo text NOT NULL DEFAULT 'OpenCode',
  resumen text NOT NULL DEFAULT '',
  prioridades jsonb NOT NULL DEFAULT '[]'::jsonb,
  indicadores jsonb NOT NULL DEFAULT '[]'::jsonb,
  proximos_cortes jsonb NOT NULL DEFAULT '[]'::jsonb,
  contenido_md text NOT NULL DEFAULT '',
  corte_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS copiloto_briefings_corte_idx
  ON bitacora.copiloto_briefings (corte_at DESC);

ALTER TABLE bitacora.copiloto_briefings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE bitacora.copiloto_briefings FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE bitacora.copiloto_briefings TO authenticated;

DROP POLICY IF EXISTS copiloto_briefings_owner_only ON bitacora.copiloto_briefings;
CREATE POLICY copiloto_briefings_owner_only
  ON bitacora.copiloto_briefings
  FOR ALL
  TO authenticated
  USING (lower(coalesce(auth.jwt() ->> 'email', '')) = 'nicolasvitale8@gmail.com')
  WITH CHECK (lower(coalesce(auth.jwt() ->> 'email', '')) = 'nicolasvitale8@gmail.com');
