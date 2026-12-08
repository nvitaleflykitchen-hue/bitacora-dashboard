import React,{useCallback,useEffect,useRef,useState} from 'react'
import {useAuth} from '../lib/auth'
import {listPrivatePlans,getPrivatePlan,readPrivateDocument,addPrivateProgress,privatePlanDate,latestProgress} from '../lib/privatePlans'
import './PlanesPrivados.css'

const STATES={pendiente:'Pendiente',en_curso:'En curso',bloqueado:'Bloqueado',presentado:'Presentado',validado:'Validado'}

function ProgressForm({item,planId,supervisor,onSaved}) {
  const [form,setForm]=useState({estado:'en_curso',progreso:item.latest?.progreso||0,detalle:'',evidencia:''})
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const set=(key,value)=>setForm(previous=>({...previous,[key]:value}))
  const submit=async event=>{
    event.preventDefault();setBusy(true);setError('')
    try {
      await addPrivateProgress(planId,item.id,form)
      setForm(previous=>({...previous,detalle:'',evidencia:''}))
      await onSaved()
    } catch {setError('No se pudo registrar. Verificá tu acceso y los datos e intentá nuevamente.')}
    finally {setBusy(false)}
  }
  return <form onSubmit={submit} className="private-plan-form">
    <div className="private-plan-fields">
      <label>Estado<select value={form.estado} disabled={busy} onChange={e=>set('estado',e.target.value)}>{Object.entries(STATES).filter(([key])=>supervisor||key!=='validado').map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label>Avance informado (%)<input type="number" min="0" max="100" step="1" required value={form.progreso} disabled={busy} onChange={e=>set('progreso',e.target.value)}/></label>
    </div>
    <label>Avance, bloqueo o devolución<textarea required maxLength={5000} rows={3} value={form.detalle} disabled={busy} onChange={e=>set('detalle',e.target.value)}/></label>
    <label>Evidencia o referencia verificable<textarea maxLength={5000} rows={2} required={form.estado==='validado'} value={form.evidencia} disabled={busy} onChange={e=>set('evidencia',e.target.value)}/></label>
    {form.estado==='validado' && <p>Para validar, indicá 100 % de avance y la evidencia revisada.</p>}
    {error && <p role="alert">{error}</p>}
    <button className="btn-primary" disabled={busy}>{busy?'Guardando…':'Registrar avance'}</button>
  </form>
}

function Item({item,plan,updates,supervisor,onSaved}) {
  const [open,setOpen]=useState(false)
  const history=updates.filter(row=>row.entregable_id===item.id)
  return <article className="private-plan-item">
    <button type="button" className="private-plan-item-heading" aria-expanded={open} onClick={()=>setOpen(value=>!value)}>
      <span><strong>{item.titulo}</strong><small>Objetivo: {privatePlanDate(plan.fecha_inicio,item.dia_limite)} · Día {item.dia_limite}</small></span>
      <span>{STATES[item.latest?.estado]||'Pendiente'} · {item.latest?.progreso||0} %</span>
    </button>
    {open && <div className="private-plan-item-body">
      <ProgressForm item={item} planId={plan.id} supervisor={supervisor} onSaved={onSaved}/>
      <h4>Historial de avances y devoluciones</h4>
      {!history.length && <p>Todavía no hay avances registrados.</p>}
      {history.map(update=><div key={update.id} className="private-plan-update">
        <strong>{update.autor_nombre} · {STATES[update.estado]} · {update.progreso} %</strong>
        <small>{new Date(update.created_at).toLocaleString('es-AR')}</small>
        <p>{update.detalle}</p>{update.evidencia && <p><strong>Evidencia: </strong>{update.evidencia}</p>}
      </div>)}
    </div>}
  </article>
}

function downloadDocument(document) {
  const bytes=Uint8Array.from(atob(document.archivo_base64),c=>c.charCodeAt(0))
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}))
  const link=window.document.createElement('a');link.href=url;link.download=document.archivo_nombre||'Plan.docx';link.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export default function PlanesPrivados() {
  const {user}=useAuth()
  return user?<PrivatePlansContent key={user.id}/>:null
}

function PrivatePlansContent() {
  const [plans,setPlans]=useState([])
  const [selected,setSelected]=useState(null)
  const selection=useRef(null)
  const [detail,setDetail]=useState(null)
  const [document,setDocument]=useState(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const request=useRef(0)
  const docRequest=useRef(0)
  const invalidateRequests=useCallback(()=>{++request.current;++docRequest.current},[])
  const refresh=useCallback(async()=>{
    const current=++request.current
    ++docRequest.current;setError('');setBusy(true)
    try {
      const rows=await listPrivatePlans()
      if(current!==request.current)return
      setPlans(rows)
      const target=rows.find(row=>row.id===selection.current)||rows[0]
      if(!target){setSelected(null);setDetail(null);setDocument(null);return}
      const data=await getPrivatePlan(target.id)
      if(current!==request.current)return
      selection.current=target.id;setSelected(target.id);setDetail(data)
      setDocument(previous=>data.documents.some(row=>row.id===previous?.id)?previous:null)
    } catch {
      if(current===request.current){setPlans([]);setDetail(null);setDocument(null);setError('No se pudo consultar el plan privado. Verificá tu conexión o acceso.')}
    } finally {if(current===request.current)setBusy(false)}
  },[])
  useEffect(()=>{
    setDetail(null);setDocument(null);setPlans([])
    refresh()
    return invalidateRequests
  },[refresh,invalidateRequests])
  useEffect(()=>{
    const timer=setInterval(refresh,60000)
    return ()=>clearInterval(timer)
  },[refresh])
  const openDocument=async id=>{
    const current=++docRequest.current;setDocument(null)
    try {const row=await readPrivateDocument(id,selected);if(current===docRequest.current)setDocument(row)}
    catch {if(current===docRequest.current)setError('No se pudo abrir el documento o ya no tenés acceso.')}
  }
  const plan=plans.find(row=>row.id===selected)
  const items=detail?latestProgress(detail.items,detail.updates):[]
  const validated=items.filter(item=>item.latest?.estado==='validado').length
  return <section className="private-plans">
    <header className="private-plan-header"><div><h1>Planes privados</h1><p>Seguimiento compartido únicamente con las cuentas autorizadas.</p></div><button type="button" className="btn-ghost" onClick={refresh} disabled={busy}>Actualizar</button></header>
    {error && <p role="alert">{error}</p>}
    {busy && !detail && <p role="status">Cargando planes…</p>}
    {!busy&&!error&&!plans.length&&<p>No tenés planes privados asignados.</p>}
    {plans.length>1&&<label>Plan<select value={selected||''} onChange={e=>{setDetail(null);setDocument(null);selection.current=e.target.value;setSelected(e.target.value);refresh()}}>{plans.map(row=><option key={row.id} value={row.id}>{row.titulo}</option>)}</select></label>}
    {plan&&detail&&<>
      <div className="private-plan-intro"><h2>{plan.titulo}</h2><p>{plan.objetivo}</p>
        <p>Inicio: {privatePlanDate(plan.fecha_inicio,1)} · Horizonte: {plan.duracion_dias} días · Cierre previsto: {privatePlanDate(plan.fecha_inicio,plan.duracion_dias)}</p>
        <strong>{validated} de {items.length} entregables validados</strong><p>El porcentaje informado muestra el avance declarado; la validación corresponde a los supervisores.</p>
        <p>Revisión semanal de avances y bloqueos. Devolución mensual y al menos una formación por mes.</p>
      </div>
      <div className="private-plan-documents">{detail.documents.map(row=><button type="button" className="btn-ghost" key={row.id} onClick={()=>openDocument(row.id)}>{row.titulo}{row.audiencia==='supervisores'?' · Supervisores':''}</button>)}</div>
      {document&&<article className="private-plan-document"><header><h3>{document.titulo}</h3><button type="button" className="btn-ghost" onClick={()=>setDocument(null)}>Cerrar documento</button>{document.archivo_base64&&<button type="button" className="btn-ghost" onClick={()=>downloadDocument(document)}>Descargar original</button>}</header><div>{document.contenido}</div></article>}
      {plan.etapas.map(stage=><section className="private-plan-stage" key={stage.numero}>
        <h3>Etapa {stage.numero}: {stage.titulo}</h3><p>Días {stage.desde}–{stage.hasta} · {privatePlanDate(plan.fecha_inicio,stage.desde)} al {privatePlanDate(plan.fecha_inicio,stage.hasta)}</p>
        <p>{stage.objetivo}</p><p><strong>Formación: </strong>{stage.formacion}</p>
        {items.filter(item=>item.etapa===stage.numero).map(item=><Item key={item.id} item={item} plan={plan} updates={detail.updates} supervisor={detail.member.acceso==='supervisor'} onSaved={refresh}/>)}
      </section>)}
    </>}
  </section>
}
