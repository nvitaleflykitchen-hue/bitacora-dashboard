import React from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { format } from 'date-fns'
import Calendario from './Calendario'
import { getCumplimientoCalendario, getEventosCalendario } from '../lib/queries'

vi.mock('../lib/queries', () => ({
  getCumplimientoCalendario: vi.fn(),
  getEventosCalendario: vi.fn(),
}))

vi.mock('../components/RegistroModal', () => ({
  default: () => null,
}))

beforeEach(() => {
  vi.stubGlobal('React', React)
  const hoy = new Date()
  const hoyStr = format(hoy, 'yyyy-MM-dd')
  getCumplimientoCalendario.mockResolvedValue([
    {
      dia: hoy,
      diaStr: hoyStr,
      estado: 'algunas',
      sedesQueReportaron: 5,
      totalSedes: 26,
      tieneEscalamiento: false,
      tieneTareaVencida: false,
      registros: [],
    },
  ])
  getEventosCalendario.mockResolvedValue({
    [hoyStr]: [
      { color: '#38bdf8', label: 'Ticket #10: Cámara fría', sub: 'Aeropuerto Mendoza', categoria: 'mantenimiento' },
      { color: '#ff2a2a', label: 'Vehículo DOBLO: SENASA vence', sub: 'Flota', categoria: 'vencimientos' },
    ],
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

it('muestra chips legibles en la grilla, filtra por categoría/búsqueda y cambia a Agenda', async () => {
  const onNavigate = vi.fn()
  render(<Calendario onNavigate={onNavigate} />)

  await screen.findAllByText('Ticket #10: Cámara fría')
  expect(screen.getAllByText('Vehículo DOBLO: SENASA vence').length).toBeGreaterThan(0)

  // Filtrar por Mantenimiento oculta Vencimientos
  fireEvent.click(screen.getByRole('button', { name: /Mantenimiento \(1\)/i }))
  expect(screen.getAllByText('Ticket #10: Cámara fría').length).toBeGreaterThan(0)
  expect(screen.queryByText('Vehículo DOBLO: SENASA vence')).not.toBeInTheDocument()

  // Quitar filtro y cambiar a vista Agenda
  fireEvent.click(screen.getByRole('button', { name: /Todos \(2\)/i }))
  fireEvent.click(screen.getByRole('button', { name: 'Agenda' }))
  expect(screen.getAllByText('Vehículo DOBLO: SENASA vence').length).toBeGreaterThan(0)

  // Ir al módulo desde el panel lateral
  fireEvent.click(screen.getByRole('button', { name: 'Ir a Mantenimiento' }))
  expect(onNavigate).toHaveBeenCalledWith('mantenimiento')
})
