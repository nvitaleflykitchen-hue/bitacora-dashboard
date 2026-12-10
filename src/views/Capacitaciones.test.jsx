import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  trainings: [
    {
      id: 'c-1',
      titulo: '02 · Seguridad en Plataforma / Rampa (Airside)',
      curso_codigo: '02',
      vigencia_meses: 12,
      sede_id: 19,
      sedes: { nombre: 'Aeropuerto Mendoza' },
      fecha: '2026-10-01',
      instructor_nombre: 'Focal COR',
      estado: 'realizada',
      capacitacion_asistentes: [{ id: 'a-1', persona_id: 'p-1', estado: 'presente' }],
    },
  ],
  people: [
    { id: 'p-1', nombre: 'Oscar', apellido: 'Alegre', puesto: 'Encargado', sede_ids: [19] },
  ],
  sedes: [{ id: 19, nombre: 'Aeropuerto Mendoza' }],
}))

vi.mock('../lib/auth', () => ({
  useAuth: () => ({
    user: { id: 'u-1' },
    perfil: { id: 'u-1', rol: 'admin' },
    allowedSedeIds: null,
    can: () => true,
  }),
}))

vi.mock('../lib/queries', () => ({
  getPersonasActivasParaCapacitacion: vi.fn(async () => mockState.people),
  getSedes: vi.fn(async () => mockState.sedes),
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    schema: () => ({
      from: () => ({
        select: () => ({
          order: () => ({
            order: async () => ({ data: mockState.trainings, error: null }),
          }),
        }),
      }),
    }),
  },
}))

import Capacitaciones from './Capacitaciones'

afterEach(cleanup)
beforeEach(() => { vi.clearAllMocks() })

describe('Capacitaciones · Plan Escalas Copa/IOSA', () => {
  it('muestra sesiones, matriz por escala con semáforo y cronograma anual', async () => {
    render(<Capacitaciones />)
    await screen.findByText(/Seguridad en Plataforma/)

    fireEvent.click(screen.getByRole('button', { name: 'Matriz por Escala (Copa/IOSA)' }))
    await waitFor(() => {
      expect(screen.getByText(/Alegre, Oscar/)).toBeTruthy()
    })
    expect(screen.getByText('Cumplimiento Global')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Exportar Legajo Pre-IOSA/ })).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Buscar persona o puesto en matriz'), { target: { value: 'inexistente' } })
    expect(screen.getByText(/No hay personal que coincida/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Buscar persona o puesto en matriz'), { target: { value: 'oscar' } })
    expect(screen.getByText(/Alegre, Oscar/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Multi-Aerolínea (Copa · W2F · Arajet)' }))
    expect(screen.getByText(/World2Fly \(W2F\)/)).toBeTruthy()
    expect(screen.getByText('Arajet')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Cronograma Anual' }))
    expect(screen.getByText(/1ª Auditoría Interna Pre-IOSA/)).toBeTruthy()
  })
})
