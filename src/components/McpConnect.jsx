import React, { useEffect, useState } from 'react'
import { AuthProvider, useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import LoginPage from './LoginPage'

function Consent() {
  const { user, loading } = useAuth()
  const [details, setDetails] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const request = new URLSearchParams(window.location.search).get('request') ?? ''
  useEffect(() => {
    const controller = new AbortController()
    supabase.auth.getSession().then(({ data: { session } }) => fetch(`/api/mcp-consent?request=${encodeURIComponent(request)}`, { signal: controller.signal, cache: 'no-store', headers: session ? { Authorization: `Bearer ${session.access_token}` } : {} }))
      .then(async response => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Solicitud no disponible'); setDetails(data) })
      .catch(e => { if (e.name !== 'AbortError') setError(e.message) })
    return () => controller.abort()
  }, [request, user?.id])
  async function decide(approve) {
    setBusy(true); setError('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) throw new Error('Tu sesión venció. Iniciá sesión nuevamente.')
      const response = await fetch('/api/mcp-consent', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ request, approve }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'No se pudo autorizar')
      const target = new URL(data.redirect_url)
      if (target.protocol !== 'https:' || target.origin !== details.redirect_origin) throw new Error('Destino de autorización no válido')
      window.location.assign(target.href)
    } catch (e) { setError(e.message); setBusy(false) }
  }
  if (loading) return <p role="status">Verificando sesión…</p>
  if (!user) return <LoginPage />
  return <main style={{ maxWidth: 620, margin: '8vh auto', padding: 28, fontSize: 16 }}>
    <h1>Conectar Fly Gestión</h1>
    <p>Sesión: {user.email}</p>
    {details && <>
      <h2>{details.client_name}</h2>
      <p>Destino de la conexión: <strong>{details.redirect_origin}</strong>. El nombre lo informa la aplicación solicitante; verificá que sea la conexión que acabás de iniciar.</p>
      <p>Permitirá utilizar las operaciones habilitadas en tu configuración con un alcance máximo solicitado de sedes: {details.sede_ids.join(', ')}.</p>
      <p>{details.scope?.split(' ').includes('mcp:write') ? 'Solicita consultas y creación o actualización de tareas y tickets autorizados. No permite borrados, cierres ni aprobaciones.' : 'Solicita acceso de solo lectura.'} {details.authorization_days ? `La autorización dura hasta ${details.authorization_days} días, con caducidad tras ${details.inactivity_days} días sin actividad. Los tokens se renuevan automáticamente sin extender ese límite.` : 'La vigencia se determina según tu perfil al autorizar.'} No comparte tu contraseña ni la clave de Supabase.</p>
      <p>El servidor limita cada consulta a tus permisos y sedes vigentes. Podés revocar la conexión desde tu asistente o solicitar a Administración que retire tu autorización MCP.</p>
      <div style={{ display: 'flex', gap: 16, marginTop: 24 }}>
        <button type="button" className="btn" disabled={busy} onClick={() => decide(false)}>Cancelar conexión</button>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => decide(true)}>{busy ? 'Procesando…' : details.scope?.split(' ').includes('mcp:write') ? 'Autorizar consultas y escrituras' : 'Autorizar consultas'}</button>
      </div>
    </>}
    {!details && !error && <p role="status">Cargando solicitud…</p>}
    {error && <p role="alert">{error}</p>}
  </main>
}

export default function McpConnect() {
  return <AuthProvider><Consent /></AuthProvider>
}
