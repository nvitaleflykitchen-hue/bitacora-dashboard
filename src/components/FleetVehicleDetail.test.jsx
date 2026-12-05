import React from 'react'
import {afterEach,it,expect,vi} from 'vitest'
import {cleanup,render,screen,fireEvent,waitFor} from '@testing-library/react'
import FleetVehicleDetail from './FleetVehicleDetail'
const rpc=vi.hoisted(()=>vi.fn())
vi.mock('../lib/supabase',()=>({supabase:{rpc}}))
vi.mock('./TicketProveedor',()=>({default:({value,onChange})=><label>Proveedor / taller<select aria-label="Proveedor / taller" value={value||''} onChange={e=>onChange(e.target.value)}><option value="">Sin proveedor</option><option value="prov-1">Taller Oficial</option></select></label>}))
const report={vehicle:{id:'v',nombre:'Unidad',estado:'operativo'},tickets:[{id:'t-1',numero:42,descripcion:'Luces',estado:'abierto',prioridad:'alta'}],checks:[],documentation:[],plans:[],reading:{},warnings:[]}
afterEach(()=>{cleanup();vi.clearAllMocks()})
it('la consulta no muestra acciones de gestión ni alta de novedades',()=>{
 render(<FleetVehicleDetail report={report} onCreateNovedad={()=>{}}/>)
 for(const label of ['Nuevo control','Generar ticket','Registrar ingreso a proveedor','Cambiar estado','Registrar novedad'])expect(screen.queryByRole('button',{name:label})).toBeNull()
 expect(screen.getByText('Operativo condicionado')).toBeTruthy()
 expect(screen.getByRole('button',{name:'Ver tickets'})).toBeTruthy()
})
it('exige proveedor al pasar a En reparación y envía proveedor, fecha y ticket al servidor',async()=>{
 const saved=vi.fn();rpc.mockResolvedValue({data:{}})
 render(<FleetVehicleDetail report={report} canEdit onRefresh={saved}/>)
 fireEvent.click(screen.getByRole('button',{name:'Registrar ingreso a proveedor'}))
 fireEvent.change(screen.getByLabelText('Motivo'),{target:{value:'Ingreso por revisión eléctrica'}})
 fireEvent.click(screen.getByRole('button',{name:'Confirmar cambio'}))
 expect(await screen.findByRole('alert')).toHaveTextContent(/proveedor/i)
 expect(rpc).not.toHaveBeenCalled()
 fireEvent.change(screen.getByLabelText('Proveedor / taller'),{target:{value:'prov-1'}})
 fireEvent.click(screen.getByRole('button',{name:'Confirmar cambio'}))
 await waitFor(()=>expect(saved).toHaveBeenCalledTimes(1))
 expect(rpc).toHaveBeenCalledWith('flota_estado_cambiar',expect.objectContaining({p_activo:'v',p_estado:'en_reparacion',p_motivo:'Ingreso por revisión eléctrica',p_proveedor:'prov-1',p_ticket:'t-1'}))
})
