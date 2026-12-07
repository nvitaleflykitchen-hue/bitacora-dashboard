import {beforeEach,expect,it,vi} from 'vitest'
vi.mock('./supabase',()=>({db:vi.fn(),supabase:{}}))
import {db} from './supabase'
import {actualizarVueloCalendario,getVuelosCalendarioMes} from './queries'
let chain
beforeEach(()=>{
 chain={from:vi.fn().mockReturnThis(),update:vi.fn().mockReturnThis(),select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),gte:vi.fn().mockReturnThis(),lt:vi.fn().mockReturnThis(),order:vi.fn().mockReturnThis(),single:vi.fn().mockResolvedValue({data:{id:1}}),then:resolve=>resolve({data:[]})}
 db.mockReturnValue(chain)
})
it('limita la edición mensual al vuelo y sede y sólo admite horarios y observaciones',async()=>{
 await actualizarVueloCalendario(1,10,{hora_salida:null,observaciones:'Nota',sede_id:99,fecha:'2030-01-01',activo:false})
 expect(chain.from).toHaveBeenCalledWith('vuelos_calendario')
 expect(chain.update).toHaveBeenCalledWith({hora_salida:null,observaciones:'Nota'})
 expect(chain.eq.mock.calls).toEqual([['id',1],['sede_id',10]])
})
it('propaga el error de guardado',async()=>{
 chain.single.mockResolvedValue({error:new Error('denegado')})
 await expect(actualizarVueloCalendario(1,10,{observaciones:'Nota'})).rejects.toThrow('denegado')
})
it('consulta los horarios existentes y observaciones para el mes y sede elegidos',async()=>{
 await getVuelosCalendarioMes(10,'2026-12')
 expect(chain.select).toHaveBeenCalledWith(expect.stringContaining('hora_arribo,hora_salida,observaciones'))
 expect(chain.eq).toHaveBeenCalledWith('sede_id',10)
 expect(chain.gte).toHaveBeenCalledWith('fecha','2026-12-01')
 expect(chain.lt).toHaveBeenCalledWith('fecha','2027-01-01')
})
