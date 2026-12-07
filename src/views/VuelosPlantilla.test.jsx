import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import VuelosPlantilla from './VuelosPlantilla'
import * as queries from '../lib/queries'
afterEach(cleanup)

vi.mock('../lib/queries', () => ({
  getSedes: vi.fn(), getVuelosPlantilla: vi.fn(), getVuelosCalendarioMes: vi.fn(),
  getUltimoMesVuelosCalendario: vi.fn(), crearVueloPlantilla: vi.fn(),
  actualizarVueloPlantilla: vi.fn(), eliminarVueloPlantilla: vi.fn(), actualizarVueloCalendario: vi.fn(),
}))
vi.mock('../components/PageHeader', () => ({
  default: ({ title, children }) => <header><h1>{title}</h1>{children}</header>,
}))

beforeEach(() => {
  vi.resetAllMocks()
  sessionStorage.clear()
  queries.getSedes.mockResolvedValue([{ id:10, nombre:'Aeropuerto Rosario', tipo:'Aeropuerto' }])
  queries.getVuelosPlantilla.mockResolvedValue([{ id:1, dia_semana:4, vuelo_codigo:'CM836', destino:'PTY', aerolinea:'Copa', orden:0 }])
  queries.getUltimoMesVuelosCalendario.mockResolvedValue(null)
  queries.getVuelosCalendarioMes.mockImplementation(async (_siteId, month) => month === '2026-10' ? [
    { id:100, fecha:'2026-10-01', vuelo_codigo:'CM836', destino:'PTY', aerolinea:'Copa', orden:0, hora_arribo:'08:10:00', hora_salida:'09:20:00', observaciones:'Servicio especial' },
    { id:101, fecha:'2026-10-06', vuelo_codigo:'WFL2076', destino:'MAD', aerolinea:'World2Fly', orden:0 },
  ] : [])
})

describe('Plantilla de Vuelos', () => {
  const openCalendar = async () => {
    render(<VuelosPlantilla />)
    await screen.findByRole('button',{name:'Aeropuerto Rosario'})
    fireEvent.change(screen.getByLabelText('Mes'),{target:{value:'2026-10'}})
    await screen.findByText('CM836')
  }
  it('muestra horarios, guarda sólo cambios y los conserva al cambiar de fecha',async()=>{
    await openCalendar()
    expect(screen.getByLabelText('Arribo CM836').value).toBe('08:10')
    expect(screen.getByLabelText('Salida CM836').value).toBe('09:20')
    fireEvent.change(screen.getByLabelText('Observaciones CM836'),{target:{value:'Sin gluten'}})
    fireEvent.click(screen.getByRole('button',{name:'Guardar CM836'}))
    await screen.findByText('Guardado')
    expect(queries.actualizarVueloCalendario).toHaveBeenCalledWith(100,10,{observaciones:'Sin gluten'})
    fireEvent.click(screen.getByRole('button',{name:/^6/}))
    fireEvent.click(screen.getByRole('button',{name:'1 1'}))
    expect(screen.getByLabelText('Observaciones CM836').value).toBe('Sin gluten')
  })
  it('conserva el borrador y permite reintentar si falla el guardado',async()=>{
    queries.actualizarVueloCalendario.mockRejectedValueOnce(new Error('Sin permiso'))
    await openCalendar()
    fireEvent.change(screen.getByLabelText('Arribo CM836'),{target:{value:''}})
    fireEvent.click(screen.getByRole('button',{name:'Guardar CM836'}))
    await screen.findByRole('alert')
    expect(screen.getByLabelText('Arribo CM836').value).toBe('')
    expect(screen.queryByText('Guardado')).toBeNull()
    fireEvent.click(screen.getByRole('button',{name:'Guardar CM836'}))
    await screen.findByText('Guardado')
    expect(queries.actualizarVueloCalendario).toHaveBeenLastCalledWith(100,10,{hora_arribo:null})
  })
  it('guarda horarios y observaciones semanales en la plantilla, no en el calendario',async()=>{
    await openCalendar()
    fireEvent.click(screen.getByRole('button',{name:'Plantilla semanal'}))
    fireEvent.click(screen.getByRole('button',{name:'Jueves (1)'}))
    fireEvent.change(screen.getByLabelText('Salida CM836'),{target:{value:'14:30'}})
    fireEvent.change(screen.getByLabelText('Observaciones CM836'),{target:{value:'Revisar catering'}})
    fireEvent.click(screen.getByRole('button',{name:'Guardar CM836'}))
    await screen.findByText('Guardado')
    expect(queries.actualizarVueloPlantilla).toHaveBeenCalledWith(1,{hora_salida:'14:30',observaciones:'Revisar catering'})
    expect(queries.actualizarVueloCalendario).not.toHaveBeenCalled()
  })
  it('muestra el calendario diario cargado y conserva la plantilla semanal aparte', async () => {
    render(<VuelosPlantilla />)
    await waitFor(() => expect(screen.getByRole('button', { name:'Aeropuerto Rosario' })).toBeTruthy())
    fireEvent.change(screen.getByLabelText('Mes'), { target:{ value:'2026-10' } })
    await waitFor(() => {
      expect(screen.getByText('CM836')).toBeTruthy()
      expect(screen.getByText('2 vuelos en 2 días')).toBeTruthy()
    }, { timeout: 10000 })
    fireEvent.click(screen.getByRole('button', { name:/^6/ }))
    expect(screen.getByText('WFL2076')).toBeTruthy()
    expect(screen.queryByText('CM836')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name:'Plantilla semanal' }))
    expect(screen.getByRole('button', { name:'Jueves (1)' })).toBeTruthy()
    expect(queries.getVuelosCalendarioMes).toHaveBeenCalledWith(10, '2026-10')
  })
})
