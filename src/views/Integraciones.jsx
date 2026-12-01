import React, { useCallback, useEffect, useState } from 'react'
import IntegrationAdministration from './IntegrationAdministration'
import { supabase } from '../lib/supabase'

const labels = { authorized: 'Autorización vigente', revoked: 'Revocada', expired: 'Vencida o sin completar' }
const toolLabels = { get_auditorias: 'Auditorías', get_capa_acciones: 'Acciones CAPA', get_registros_temperatura: 'Novedades de cadena de frío', get_checklists: 'Checklists' }

async function request(options = {}) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Tu sesión venció. Volvé a ingresar.')
  const response = await fetch('/api/integrations', {
    ...options, cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
  })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error?.message || 'No se pudo consultar Integraciones')
  return body.data
}

export default function Integraciones() {
  const [data, setData] = useState(null), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [confirmId, setConfirmId] = useState(null), [notice, setNotice] = useState('')
  const load = useCallback(async () => {
    setBusy(true); setError('')
    try { setData(await request()) } catch (cause) { setData(null); setError(cause.message) }
    finally { setBusy(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  async function revoke(id) {
    setBusy(true); setError(''); setNotice('')
    try {
      await request({ method: 'POST', body: JSON.stringify({ action: 'revoke', id }) })
      setConfirmId(null); setNotice('Autorización revocada. El asistente ya no puede utilizarla.')
      await load()
    } catch (cause) { setError(cause.message) }
    finally { setBusy(false) }
  }
  async function copyUrl() {
    try { await navigator.clipboard.writeText(data.mcp_url); setNotice('URL copiada') }
    catch { setNotice('Seleccioná y copiá la URL del campo.') }
  }
  return <section className="flex-1 min-h-0 overflow-y-auto space-y-4" style={{ padding: 16, width: '100%', maxWidth: 1100, margin: '0 auto' }}>
    <header><h1 className="font-title text-xl">Integraciones</h1><p style={{ color: 'var(--text-dim)' }}>Conexiones individuales con asistentes y sistemas externos.</p></header>
    <button className="btn-ghost" disabled={busy} onClick={load}>Actualizar</button>
    {busy && <p role="status">Consultando…</p>}
    {error && <p role="alert">{error}</p>}
    {notice && <p role="status">{notice}</p>}
    {data && <>
      {data.actor_id && <IntegrationAdministration data={data} request={request} reload={load} />}
      <section className="glass rounded p-4 space-y-3">
        <h2 className="font-title">Conexiones IA</h2>
        <p>{data.enabled ? 'Tu cuenta está habilitada para consultas.' : 'Tu cuenta no está habilitada para nuevas conexiones. Podés revisar las autorizaciones existentes.'}</p>
        <label style={{ display: 'block' }}>URL del servidor MCP<input aria-label="URL del servidor MCP" className="input-dark" readOnly value={data.mcp_url} style={{ width: '100%' }} /></label>
        <button className="btn-ghost" onClick={copyUrl}>Copiar URL</button>
        <p>Consultas habilitadas: {data.tools.map(name => toolLabels[name] || name).join(', ') || 'ninguna'}.</p>
        <p>MCP permite las operaciones consentidas y autorizadas. Las claves API y las escrituras REST se administran por usuario y configuración.</p>
      </section>
      <section className="glass rounded p-4 space-y-3">
        <h2 className="font-title">Autorizaciones</h2>
        <p>Últimas {data.limit} autorizaciones disponibles. Una autorización vigente no confirma que el asistente esté conectado.</p>
        {!data.connections.length && <p>No hay autorizaciones registradas.</p>}
        <ul className="space-y-3">{data.connections.map(connection => <li key={connection.id} className="rounded p-3" style={{ border: '1px solid var(--text-dim)' }}>
          <strong>{connection.owner_name}</strong> · {labels[connection.status]}
          <p>Creada: {new Date(connection.created_at).toLocaleString('es-AR')}</p>
          {connection.refresh_expires_at && <p>Vence: {new Date(connection.refresh_expires_at).toLocaleString('es-AR')}</p>}
          {!connection.revoked_at && (confirmId === connection.id ? <div>
            <p>¿Revocar esta autorización? Para volver a utilizarla habrá que conectar el asistente nuevamente.</p>
            <button className="btn-primary" disabled={busy} onClick={() => revoke(connection.id)}>Confirmar revocación</button>
            <button className="btn-ghost" disabled={busy} onClick={() => setConfirmId(null)}>Cancelar</button>
          </div> : <button className="btn-ghost" disabled={busy} onClick={() => setConfirmId(connection.id)}>Revocar autorización</button>)}
        </li>)}</ul>
      </section>
      <section className="glass rounded p-4 space-y-3">
        <h2 className="font-title">Conectar un asistente</h2>
        <ol style={{ listStyle: 'decimal', paddingLeft: 24 }}>
          <li>Copiá la URL del servidor.</li>
          <li>Agregá una conexión MCP personalizada en Claude o ChatGPT, si tu plan y tu organización lo permiten.</li>
          <li>Iniciá sesión en Fly Gestión y revisá el destino antes de autorizar.</li>
          <li>Probá una consulta de las herramientas habilitadas.</li>
        </ol>
        <p>No compartas contraseñas ni credenciales de Supabase. La compatibilidad de cada cliente requiere completar su prueba de conexión.</p>
        <p>La API REST de consultas está {data.rest_enabled ? 'habilitada en el servidor' : 'deshabilitada'}. La habilitación no implica que se haya verificado su funcionamiento desde un cliente externo.</p>
      </section>
    </>}
  </section>
}
