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
