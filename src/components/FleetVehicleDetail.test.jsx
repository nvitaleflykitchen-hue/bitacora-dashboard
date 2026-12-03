import React from 'react'
import {afterEach,it,expect,vi} from 'vitest'
import {cleanup,render,screen,fireEvent,waitFor} from '@testing-library/react'
import FleetVehicleDetail from './FleetVehicleDetail'
const rpc=vi.hoisted(()=>vi.fn())
vi.mock('../lib/supabase',()=>({supabase:{rpc}}))
const report={vehicle:{id:'v',nombre:'Unidad',estado:'operativo'},tickets:[],checks:[],documentation:[],plans:[],reading:{},warnings:[]}
afterEach(()=>{cleanup();vi.clearAllMocks()})
it('la consulta no muestra acciones de gestión ni alta de novedades',()=>{
 render(<FleetVehicleDetail report={report} onCreateNovedad={()=>{}}/>)
 for(const label of ['Nuevo control','Generar ticket','Cambiar estado','Registrar novedad'])expect(screen.queryByRole('button',{name:label})).toBeNull()
 expect(screen.getByRole('button',{name:'Ver tickets'})).toBeTruthy()
})
it('el cambio de estado envía motivo al servidor y refresca sólo si se confirma',async()=>{
 const saved=vi.fn();rpc.mockResolvedValue({data:{}})
 render(<FleetVehicleDetail report={report} canEdit onRefresh={saved}/>)
 fireEvent.click(screen.getByRole('button',{name:'Cambiar estado'}))
 fireEvent.change(screen.getByLabelText('Nuevo estado'),{target:{value:'en_reparacion'}})
 fireEvent.change(screen.getByLabelText('Motivo'),{target:{value:'Revisión de frenos'}})
 fireEvent.click(screen.getByRole('button',{name:'Confirmar cambio'}))
 await waitFor(()=>expect(saved).toHaveBeenCalledTimes(1))
 expect(rpc).toHaveBeenCalledWith('flota_estado_cambiar',expect.objectContaining({p_activo:'v',p_estado:'en_reparacion',p_motivo:'Revisión de frenos'}))
})
