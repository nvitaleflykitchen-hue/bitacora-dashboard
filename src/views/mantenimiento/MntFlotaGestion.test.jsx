import React from 'react'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import MntFlotaGestion, { VehiculoModal } from './MntFlotaGestion'
import { getActivos, getSedes } from '../../lib/queries'
import { loadVehicleReport } from '../../lib/flotaReportData'
import { saveFleetVehicle } from '../../lib/flotaVehicleSave'
vi.mock('../../lib/auth',()=>({useAuth:()=>({rol:'admin',perfil:{rol:'admin'},mantenimientoSedeIds:null})}))
vi.mock('../../lib/queries',()=>({getActivos:vi.fn(),getSedes:vi.fn(),getProveedores:async()=>[]}))
vi.mock('../../lib/supabase',()=>({supabase:{},db:()=>({})}))
vi.mock('../../lib/flotaReportData',()=>({loadVehicleReport:vi.fn()}))
vi.mock('../../lib/flotaVehicleSave',()=>({saveFleetVehicle:vi.fn()}))
vi.mock('../../components/DocumentacionChecklist',()=>({default:()=>null}))
beforeEach(()=>{localStorage.clear();vi.stubGlobal('React',React)})
afterEach(()=>{cleanup();vi.clearAllMocks()})

it('recarga la ficha y guarda sólo la edición, conservando notas y serie',async()=>{
  const vehicle={id:'v',nombre:'DOBLO - AC065RF',marca:'Fiat',modelo:'Doblò',numero_serie:'2-307082',notas:'Conservar',updated_at:'2026-10-28'}
  loadVehicleReport.mockResolvedValue([{vehicle,plans:[],warnings:[],tickets:[],reading:{km:77000,fecha:'2026-08-20',fuente:'Ticket 893'}}])
  const saved=vi.fn()
  render(<VehiculoModal vehiculo={{...vehicle,marca:'Vieja'}} sedes={[]} onSaved={saved} onClose={()=>{}}/>)
  await screen.findByText('Fiat Doblò')
  fireEvent.click(screen.getByText('Editar datos'))
  fireEvent.change(screen.getByDisplayValue('Fiat'),{target:{value:'Marca revisada'}})
  fireEvent.click(screen.getByText('Guardar'))
  await waitFor(()=>expect(saved).toHaveBeenCalled())
  expect(saveFleetVehicle).toHaveBeenCalledWith(expect.objectContaining({marca:'Marca revisada',notas:'Conservar',numero_serie:'2-307082'}),vehicle,['marca'],[])
})

it('filtra por sede (incluida sin sede), estado, documentación, búsqueda sin tildes y limpia filtros',async()=>{
  getSedes.mockResolvedValue([{id:21,nombre:'Aeropuerto Córdoba'},{id:24,nombre:'Planta de Producción Córdoba'}])
  getActivos.mockResolvedValue([
    {id:'1',tipo:'VEHICULO',nombre:'Berlingo - AA341AD',dominio:'AA341AD',sede_id:null,responsable:'ESVER SRL',estado:'operativo',vencimiento_vtv:'2099-01-01'},
    {id:'2',tipo:'VEHICULO',nombre:'DOBLO - AC065RF',dominio:'AC065RF',marca:'Fiat',modelo:'Doblò',sede_id:21,sede_nombre:'Aeropuerto Córdoba',responsable:'FLYKITCHEN',estado:'operativo_condicionado',vencimiento_senasa:'2020-01-01'},
    {id:'3',tipo:'VEHICULO',nombre:'FIAT FIORINO - AA239RK (BAJA)',dominio:'AA239RK',sede_id:24,sede_nombre:'Planta de Producción Córdoba',responsable:'FLYKITCHEN',estado:'baja'},
  ])

  render(<MntFlotaGestion />)
  await screen.findByText('Berlingo - AA341AD')
  const table = screen.getByRole('table')
  expect(within(table).getAllByRole('row')).toHaveLength(4)

  // Filtrar mediante tarjeta KPI clicable "Condicionados"
  fireEvent.click(screen.getByRole('button', { name: /Condicionados/i }))
  expect(within(table).getByText('DOBLO - AC065RF')).toBeInTheDocument()
  expect(within(table).queryByText('Berlingo - AA341AD')).not.toBeInTheDocument()

  // Limpiar filtros restaura el listado completo
  fireEvent.click(screen.getByRole('button', { name: /Limpiar filtros/i }))
  expect(within(table).getAllByRole('row')).toHaveLength(4)

  // Filtrar unidades sin sede asignada
  fireEvent.change(screen.getByLabelText('Sede de flota'), { target: { value: 'none' } })
  expect(within(table).getByText('Berlingo - AA341AD')).toBeInTheDocument()
  expect(within(table).queryByText('DOBLO - AC065RF')).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Sede de flota'), { target: { value: '' } })

  // Búsqueda sin tildes ("doblo") y filtro de documentación vencida
  fireEvent.change(screen.getByLabelText('Buscar vehículo'), { target: { value: 'doblo' } })
  expect(within(table).getByText('DOBLO - AC065RF')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Buscar vehículo'), { target: { value: '' } })

  fireEvent.change(screen.getByLabelText('Documentación y vencimientos'), { target: { value: 'vencida' } })
  expect(within(table).getByText('DOBLO - AC065RF')).toBeInTheDocument()
  expect(within(table).queryByText('Berlingo - AA341AD')).not.toBeInTheDocument()

  // Replegar todo colapsa encabezado y KPIs en una sola barra compacta conservando todos los filtros y el listado
  expect(screen.getByRole('region', { name: 'Dashboard de flota' })).toBeInTheDocument()
  fireEvent.click(screen.getAllByRole('button', { name: /Replegar todo/i })[0])
  expect(screen.queryByRole('region', { name: 'Dashboard de flota' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Gestión Flota' })).not.toBeInTheDocument()
  expect(screen.getByLabelText('Sede de flota')).toBeInTheDocument()
  expect(screen.getByLabelText('Vehículo de flota')).toBeInTheDocument()
  expect(screen.getByLabelText('Buscar vehículo')).toBeInTheDocument()
  expect(screen.getByLabelText('Estado operativo de flota')).toBeInTheDocument()
  expect(screen.getByLabelText('Documentación y vencimientos')).toBeInTheDocument()
  expect(within(screen.getByRole('table')).getByText('DOBLO - AC065RF')).toBeInTheDocument()

  // Desplegar todo restaura encabezado y tarjetas KPI
  fireEvent.click(screen.getByRole('button', { name: /Desplegar todo/i }))
  expect(screen.getByRole('region', { name: 'Dashboard de flota' })).toBeInTheDocument()

  // Modo Pantalla completa para comparar vehículos a pantalla entera y salir con Escape
  fireEvent.click(screen.getAllByRole('button', { name: /^Pantalla completa$/i })[0])
  expect(screen.getByText('Comparativa · Gestión Flota')).toBeInTheDocument()
  expect(screen.getByLabelText('Sede de flota')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Salir de pantalla completa/i })).toBeInTheDocument()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.queryByText('Comparativa · Gestión Flota')).not.toBeInTheDocument()
})
