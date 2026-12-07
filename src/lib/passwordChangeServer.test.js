// @vitest-environment node
import {it,expect,vi} from 'vitest'
import {createPasswordChangeHandler} from '../../supabase/functions/cambiar-clave-obligatoria/handler.mjs'
function fixture({valid=true,active=true,authOk=true,complete=true,error=null,throws=false,updatedAt='2026-01-01',required=true}={}){
 const updates=[],filters=[],nullFilters=[],events=[]
 const logger={error:vi.fn(),warn:vi.fn()}
 const chain={select:()=>chain,eq:(...args)=>{filters.push(args);return chain},is:(...args)=>{nullFilters.push(args);return chain},single:async()=>({data:{id:'real-user',activo:active,must_change_password:required,updated_at:updatedAt}}),update:values=>{events.push('profile');updates.push(values);return chain},maybeSingle:async()=>{if(throws) throw new Error('private transport details');return {data:complete?{id:'real-user'}:null,error}}}
 const admin={auth:{getUser:async()=>({data:{user:valid?{id:'real-user'}:null}})},schema:()=>({from:()=>chain})}
 const fetchImpl=vi.fn(async()=>{events.push('auth');return {ok:authOk}})
 const handler=createPasswordChangeHandler({admin,url:'https://example.invalid',anonKey:'public-test',fetchImpl,logger})
 const request=()=>handler(new Request('https://example.invalid',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({password:'Example-only-12345',user_id:'someone-else'})}))
 return {updates,filters,nullFilters,events,logger,fetchImpl,request}
}
it('usa la cuenta verificada, cambia Auth antes de quitar la obligación y compara versión',async()=>{
 const f=fixture();expect((await f.request()).status).toBe(200)
 expect(f.filters.filter(([k])=>k==='id').every(([,v])=>v==='real-user')).toBe(true)
 expect(f.filters).toContainEqual(['updated_at','2026-01-01'])
 expect(f.updates[0].must_change_password).toBe(false)
 expect(f.fetchImpl.mock.calls[0][1].headers.Authorization).toBe('Bearer test')
 expect(f.events).toEqual(['auth','profile'])
 expect(f.filters).toContainEqual(['activo',true])
 expect(f.filters).toContainEqual(['must_change_password',true])
})
it.each([{valid:false,status:401},{active:false,status:403},{authOk:false,status:400}])('no habilita cuentas cuando falla la validación: %j',async options=>{
 const f=fixture(options);expect((await f.request()).status).toBe(options.status);expect(f.updates).toHaveLength(0)
})
it('no informa éxito si hubo un reset administrativo concurrente',async()=>{
 const f=fixture({complete:false});const response=await f.request()
 expect(response.status).toBe(409)
 expect((await response.json()).code).toBe('PROFILE_VERSION_CONFLICT')
 expect(f.updates).toHaveLength(1)
 expect(f.logger.warn).toHaveBeenCalledWith('password_change_completion_failed',{reason:'profile_version_conflict'})
})
it('distingue falta de permisos de conflicto y no expone detalles privados',async()=>{
 const f=fixture({error:{code:'42501',message:'private database details',details:'secret'}})
 const response=await f.request()
 expect(response.status).toBe(503)
 expect(await response.json()).toEqual({error:'La contraseña cambió, pero no se pudo habilitar la cuenta. Consultá a administración.',code:'PROFILE_UPDATE_FAILED'})
 expect(f.logger.error).toHaveBeenCalledExactlyOnceWith('password_change_completion_failed',{reason:'database_error',code:'42501'})
 expect(f.events).toEqual(['auth','profile'])
})
it('informa el éxito parcial de Auth si falla el transporte al completar',async()=>{
 const f=fixture({throws:true});const response=await f.request()
 expect(response.status).toBe(503)
 expect((await response.json()).code).toBe('PROFILE_UPDATE_FAILED')
 expect(f.logger.error).toHaveBeenCalledExactlyOnceWith('password_change_completion_failed',{reason:'transport_error'})
})
it('preserva microsegundos del timestamp sin convertirlos a Date',async()=>{
 const timestamp='2026-01-01T12:34:56.123456+00:00'
 const f=fixture({updatedAt:timestamp});await f.request()
 expect(f.filters).toContainEqual(['updated_at',timestamp])
})
it('compara updated_at NULL mediante IS NULL',async()=>{
 const f=fixture({updatedAt:null});await f.request()
 expect(f.nullFilters).toContainEqual(['updated_at',null])
 expect(f.filters.some(([key])=>key==='updated_at')).toBe(false)
})
it('una cuenta ya habilitada no vuelve a cambiar Auth',async()=>{
 const f=fixture({required:false});expect((await f.request()).status).toBe(200)
 expect(f.events).toEqual([])
})
