import React, { useState } from 'react'

const date = value => value ? new Date(value).toLocaleString('es-AR') : 'Sin uso registrado'

function Configuration({ initial, catalog, disabled, save }) {
  const [value, setValue] = useState(initial)
  const set = (key, next) => setValue(v => ({ ...v, [key]: next }))
  const toggle = name => set('operations', value.operations.includes(name) ? value.operations.filter(n => n !== name) : [...value.operations, name])
  return <details className="glass rounded p-4">
    <summary>{initial.name} · {initial.enabled ? 'Habilitada' : 'Deshabilitada'}</summary>
    <fieldset disabled={disabled} className="space-y-3 mt-3">
      <label>Nombre<input className="input-dark" value={value.name} onChange={e => set('name', e.target.value)} /></label>
      <label>Área<input className="input-dark" value={value.department} onChange={e => set('department', e.target.value)} /></label>
      <label className="block"><input type="checkbox" checked={value.enabled} onChange={e => set('enabled', e.target.checked)} /> Configuración habilitada</label>
      <label className="block"><input type="checkbox" checked={value.writes_enabled} onChange={e => set('writes_enabled', e.target.checked)} /> Permitir las escrituras seleccionadas cuando estén habilitadas globalmente</label>
      <p>Las operaciones también respetan el rol y las sedes de cada usuario.</p>
      {catalog.map(operation => <div key={operation.name}>
        <label><input type="checkbox" checked={value.operations.includes(operation.name)} onChange={() => toggle(operation.name)} /> {operation.description} ({operation.operation === 'read' ? 'consulta' : 'escritura'})</label>
        {value.operations.includes(operation.name) && (operation.columns || operation.input_fields) && <details className="ml-4"><summary>Campos permitidos</summary>
          {(operation.columns ?? operation.input_fields).map(field => <label key={field} className="inline-block mr-3"><input type="checkbox"
            checked={(value.fields[operation.name] ?? operation.columns ?? operation.input_fields).includes(field)}
            onChange={e => {
              const current = value.fields[operation.name] ?? operation.columns ?? operation.input_fields
              set('fields', { ...value.fields, [operation.name]: e.target.checked ? [...current, field] : current.filter(f => f !== field) })
            }} /> {field}</label>)}
        </details>}
      </div>)}
      <label className="block">Categorías de tareas (vacío: todas)<input className="input-dark" value={(value.task_categories ?? []).join(',')} onChange={e => set('task_categories', e.target.value.trim() ? e.target.value.toUpperCase().split(',').map(v => v.trim()) : null)} placeholder="F o E,G" /></label>
      <button className="btn-primary" onClick={() => save({ action: 'configure', id: value.id, name: value.name, department: value.department, enabled: value.enabled, writes_enabled: value.writes_enabled, operations: value.operations, fields: value.fields, task_categories: value.task_categories })}>Guardar configuración</button>
    </fieldset>
    {disabled && <p>Otro administrador debe modificar tu propia configuración.</p>}
  </details>
}

function Assignment({ profile, assignment, configurations, functionalProfiles, disabled, save }) {
  const [functional, setFunctional] = useState(assignment?.detalle?.functional_profile ?? 'comedores')
  const [configuration, setConfiguration] = useState(assignment?.accion ?? 'comedores')
  const [enabled, setEnabled] = useState(assignment?.activo ?? false)
  const [sites, setSites] = useState(assignment?.detalle?.sede_ids?.join(',') ?? '')
  return <details className="glass rounded p-3"><summary>{profile.nombre || profile.id} · {assignment?.activo ? 'Asignado' : 'Sin acceso'}</summary>
    <fieldset disabled={disabled} className="space-y-3 mt-3">
      <label>Perfil funcional<select className="input-dark" value={functionalProfiles.some(p => p.id === functional) ? functional : 'custom'} onChange={e => { setFunctional(e.target.value); setConfiguration(functionalProfiles.find(p => p.id === e.target.value)?.configuration ?? configurations[0]?.id ?? 'integral'); if (['gerencia', 'coordinacion'].includes(e.target.value)) setSites('') }}>
        {functionalProfiles.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}<option value="custom">Personalizado</option>
      </select></label>
      {!functionalProfiles.some(p => p.id === functional) && <label>Nombre del perfil personalizado<input className="input-dark" value={functional === 'custom' ? '' : functional} onChange={e => setFunctional(e.target.value)} /></label>}
      <label>Configuración<select className="input-dark" value={configuration} disabled={['gerencia', 'coordinacion'].includes(functional)} onChange={e => setConfiguration(e.target.value)}>
        {configurations.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select></label>
      <label className="block">Restringir a sedes (IDs separados por coma; vacío: sedes del perfil)<input className="input-dark" value={sites} disabled={['gerencia', 'coordinacion'].includes(functional)} onChange={e => setSites(e.target.value)} /></label>
      <label className="block"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> Acceso habilitado</label>
      <button className="btn-primary" onClick={() => save({ action: 'assign', perfil_id: profile.id, configuration, enabled, detail: { functional_profile: functional, ...(sites.trim() ? { sede_ids: sites.split(',').map(v => Number(v.trim())) } : {}) } })}>Guardar asignación</button>
    </fieldset>
    {disabled && <p>Tu asignación debe realizarla otro administrador.</p>}
  </details>
}

export default function IntegrationAdministration({ data, request, reload }) {
  const [tab, setTab] = useState(data.is_admin ? 'profiles' : 'keys'), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('')
  const [name, setName] = useState(''), [platform, setPlatform] = useState(''), [days, setDays] = useState(30)
  const [owner, setOwner] = useState(data.actor_id), [selected, setSelected] = useState([]), [secret, setSecret] = useState('')
  const [replaceId, setReplaceId] = useState(null), [newConfig, setNewConfig] = useState('')
  const ownConfiguration = data.assignments.find(a => a.perfil_id === data.actor_id && a.activo)?.accion
  async function save(body) {
    setBusy(true); setError(''); setNotice('')
    try { await request({ method: 'POST', body: JSON.stringify(body) }); setNotice('Cambios guardados'); await reload() }
    catch (cause) { setError(cause.message) }
    finally { setBusy(false) }
  }
  async function issue() {
    setBusy(true); setError(''); setSecret(''); setNotice('')
    try {
      // Private key lives only in this operation. No session or credential is
      // saved in localStorage, files, URL parameters or application logs.
      const pair = await crypto.subtle.generateKey({ name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['encrypt', 'decrypt'])
      const public_jwk = await crypto.subtle.exportKey('jwk', pair.publicKey)
      const result = await request({ method: 'POST', body: JSON.stringify({ action: 'issue_key', owner_id: owner, name, platform, operations: selected, expires_in_days: days, public_jwk, ...(replaceId ? { replace_id: replaceId } : {}) }) })
      const ciphertext = Uint8Array.from(atob(result.delivery.encrypted), ch => ch.charCodeAt(0))
      const plaintext = await crypto.subtle.decrypt({ name: 'RSA-OAEP' }, pair.privateKey, ciphertext)
      setSecret(new TextDecoder().decode(plaintext)); setReplaceId(null); await reload()
    } catch (cause) { setError(cause.message) }
    finally { setBusy(false) }
  }
  const tabs = [...(data.is_admin ? [['profiles', 'Perfiles'], ['configurations', 'Configuraciones']] : []), ['keys', 'Claves API'], ['activity', 'Actividad']]
  return <section className="space-y-4">
    <nav aria-label="Administración de integraciones" className="flex flex-wrap gap-2">{tabs.map(([id, label]) => <button className={tab === id ? 'btn-primary' : 'btn-ghost'} key={id} onClick={() => setTab(id)} aria-pressed={tab === id}>{label}</button>)}</nav>
    {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}{busy && <p role="status">Guardando…</p>}
    {tab === 'profiles' && data.is_admin && <div className="space-y-3"><p>Gerencia y Coordinación utilizan la misma configuración integral. Cada usuario conserva su identidad y su auditoría.</p>
      {data.profiles.map(profile => <Assignment key={`${profile.id}-${JSON.stringify(data.assignments.find(a => a.perfil_id === profile.id))}`} profile={profile} assignment={data.assignments.find(a => a.perfil_id === profile.id)} configurations={data.configurations} functionalProfiles={data.functional_profiles} disabled={busy || profile.id === data.actor_id} save={save} />)}
    </div>}
    {tab === 'configurations' && data.is_admin && <div className="space-y-3">
      <div className="glass rounded p-4"><h3>Estado global</h3><p>Integraciones: {data.settings.enabled ? 'habilitadas' : 'deshabilitadas'}. Escrituras: {data.settings.writes_enabled ? 'habilitadas según cada configuración' : 'bloqueadas'}.</p>
        <button disabled={busy} className="btn-ghost" onClick={() => save({ action: 'settings', ...data.settings, enabled: !data.settings.enabled })}>{data.settings.enabled ? 'Deshabilitar integraciones' : 'Habilitar integraciones'}</button>
        <button disabled={busy} className="btn-ghost" onClick={() => save({ action: 'settings', ...data.settings, writes_enabled: !data.settings.writes_enabled })}>{data.settings.writes_enabled ? 'Bloquear escrituras' : 'Habilitar escrituras configuradas'}</button>
      </div>
      {data.configurations.map(c => <Configuration key={`${c.id}-${c.updated_at}`} initial={c} catalog={data.catalog} disabled={busy || c.id === ownConfiguration} save={save} />)}
      <label>Nueva configuración: identificador<input className="input-dark" value={newConfig} onChange={e => setNewConfig(e.target.value)} placeholder="logistica" /></label>
      <button className="btn-ghost" disabled={busy || !/^[a-z][a-z0-9_]{1,63}$/.test(newConfig)} onClick={() => save({ action: 'configure', id: newConfig, name: newConfig, department: '', enabled: false, writes_enabled: false, operations: [], fields: {}, task_categories: null })}>Crear configuración sin accesos</button>
    </div>}
    {tab === 'keys' && <div className="space-y-3">
      <p>Las claves se entregan una sola vez y vencen en un máximo de 90 días. El servidor conserva únicamente su hash.</p>
      {secret && <div className="glass rounded p-4"><h3>Guardá la clave en tu gestor de secretos</h3><p>No podrás recuperarla después de cerrar este aviso.</p><input aria-label="Nueva clave API" className="input-dark w-full" readOnly value={secret} /><button className="btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(secret); setNotice('Clave copiada') } catch { setNotice('Seleccioná el campo y copiá la clave manualmente') } }}>Copiar clave</button><button className="btn-primary" onClick={() => setSecret('')}>Ya la guardé</button></div>}
      <fieldset disabled={busy || Boolean(secret)} className="glass rounded p-4 space-y-3">
        <h3>{replaceId ? 'Rotar clave (revoca la anterior al crear la nueva)' : 'Emitir clave individual'}</h3>
        {data.is_admin && <label>Usuario<select className="input-dark" value={owner} onChange={e => { setOwner(e.target.value); setSelected([]); setReplaceId(null) }}>{data.profiles.filter(p => p.activo).map(p => <option key={p.id} value={p.id}>{p.nombre || p.id}</option>)}</select></label>}
        <label>Nombre<input className="input-dark" value={name} onChange={e => setName(e.target.value)} /></label>
        <label>Plataforma<input className="input-dark" value={platform} onChange={e => setPlatform(e.target.value)} /></label>
        <label>Validez en días<input type="number" min="1" max="90" className="input-dark" value={days} onChange={e => setDays(Number(e.target.value))} /></label>
        <div>{data.catalog.map(op => <label className="block" key={op.name}><input type="checkbox" checked={selected.includes(op.name)} onChange={e => setSelected(e.target.checked ? [...selected, op.name] : selected.filter(n => n !== op.name))} /> {op.description}</label>)}</div>
        <button className="btn-primary" disabled={!name.trim() || !selected.length} onClick={issue}>Emitir y mostrar una vez</button>
      </fieldset>
      <p>Últimas 100 claves disponibles.</p>
      {data.api_keys.map(key => <article className="glass rounded p-3" key={key.id}><strong>{key.name}</strong> · {key.platform} · {key.revoked_at ? 'Revocada' : Date.parse(key.expires_at) <= Date.now() ? 'Vencida' : 'Vigente'}<p>Vence: {date(key.expires_at)}. Último uso: {date(key.last_used_at)}</p>
        {!key.revoked_at && <><button disabled={busy} className="btn-ghost" onClick={() => save({ action: 'revoke_key', id: key.id })}>Revocar clave</button><button disabled={busy} className="btn-ghost" onClick={() => { setReplaceId(key.id); setOwner(key.owner_id); setName(key.name); setPlatform(key.platform); setSelected(key.operations) }}>Preparar rotación</button></>}
      </article>)}
    </div>}
    {tab === 'activity' && <div className="glass rounded p-4"><h3>Últimos 100 eventos disponibles</h3>{!data.activity.length && <p>No hay actividad registrada.</p>}<ul>{data.activity.map(event => <li key={event.id} className="py-2">{date(event.created_at)} · {event.detalle.operacion} · {event.detalle.resultado} · {data.profiles.find(p => p.id === event.usuario_id)?.nombre || event.usuario_id}</li>)}</ul></div>}
  </section>
}
