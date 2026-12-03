import React, { useState } from 'react'
import { AuthProvider, useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import LoginPage from './LoginPage'

const ownerId = '626b2a44-be84-4b3e-a03f-505eaf9d195e'

function Recovery() {
  const { user, loading } = useAuth()
  const [factor, setFactor] = useState(null), [qr, setQr] = useState(''), [code, setCode] = useState('')
  const [pending, setPending] = useState([]), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('')
  async function run(action) {
    setBusy(true); setError(''); setMessage('')
    try { await action() } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function prepare(enroll = false) {
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error) throw error
    const existing = data.totp.find(f => f.status === 'verified')
    if (existing) { setFactor(existing.id); return }
    if (!enroll) { setMessage('Primero activá un autenticador para esta cuenta.'); return }
    const result = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Recuperación Fly Gestión' })
    if (result.error) throw result.error
    setFactor(result.data.id); setQr(result.data.totp.qr_code)
  }
  async function recover(id = null) {
    const verified = await supabase.auth.mfa.challengeAndVerify({ factorId: factor, code })
    setCode(''); setQr('')
    if (verified.error) throw verified.error
    const result = await supabase.schema('bitacora').rpc('recover_integration_owner', { p_request: id })
    if (result.error) throw new Error('No se pudo completar: se requiere MFA reciente, una sesión vigente y, para aprobar, otro administrador activo.')
    setMessage(id ? 'Recuperación completada y registrada en Trazabilidad. Iniciá una nueva conexión MCP.' : 'Solicitud registrada por 30 minutos. Otro administrador debe aprobarla con su propio MFA.')
    setPending([])
  }
  async function loadPending() {
    const result = await supabase.schema('bitacora').rpc('pending_owner_recoveries')
    if (result.error) throw new Error('Se requiere una cuenta administradora activa para revisar solicitudes.')
    setPending(result.data)
    if (!result.data.length) setMessage('No hay solicitudes pendientes.')
  }
  if (loading) return <p role="status">Verificando sesión…</p>
  if (!user) return <LoginPage />
  return <main className="glass rounded space-y-4" style={{ maxWidth: 640, margin: '6vh auto', padding: 24 }}>
    <h1 className="font-title text-xl">Recuperación del propietario</h1>
    <p>Sesión: {user.email}. Requiere verificación MFA del propietario y aprobación de otro administrador con su propia cuenta.</p>
    <p>La recuperación restaura el rol administrativo y la asignación Integral. No reactiva autorizaciones vencidas ni habilita escrituras globales.</p>
    <button className="btn-ghost" disabled={busy} onClick={() => run(() => prepare())}>Usar mi autenticador</button>
    <button className="btn-ghost" disabled={busy || Boolean(factor)} onClick={() => run(() => prepare(true))}>Activar autenticador</button>
    {qr && <div><p>Escaneá el QR con tu autenticador personal.</p><img alt="QR de activación del autenticador" src={qr.startsWith('data:') ? qr : `data:image/svg+xml;charset=utf-8,${encodeURIComponent(qr)}`} width="220" height="220" /></div>}
    {factor && <label className="block">Código del autenticador<input className="input-dark" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} /></label>}
    {user.id === ownerId ? <button className="btn-primary" disabled={busy || !factor || code.length !== 6} onClick={() => run(() => recover())}>Solicitar recuperación</button> : <>
      <button className="btn-ghost" disabled={busy} onClick={() => run(loadPending)}>Consultar solicitudes</button>
      {pending.map(ticket => <article key={ticket.id}><p>Solicitud del propietario · vence {new Date(ticket.expires_at).toLocaleString('es-AR')}</p><button className="btn-primary" disabled={busy || !factor || code.length !== 6} onClick={() => run(() => recover(ticket.id))}>Verificar MFA y aprobar recuperación</button></article>)}
    </>}
    {busy && <p role="status">Procesando…</p>}{message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}
    <a className="btn-ghost" href="/?view=integraciones">Volver a Integraciones</a>
  </main>
}

export default function OwnerRecovery() { return <AuthProvider><Recovery /></AuthProvider> }
