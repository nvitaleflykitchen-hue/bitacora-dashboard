import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  user: { id: 'u-1', email: 'nicolasvitale8@gmail.com' },
  perfil: { id: 'p-1', nombre: 'Nicolas', email: 'nicolasvitale8@gmail.com' },
  rol: 'admin',
  briefingRow: null,
}))

vi.mock('../lib/auth', () => ({
  useAuth: () => ({
    user: mockState.user,
    perfil: mockState.perfil,
    allowedSedeIds: null,
    rol: mockState.rol,
  }),
}))

vi.mock('../lib/executiveBriefingData', () => ({
  loadExecutiveBriefingData: vi.fn(async () => ({ tasks: [], capas: [] })),
}))

vi.mock('../lib/supabase', () => ({
  db: () => ({
    from: () => ({
      select: () => ({
        order: () => ({
          limit: () => ({
            maybeSingle: async () => ({ data: mockState.briefingRow, error: null }),
          }),
        }),
      }),
    }),
  }),
}))

import MiGestionPanel from './MiGestionPanel'

afterEach(() => {
  cleanup()
  mockState.user = { id: 'u-1', email: 'nicolasvitale8@gmail.com' }
  mockState.perfil = { id: 'p-1', nombre: 'Nicolas', email: 'nicolasvitale8@gmail.com' }
  mockState.rol = 'admin'
  mockState.briefingRow = null
})

describe('MiGestionPanel', () => {
  it('oculta Copiloto Fly para otros usuarios aunque tengan rol admin o editor', () => {
    mockState.user = { id: 'u-2', email: 'otro.admin@flykitchen.com.ar' }
    mockState.perfil = { id: 'p-2', nombre: 'Otro Admin', email: 'otro.admin@flykitchen.com.ar' }
    mockState.rol = 'admin'

    const { container } = render(<MiGestionPanel onNavigate={vi.fn()} />)
    expect(container.innerHTML).toBe('')
  })

  it('muestra Copiloto Fly a Nicolás y renderiza el corte de Fly-Ops', async () => {
    mockState.briefingRow = {
      id: 'b-1',
      titulo: 'Corte operativo lunes 07/12',
      agente: 'Fly-Ops',
      modelo: 'Nemotron 3 Ultra 550B',
      resumen: 'Resumen ejecutivo de prueba.',
      indicadores: [{ indicador: 'Sedes con escalamiento', anterior: '1', actual: '3', tendencia: 'Subió' }],
      prioridades: [{ titulo: 'Tareas #94 + #95', origen: 'Parte ejecutivo', responsable: 'Nicolás Vitale', plazo: 'Hoy' }],
      proximos_cortes: ['Miércoles 10/12 08:00 — Verificar uniformes'],
      contenido_md: '# RESUMEN DE REPORTES\\n\\n| Día | Total |\\n|---|---|\\n| **07/12** | 14 |',
      corte_at: '2026-12-08T11:30:00.000Z',
    }

    render(<MiGestionPanel onNavigate={vi.fn()} />)
    expect(screen.getByText('Sala de control de hoy')).toBeTruthy()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Informe Fly-Ops \(OpenCode\) · Activo/ })).toBeTruthy()
    })

    fireEvent.click(screen.getByRole('button', { name: /Informe Fly-Ops \(OpenCode\) · Activo/ }))
    expect(screen.getByText('Corte operativo lunes 07/12')).toBeTruthy()
    expect(screen.getByText('Sedes con escalamiento')).toBeTruthy()
    expect(screen.getByText('Tareas #94 + #95')).toBeTruthy()
    expect(screen.getByText('RESUMEN DE REPORTES')).toBeTruthy()
    expect(screen.getByText('07/12')).toBeTruthy()
  })
})
