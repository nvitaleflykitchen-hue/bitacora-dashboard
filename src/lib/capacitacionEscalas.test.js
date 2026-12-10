import { describe, expect, it } from 'vitest'
import {
  buildAuditLegajoCsv,
  buildScaleMatrix,
  computeExpirationDate,
  evaluatePersonCompliance,
  inferCopaProfile,
} from './capacitacionEscalas'

describe('capacitacionEscalas', () => {
  it('calcula vencimientos a 12 y 24 meses e infiere perfil P1-P5', () => {
    expect(computeExpirationDate('2026-12-10', 24)).toBe('2028-12-10')
    expect(computeExpirationDate('2026-12-10', 12)).toBe('2027-12-10')
    expect(inferCopaProfile({ puesto: 'Chofer GSE' })).toBe('P3')
    expect(inferCopaProfile({ puesto: 'Encargado de Escala' })).toBe('P5')
    expect(inferCopaProfile({ puesto: 'Cocinero' })).toBe('P1')
  })

  it('aplica regla de tolerancia cero y nota mínima 80% en IATA', () => {
    const chofer = { id: 'p-1', nombre: 'Juan', apellido: 'Pérez', puesto: 'Chofer', sede_ids: [19] }
    const trainings = [
      {
        id: 't-1',
        curso_codigo: 'IATA-01',
        fecha: '2026-06-01',
        vigencia_meses: 24,
        capacitacion_asistentes: [{ persona_id: 'p-1', estado: 'presente', nota: 75 }],
      },
      {
        id: 't-2',
        curso_codigo: 'COPA-03',
        fecha: '2026-06-01',
        vigencia_meses: 12,
        capacitacion_asistentes: [{ persona_id: 'p-1', estado: 'presente' }],
      },
    ]

    const result = evaluatePersonCompliance({ person: chofer, trainings, today: new Date('2026-12-10T12:00:00Z') })
    expect(result.coursesStatus['COPA-03'].status).toBe('vigente')
    expect(result.coursesStatus['IATA-01'].status).toBe('sin_registro')
    expect(result.habilitadoRampa).toBe(false)
  })

  it('arma matriz por escala y exporta CSV Pre-IOSA', () => {
    const people = [
      { id: 'p-mdz', nombre: 'Oscar', apellido: 'Alegre', puesto: 'Encargado', sede_ids: [19] },
      { id: 'p-ros', nombre: 'Kevin', apellido: 'Herrera', puesto: 'Runner', sede_ids: [10] },
    ]
    const matrix = buildScaleMatrix({ people, trainings: [], scaleCode: 'MDZ', today: new Date('2026-12-10T12:00:00Z') })
    expect(matrix.rows).toHaveLength(1)
    expect(matrix.rows[0].person.id).toBe('p-mdz')
    expect(matrix.kpis.blockedCount).toBe(1)

    const csv = buildAuditLegajoCsv(matrix.rows)
    expect(csv).toContain('Alegre, Oscar')
    expect(csv).toContain('NO HABILITADO')
  })
})
