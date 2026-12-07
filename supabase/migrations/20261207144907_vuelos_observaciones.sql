-- Pendiente de aprobación explícita antes de aplicar en producción.
ALTER TABLE bitacora.vuelos_calendario
  ADD COLUMN IF NOT EXISTS observaciones text;
ALTER TABLE bitacora.vuelos_programados
  ADD COLUMN IF NOT EXISTS observaciones text;
