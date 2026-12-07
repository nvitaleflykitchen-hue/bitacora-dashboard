import React from 'react'
import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import CambiarContrasena from './CambiarContrasena'

const invokeMock = vi.hoisted(() => vi.fn())

vi.mock('../lib/supabase', () => ({
  supabase: {
    functions: { invoke: invokeMock },
  },
}))

vi.mock('../lib/auth', () => ({
  useAuth: () => ({
    user: { email: 'alegre.oscar@yahoo.com.ar' },
    perfil: { nombre: 'Oscar Antonio Alegre' },
    signOut: vi.fn(),
  }),
}))

beforeEach(() => {
  vi.stubGlobal('React', React)
  invokeMock.mockReset()
})

afterEach(() => {
  cleanup()
})

it('muestra el mensaje real del servidor cuando la Edge Function devuelve error HTTP', async () => {
  invokeMock.mockResolvedValue({
    data: null,
    error: {
      context: new Response(
        JSON.stringify({ error: 'No se pudo cambiar la clave. Elegí una diferente y verificá los requisitos.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      ),
    },
  })

  render(<CambiarContrasena />)
  fireEvent.change(screen.getByPlaceholderText('Entre 12 y 128 caracteres'), {
    target: { value: 'NuevaClaveSegura123!' },
  })
  fireEvent.change(screen.getByPlaceholderText('Repetí la contraseña'), {
    target: { value: 'NuevaClaveSegura123!' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'GUARDAR CONTRASEÑA' }))

  await waitFor(() => {
    expect(screen.getByText('No se pudo cambiar la clave. Elegí una diferente y verificá los requisitos.')).toBeInTheDocument()
  })
})
