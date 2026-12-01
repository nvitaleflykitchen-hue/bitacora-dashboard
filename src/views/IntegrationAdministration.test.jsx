import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import IntegrationAdministration from './IntegrationAdministration'

afterEach(cleanup)
const config={id:'integral',name:'Acceso Integral Multisede',department:'Dirección',enabled:true,writes_enabled:false,operations:['get_checklists'],fields:{},task_categories:null}
const base={actor_id:'self',is_admin:true,settings:{enabled:true,writes_enabled:false},configurations:[config],profiles:[{id:'self',nombre:'Admin',activo:true},{id:'other',nombre:'Coordinador',activo:true}],assignments:[{perfil_id:'self',accion:'integral',activo:true,detalle:{functional_profile:'gerencia'}}],functional_profiles:[{id:'gerencia',label:'Gerencia',configuration:'integral'},{id:'coordinacion',label:'Coordinación',configuration:'integral'},{id:'comedores',label:'Comedores',configuration:'integral'}],catalog:[{name:'get_checklists',description:'Checklists',operation:'read',columns:['id']}],api_keys:[],activity:[]}

describe('Administración de integraciones',()=>{
  it('disables own assignment and keeps integral configuration shared for coordination',()=>{
    render(<IntegrationAdministration data={base} request={vi.fn()} reload={vi.fn()} />)
    const self=screen.getByText('Admin · Asignado').closest('details')
    expect(within(self).getByRole('button',{name:'Guardar asignación',hidden:true})).toBeDisabled()
    const other=screen.getByText('Coordinador · Sin acceso').closest('details')
    fireEvent.click(within(other).getByText('Coordinador · Sin acceso'))
    fireEvent.change(within(other).getByLabelText('Perfil funcional'),{target:{value:'coordinacion'}})
    expect(within(other).getByLabelText('Configuración')).toBeDisabled()
    expect(within(other).getByLabelText('Configuración')).toHaveValue('integral')
  })
  it('nonadmins see their credential screen without administrative controls or fabricated activity',()=>{
    render(<IntegrationAdministration data={{...base,is_admin:false,profiles:[],configurations:[],assignments:[]}} request={vi.fn()} reload={vi.fn()} />)
    expect(screen.getByText('Emitir clave individual')).toBeInTheDocument()
    expect(screen.queryByRole('button',{name:'Configuraciones'})).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button',{name:'Actividad'}))
    expect(screen.getByText('No hay actividad registrada.')).toBeInTheDocument()
  })
})
