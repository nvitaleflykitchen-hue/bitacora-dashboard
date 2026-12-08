import {db} from './supabase'

const checked = result => { if(result.error) throw result.error; return result.data }
async function readProgress(planId) {
  const rows=[]
  for(let offset=0;;offset+=500) {
    const page=checked(await db().from('planes_privados_avances').select('*').eq('plan_id',planId).order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499))||[]
    rows.push(...page)
    if(page.length<500) return [...new Map(rows.map(row=>[row.id,row])).values()]
  }
}
export async function listPrivatePlans() {
  return checked(await db().from('planes_privados').select('id,titulo,objetivo,fecha_inicio,duracion_dias,etapas').order('created_at',{ascending:false})) || []
}
export async function getPrivatePlan(planId) {
  const [items,updates,membership,documents] = await Promise.all([
    db().from('planes_privados_entregables').select('*').eq('plan_id',planId).order('etapa').order('orden'),
    readProgress(planId),
    db().from('planes_privados_miembros').select('acceso,nombre_visible,perfil_id').eq('plan_id',planId).maybeSingle(),
    db().from('planes_privados_documentos').select('id,titulo,audiencia').eq('plan_id',planId).order('audiencia'),
  ])
  const member=checked(membership)
  if(!member) throw new Error('Ya no tenés acceso a este plan.')
  return {items:checked(items)||[],updates,member,documents:checked(documents)||[]}
}
export async function readPrivateDocument(id,planId) {
  return checked(await db().from('planes_privados_documentos').select('id,titulo,contenido,archivo_nombre,archivo_base64').eq('id',id).eq('plan_id',planId).single())
}
export async function addPrivateProgress(planId,itemId,input) {
  const {estado,progreso,detalle,evidencia}=input
  if(!detalle?.trim()) throw new Error('Describí el avance o la revisión.')
  return checked(await db().from('planes_privados_avances').insert({plan_id:planId,entregable_id:itemId,estado,progreso:Number(progreso),detalle:detalle.trim(),evidencia:evidencia?.trim()||''}).select().single())
}
export function privatePlanDate(start,day) {
  if(!start) return ''
  const date=new Date(`${start}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate()+Number(day)-1)
  return date.toLocaleDateString('es-AR',{timeZone:'UTC'})
}
export function latestProgress(items,updates) {
  return items.map(item=>({...item,latest:updates.find(update=>update.entregable_id===item.id)||null}))
}
export function privatePlanDayStatus(start, durationDays, now = new Date()) {
  const total = Math.max(1, Number(durationDays) || 180)
  if (!start) return { currentDay: 1, totalDays: total, remainingDays: total - 1, daysTo90: 89, elapsedPct: 0 }
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(now)
  const startMs = Date.parse(`${start}T00:00:00Z`)
  const todayMs = Date.parse(`${todayStr}T00:00:00Z`)
  const diffDays = Math.floor((todayMs - startMs) / 86400000) + 1
  const currentDay = Math.min(total, Math.max(1, diffDays))
  const remainingDays = Math.max(0, total - Math.max(0, diffDays))
  const daysTo90 = Math.max(0, 90 - Math.max(0, diffDays))
  const elapsedPct = Math.min(100, Math.max(0, Math.round((Math.max(0, diffDays) / total) * 100)))
  return { currentDay, totalDays: total, remainingDays, daysTo90, elapsedPct }
}
export function summarizePrivatePlan(items, stages = []) {
  const total = items.length || 1
  const declaredSum = items.reduce((acc, item) => acc + (Number(item.latest?.progreso) || 0), 0)
  const declaredPct = items.length ? Math.round(declaredSum / total) : 0
  const validatedCount = items.filter(item => item.latest?.estado === 'validado').length
  const validatedPct = items.length ? Math.round((validatedCount / total) * 100) : 0
  const counts = { pendiente: 0, en_curso: 0, bloqueado: 0, presentado: 0, validado: 0 }
  items.forEach(item => {
    const st = item.latest?.estado || 'pendiente'
    counts[st] = (counts[st] || 0) + 1
  })
  const byStage = stages.map(stage => {
    const stageItems = items.filter(item => item.etapa === stage.numero)
    const stTotal = stageItems.length
    const stDeclared = stTotal ? Math.round(stageItems.reduce((a, i) => a + (Number(i.latest?.progreso) || 0), 0) / stTotal) : 0
    const stValidated = stageItems.filter(i => i.latest?.estado === 'validado').length
    const hasTrainingDone = stageItems.some(i =>
      /capacitaci[oó]n|formaci[oó]n/i.test(i.titulo || '') && ['presentado', 'validado', 'en_curso'].includes(i.latest?.estado) && (Number(i.latest?.progreso) || 0) >= 50
    )
    return { numero: stage.numero, total: stTotal, declaredPct: stDeclared, validated: stValidated, hasTrainingDone }
  })
  return { declaredPct, validatedCount, validatedPct, total: items.length, counts, byStage }
}
