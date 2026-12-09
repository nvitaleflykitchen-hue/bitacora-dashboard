import React from 'react'
import {beforeEach,afterEach,it,expect,vi} from 'vitest'
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react'
import PlanesPrivados from './PlanesPrivados'
import * as api from '../lib/privatePlans'
const auth=vi.hoisted(()=>({user:{id:'member'}}))
vi.mock('../lib/auth',()=>({useAuth:()=>auth}))
vi.mock('../lib/privatePlans',async importOriginal=>({...await importOriginal(),listPrivatePlans:vi.fn(),getPrivatePlan:vi.fn(),readPrivateDocument:vi.fn(),addPrivateProgress:vi.fn(),listPlanTrainings:vi.fn(),uploadPrivateEvidenceFile:vi.fn(),listPrivateDailyReports:vi.fn(),addPrivateDailyReport:vi.fn()}))
const plan={id:'plan',titulo:'Plan de prueba',objetivo:'Objetivo de prueba',fecha_inicio:'2026-12-07',duracion_dias:180,etapas:[{numero:1,titulo:'Diagnóstico',desde:1,hasta:30,formacion:'Inducción'}]}
const detail=()=>({member:{acceso:'participante'},items:[{id:'item',etapa:1,titulo:'Mapa de procesos',dia_limite:30}],updates:[],documents:[{id:'personal',titulo:'Plan personal',audiencia:'todos'}]})
beforeEach(()=>{
 vi.resetAllMocks();auth.user={id:'member'}
 api.listPrivatePlans.mockResolvedValue([plan]);api.getPrivatePlan.mockResolvedValue(detail())
 api.readPrivateDocument.mockResolvedValue({id:'personal',titulo:'Plan personal',contenido:'Texto privado de prueba'})
 api.addPrivateProgress.mockResolvedValue({id:'new'})
 api.listPlanTrainings.mockResolvedValue([])
 api.uploadPrivateEvidenceFile.mockResolvedValue({name:'foto.jpg',url:'https://example.invalid/foto.jpg',isImage:true})
 api.listPrivateDailyReports.mockResolvedValue([])
 api.addPrivateDailyReport.mockResolvedValue({id:'rep-1'})
})
afterEach(cleanup)
it('ofrece sólo documentos autorizados y el participante no puede validar',async()=>{
 render(<PlanesPrivados/>);await screen.findByText('Mapa de procesos')
 expect(screen.queryByText('Interno')).toBeNull()
 fireEvent.click(screen.getByRole('button',{name:'Plan personal'}))
 await screen.findByText('Texto privado de prueba')
 fireEvent.click(screen.getByRole('button',{name:/Mapa de procesos/}))
 expect(screen.queryByRole('option',{name:'Validado'})).toBeNull()
 expect(api.readPrivateDocument).toHaveBeenCalledWith('personal','plan')
})
it('conserva el borrador ante fallo de registro y envía avance sin suplantar autor',async()=>{
 api.addPrivateProgress.mockRejectedValueOnce(new Error('falló'))
 render(<PlanesPrivados/>);fireEvent.click(await screen.findByRole('button',{name:/Mapa de procesos/}))
 fireEvent.change(screen.getByLabelText('Avance, bloqueo o devolución'),{target:{value:'Relevamiento en curso'}})
 fireEvent.click(screen.getByRole('button',{name:'Registrar avance'}))
 await screen.findByRole('alert')
 expect(screen.getByLabelText('Avance, bloqueo o devolución').value).toBe('Relevamiento en curso')
 fireEvent.click(screen.getByRole('button',{name:'Registrar avance'}))
 await waitFor(()=>expect(api.addPrivateProgress).toHaveBeenCalledTimes(2))
 expect(api.addPrivateProgress).toHaveBeenLastCalledWith('plan','item',expect.objectContaining({detalle:'Relevamiento en curso'}))
})
it('borra contenido visible al perder el acceso, incluidos documentos abiertos',async()=>{
 render(<PlanesPrivados/>);fireEvent.click(await screen.findByRole('button',{name:'Plan personal'}))
 await screen.findByText('Texto privado de prueba')
 api.listPrivatePlans.mockResolvedValue([])
 fireEvent.click(screen.getByRole('button',{name:'Actualizar'}))
 await screen.findByText('No tenés planes privados asignados.')
 expect(screen.queryByText('Texto privado de prueba')).toBeNull()
 expect(screen.queryByText('Plan de prueba')).toBeNull()
})
it('el supervisor puede revisar el interno y seleccionar validación',async()=>{
 api.getPrivatePlan.mockResolvedValue({...detail(),member:{acceso:'supervisor'},documents:[...detail().documents,{id:'internal',titulo:'Interno',audiencia:'supervisores'}]})
 render(<PlanesPrivados/>);fireEvent.click(await screen.findByRole('button',{name:/Mapa de procesos/}))
 expect(screen.getByRole('button',{name:'Interno · Supervisores'})).toBeTruthy()
 expect(screen.getByRole('option',{name:'Validado'})).toBeTruthy()
})
it('descarta el contenido del usuario anterior al cambiar de cuenta',async()=>{
 const view=render(<PlanesPrivados/>);await screen.findByText('Mapa de procesos')
 api.listPrivatePlans.mockResolvedValue([]);auth.user={id:'outsider'}
 view.rerender(<PlanesPrivados/>);await screen.findByText('No tenés planes privados asignados.')
 expect(screen.queryByText('Plan de prueba')).toBeNull()
})

it('muestra cuenta regresiva, tablero de avance y atajos rápidos de progreso',async()=>{
 render(<PlanesPrivados/>)
 await screen.findByText('CUENTA REGRESIVA')
 expect(screen.getByText('AVANCE GLOBAL')).toBeInTheDocument()
 fireEvent.click(screen.getByRole('button',{name:/Mapa de procesos/}))
 fireEvent.click(screen.getByRole('button',{name:'100% (Listo)'}))
 expect(screen.getByLabelText('Avance informado (%)')).toHaveValue(100)
 expect(screen.getByLabelText('Estado')).toHaveValue('presentado')
})

it('muestra píldora diaria de Misión Mendoza, vincula capacitaciones de T+D y adjunta fotos/documentos',async()=>{
 api.listPrivatePlans.mockResolvedValue([{...plan,titulo:'Misión Mendoza · Plan 180 días'}])
 api.getPrivatePlan.mockResolvedValue({
  ...detail(),
  items:[
   {id:'item',etapa:1,titulo:'Mapa de procesos',dia_limite:30},
   {id:'cap',etapa:1,titulo:'Capacitación mensual y evidencia de aplicación',dia_limite:30},
  ],
 })
 api.listPlanTrainings.mockResolvedValue([{id:'t1',titulo:'BPM Operativo MDZ',fecha:'2026-12-08',estado:'realizada',instructor_nombre:'Florencia',sedes:{nombre:'Aeropuerto Mendoza'}}])
 const { container } = render(<PlanesPrivados/>)
 await screen.findByText(/PÍLDORA DE CONDUCCIÓN · DÍA \d+/)
 fireEvent.click(screen.getByRole('button',{name:'Vincular al entregable de formación'}))
 await waitFor(()=>expect(screen.getByLabelText('Avance, bloqueo o devolución').value).toContain('BPM Operativo MDZ'))
 const fileInput=container.querySelector('input[type="file"]')
 fireEvent.change(fileInput,{target:{files:[new File(['img'],'foto.jpg',{type:'image/jpeg'})]}})
 await waitFor(()=>expect(screen.getByLabelText('Evidencia o referencia verificable').value).toContain('https://example.invalid/foto.jpg'))
})
it('permite cargar un reporte diario privado dentro del plan',async()=>{
 render(<PlanesPrivados/>)
 fireEvent.click(await screen.findByRole('button',{name:'+ Nuevo reporte'}))
 fireEvent.change(screen.getByLabelText('Novedades y resumen del día'),{target:{value:'Turno ordenado, stock cubierto.'}})
 fireEvent.click(screen.getByRole('button',{name:'Guardar reporte'}))
 await waitFor(()=>expect(api.addPrivateDailyReport).toHaveBeenCalledWith('plan',expect.objectContaining({estado_dia:'normal',resumen:'Turno ordenado, stock cubierto.'})))
})
