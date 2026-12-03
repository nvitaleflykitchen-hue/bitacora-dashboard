import React from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import OwnerRecovery from './OwnerRecovery'

const mocks = vi.hoisted(() => ({ verify: vi.fn(), rpc: vi.fn() }))
vi.mock('../lib/auth', () => ({ AuthProvider: ({ children }) => children, useAuth: () => ({ user: { id: '626b2a44-be84-4b3e-a03f-505eaf9d195e', email: 'owner@example.test' }, loading: false }) }))
vi.mock('../lib/supabase', () => ({ supabase: { auth: { mfa: { listFactors: async () => ({ data: { totp: [{ id: 'factor', status: 'verified' }] } }), challengeAndVerify: mocks.verify } }, schema: () => ({ rpc: mocks.rpc }) } }))
vi.mock('./LoginPage', () => ({ default: () => <p>Iniciar sesión</p> }))
afterEach(() => { cleanup(); vi.clearAllMocks() })

it('does not recover automatically and requires a verified MFA challenge before requesting', async () => {
  mocks.verify.mockResolvedValue({ error: null })
  mocks.rpc.mockResolvedValue({ data: { completed: false }, error: null })
  render(<OwnerRecovery />)
  expect(screen.getByRole('button', { name: 'Solicitar recuperación' })).toBeDisabled()
  expect(mocks.rpc).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Usar mi autenticador' }))
  fireEvent.change(await screen.findByLabelText('Código del autenticador'), { target: { value: '123456' } })
  fireEvent.click(screen.getByRole('button', { name: 'Solicitar recuperación' }))
  expect(await screen.findByText(/Solicitud registrada por 30 minutos/)).toBeInTheDocument()
  expect(mocks.verify).toHaveBeenCalledWith({ factorId: 'factor', code: '123456' })
  expect(mocks.rpc).toHaveBeenCalledWith('recover_integration_owner', { p_request: null })
})

it('failed MFA never calls recovery and clears the one-time code', async () => {
  mocks.verify.mockResolvedValue({ error: new Error('Código incorrecto') })
  render(<OwnerRecovery />)
  fireEvent.click(screen.getByRole('button', { name: 'Usar mi autenticador' }))
  fireEvent.change(await screen.findByLabelText('Código del autenticador'), { target: { value: '123456' } })
  fireEvent.click(screen.getByRole('button', { name: 'Solicitar recuperación' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Código incorrecto')
  expect(mocks.rpc).not.toHaveBeenCalled()
  expect(screen.getByLabelText('Código del autenticador')).toHaveValue('')
})
