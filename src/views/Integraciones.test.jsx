import React from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import Integraciones from './Integraciones'

vi.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'session-fixture' } } }) } } }))
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
const connection = { id: 'grant-fixture', owner_name: 'Usuario de prueba', status: 'authorized', created_at: '2026-11-30T12:00:00Z', refresh_expires_at: '2026-12-30T12:00:00Z', revoked_at: null }
const data = { mcp_url: 'https://example.invalid/api/mcp', enabled: true, tools: ['get_checklists'], limit: 50, rest_enabled: false, connections: [connection] }
const ok = data => ({ ok: true, json: async () => ({ data }) })

describe('Integraciones', () => {
  it('requires explicit revocation and refreshes confirmed server state', async () => {
    const mock = vi.fn().mockResolvedValueOnce(ok(data)).mockResolvedValueOnce(ok({ revoked: true })).mockResolvedValueOnce(ok({ ...data, connections: [{ ...connection, status: 'revoked', revoked_at: '2026-11-30T13:00:00Z' }] }))
    vi.stubGlobal('fetch', mock)
    render(<Integraciones />)
    expect(await screen.findByText('Usuario de prueba')).toBeInTheDocument()
    expect(screen.getByLabelText('URL del servidor MCP')).toHaveValue(data.mcp_url)
    fireEvent.click(screen.getByRole('button', { name: 'Revocar autorización' }))
    expect(mock).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar revocación' }))
    await waitFor(() => expect(mock).toHaveBeenCalledTimes(3))
    expect(JSON.parse(mock.mock.calls[1][1].body)).toEqual({ action: 'revoke', id: connection.id })
    expect(mock.mock.calls[1][1].headers.Authorization).toBe('Bearer session-fixture')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Revocar autorización' })).not.toBeInTheDocument())
  })
  it('shows configuration errors without inventing connection status or metrics', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: { message: 'Integraciones no configuradas' } }) }))
    render(<Integraciones />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Integraciones no configuradas')
    expect(screen.queryByLabelText('URL del servidor MCP')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Revocar autorización' })).not.toBeInTheDocument()
  })
})
