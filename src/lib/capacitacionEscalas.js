export const ESCALAS_COPA = [
  { code: 'COR', label: 'Córdoba (COR)', sedeIds: [21, 24], rolOperativo: 'Planta Central y Hub Operativo' },
  { code: 'ROS', label: 'Rosario (ROS)', sedeIds: [10], rolOperativo: 'Escala operativa' },
  { code: 'MDZ', label: 'Mendoza (MDZ)', sedeIds: [19], rolOperativo: 'Escala operativa' },
  { code: 'SLA', label: 'Salta (SLA)', sedeIds: [20], rolOperativo: 'Escala operativa' },
  { code: 'TUC', label: 'Tucumán (TUC)', sedeIds: [18], rolOperativo: 'Escala incorporada (Adenda 2025)' },
]

export const ALL_COPA_SEDE_IDS = new Set(ESCALAS_COPA.flatMap(e => e.sedeIds))

export const PERFILES_COPA = [
  { code: 'P1', label: 'P1 · Cocina y Producción' },
  { code: 'P2', label: 'P2 · Armado y Despacho (Runners)' },
  { code: 'P3', label: 'P3 · Choferes y Operadores GSE' },
  { code: 'P4', label: 'P4 · Señaleros / Ayudantes Rampa' },
  { code: 'P5', label: 'P5 · Supervisión y Focales' },
]

export const CURSOS_COPA = [
  {
    codigo: '01',
    nombre: 'Estándares Corporativos AAB y Cocinas Copa',
    perfiles: ['P1', 'P2', 'P3', 'P4', 'P5'],
    vigenciaMeses: 12,
    notaMinima: null,
    toleranciaCero: false,
    entidad: 'Copa Airlines -> Replica Focal Fly Kitchen',
  },
  {
    codigo: '02',
    nombre: 'Seguridad en Plataforma / Rampa (Airside)',
    perfiles: ['P3', 'P4', 'P5'],
    vigenciaMeses: 12,
    notaMinima: null,
    toleranciaCero: true,
    entidad: 'Copa Airlines / Programa Interno + Autoridad Local',
  },
  {
    codigo: '03',
    nombre: 'Conducción en Plataforma y Operación GSE',
    perfiles: ['P3'],
    vigenciaMeses: 12,
    notaMinima: null,
    toleranciaCero: true,
    entidad: 'Certificación interna Fly Kitchen + PSA',
  },
  {
    codigo: '04',
    nombre: 'Mercancías Peligrosas (IATA CBTA - Hielo Seco UN 1845)',
    perfiles: ['P2', 'P3', 'P5'],
    vigenciaMeses: 24,
    notaMinima: 80,
    toleranciaCero: true,
    entidad: 'Escuela IATA / Autoridad Aeronáutica',
  },
  {
    codigo: '05',
    nombre: 'Seguridad de la Aviación (AVSEC) y Precintos',
    perfiles: ['P2', 'P3', 'P4', 'P5'],
    vigenciaMeses: 12,
    notaMinima: null,
    toleranciaCero: true,
    entidad: 'Programa AVSEC Copa + Curso PSA Local',
  },
  {
    codigo: '06',
    nombre: 'SMS (Seguridad Operacional) y Emergencias',
    perfiles: ['P1', 'P2', 'P3', 'P4', 'P5'],
    vigenciaMeses: 12,
    notaMinima: null,
    toleranciaCero: false,
    entidad: 'Capacitación interna alineada a Manual SMS Copa',
  },
  {
    codigo: '07',
    nombre: 'Inocuidad, BPM, Alérgenos y Comidas Especiales',
    perfiles: ['P1', 'P2', 'P5'],
    vigenciaMeses: 12,
    notaMinima: null,
    toleranciaCero: false,
    entidad: 'Calidad / Técnica Fly Kitchen',
  },
]

export const CRONOGRAMA_COPA = [
  { periodo: 'Enero', actividad: 'Consolidación del Plan Anual y solicitud de fechas recurrentes a Copa Airlines.', responsable: 'Focal de Entrenamiento', entregable: 'Calendario anual aprobado' },
  { periodo: 'Febrero – Marzo', actividad: 'Asistencia del Focal al curso corporativo de Copa y réplica inicial en las 5 escalas (COR, ROS, MDZ, SLA, TUC).', responsable: 'Focal + Referentes Locales', entregable: 'Planillas firmadas + Evaluaciones' },
  { periodo: 'Abril – Mayo', actividad: 'Campaña de recertificación de Seguridad en Plataforma (Airside), GSE y SMS.', responsable: 'Operaciones + Calidad', entregable: 'Certificados internos + Revisión licencias' },
  { periodo: 'Junio', actividad: '1ª Auditoría Interna Pre-IOSA (revisión cruzada de legajos en las 5 escalas).', responsable: 'Aseguramiento de la Calidad', entregable: 'Informe de desvíos y cierre en 15 días' },
  { periodo: 'Agosto – Septiembre', actividad: 'Actualización en Inocuidad, Alérgenos, SPML y AVSEC (Precintos).', responsable: 'Calidad + Seguridad', entregable: 'Registros + Auditoría de sellos' },
  { periodo: 'Octubre', actividad: '2ª Auditoría Interna Pre-IOSA (simulación de inspección Copa Airlines).', responsable: 'Aseguramiento de la Calidad', entregable: 'Carpeta de auditoría 100% cerrada' },
  { periodo: 'Noviembre – Diciembre', actividad: 'Revisión de vencimientos bianuales de Mercancías Peligrosas (IATA) y balance anual.', responsable: 'RRHH + Focal', entregable: 'Matriz de vencimientos actualizada' },
  { periodo: 'Permanente (Mensual)', actividad: 'Control de alertas de vencimiento a 60, 30 y 15 días (cursos, licencias y credenciales PSA).', responsable: 'RRHH / Referente Local', entregable: 'Tablero de control actualizado' },
]

export function inferCopaProfile(person = {}) {
  if (person.perfil_operativo_copa && /^P[1-5]$/.test(person.perfil_operativo_copa)) {
    return person.perfil_operativo_copa
  }
  const puesto = String(person.puesto || '').toLowerCase()
  if (/encargad|supervis|jefe|geren|calidad|coord|focal|responsable/.test(puesto)) return 'P5'
  if (/chofer|conduct|gse|camion|cami[oó]n|repart/.test(puesto)) return 'P3'
  if (/se[ñn]aler|rampa|estiba/.test(puesto)) return 'P4'
  if (/armad|despach|runner|precint|rampa/.test(puesto)) return 'P2'
  return 'P1'
}

export function computeExpirationDate(fechaStr, vigenciaMeses) {
  if (!fechaStr || !vigenciaMeses) return null
  const date = new Date(`${String(fechaStr).slice(0, 10)}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) return null
  date.setUTCMonth(date.getUTCMonth() + Number(vigenciaMeses))
  return date.toISOString().slice(0, 10)
}

export function inferCourseCode(training = {}) {
  if (training.curso_codigo) return training.curso_codigo
  const text = `${training.titulo || ''} ${training.objetivo || ''}`.toLowerCase()
  if (/mercanc[ií]as peligrosas|iata|hielo seco|un\s*1845/.test(text)) return '04'
  if (/plataforma|airside|rampa/.test(text)) return '02'
  if (/conducci[oó]n|gse|hi-loader/.test(text)) return '03'
  if (/avsec|precint|sello/.test(text)) return '05'
  if (/sms|seguridad operacional|emergenc/.test(text)) return '06'
  if (/inocuidad|bpm|al[eé]rgen|spml|vgml|gfml|ksml/.test(text)) return '07'
  if (/est[aá]ndares.*copa|aab/.test(text)) return '01'
  return null
}

function diffDays(dateIso, todayIso) {
  const target = Date.parse(`${dateIso}T00:00:00Z`)
  const base = Date.parse(`${todayIso}T00:00:00Z`)
  return Math.floor((target - base) / 86400000)
}

export function classifyExpiration(fechaVencimiento, todayIso) {
  if (!fechaVencimiento) return { status: 'sin_registro', label: 'Sin registro', daysLeft: null }
  const daysLeft = diffDays(String(fechaVencimiento).slice(0, 10), todayIso)
  if (daysLeft < 0) return { status: 'vencido', label: `Vencido (${Math.abs(daysLeft)}d)`, daysLeft }
  if (daysLeft <= 15) return { status: 'por_vencer_15', label: `Vence en ${daysLeft}d`, daysLeft }
  if (daysLeft <= 30) return { status: 'por_vencer_30', label: `Vence en ${daysLeft}d`, daysLeft }
  if (daysLeft <= 60) return { status: 'por_vencer_60', label: `Vence en ${daysLeft}d`, daysLeft }
  return { status: 'vigente', label: 'Vigente', daysLeft }
}

export function evaluatePersonCompliance({ person, trainings = [], today = new Date() }) {
  const todayIso = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(today)
  const profile = inferCopaProfile(person)
  const requiredCourses = CURSOS_COPA.filter(c => c.perfiles.includes(profile))

  const coursesStatus = {}
  let missingOrExpired = 0
  let expiringSoon = 0
  let rampBlocked = false

  for (const curso of requiredCourses) {
    const records = []
    for (const tr of trainings) {
      const code = inferCourseCode(tr)
      if (code !== curso.codigo) continue
      const att = (tr.capacitacion_asistentes || []).find(a => a.persona_id === person.id && a.estado === 'presente')
      if (!att) continue
      const notaOk = curso.notaMinima == null || (att.nota != null && Number(att.nota) >= curso.notaMinima)
      const aprobado = att.aprobado !== false && notaOk
      if (!aprobado) continue
      const vto = att.fecha_vencimiento || computeExpirationDate(tr.fecha, tr.vigencia_meses || curso.vigenciaMeses)
      records.push({ fecha: tr.fecha, vencimiento: vto, nota: att.nota })
    }

    records.sort((a, b) => String(b.vencimiento || '').localeCompare(String(a.vencimiento || '')))
    const latest = records[0] || null
    const evalState = classifyExpiration(latest?.vencimiento, todayIso)
    coursesStatus[curso.codigo] = { ...evalState, vencimiento: latest?.vencimiento || null, nota: latest?.nota ?? null, required: true }

    if (evalState.status === 'vencido' || evalState.status === 'sin_registro') {
      missingOrExpired += 1
      if (curso.toleranciaCero) rampBlocked = true
    } else if (evalState.status.startsWith('por_vencer')) {
      expiringSoon += 1
    }
  }

  return {
    person,
    profile,
    requiredCount: requiredCourses.length,
    compliantCount: requiredCourses.length - missingOrExpired,
    missingOrExpired,
    expiringSoon,
    habilitadoRampa: !rampBlocked,
    coursesStatus,
  }
}

export function buildScaleMatrix({ people = [], trainings = [], scaleCode = '', profileFilter = '', today = new Date() }) {
  const activeScale = ESCALAS_COPA.find(s => s.code === scaleCode) || null
  const targetSedes = activeScale ? new Set(activeScale.sedeIds) : ALL_COPA_SEDE_IDS

  const filteredPeople = people.filter(p => {
    const sedeIds = Array.isArray(p.sede_ids) ? p.sede_ids.map(Number) : []
    if (!sedeIds.some(id => targetSedes.has(id))) return false
    if (profileFilter && inferCopaProfile(p) !== profileFilter) return false
    return true
  })

  const rows = filteredPeople.map(person => evaluatePersonCompliance({ person, trainings, today }))
  const totalSlots = rows.reduce((sum, r) => sum + r.requiredCount, 0)
  const validSlots = rows.reduce((sum, r) => sum + r.compliantCount, 0)
  const compliancePct = totalSlots ? Math.round((validSlots * 100) / totalSlots) : 0
  const expiringCount = rows.reduce((sum, r) => sum + r.expiringSoon, 0)
  const expiredOrMissingCount = rows.reduce((sum, r) => sum + r.missingOrExpired, 0)
  const blockedCount = rows.filter(r => !r.habilitadoRampa).length

  return {
    rows,
    kpis: {
      totalPeople: rows.length,
      compliancePct,
      expiringCount,
      expiredOrMissingCount,
      blockedCount,
    },
  }
}

export function buildAuditLegajoCsv(matrixRows = []) {
  const headers = [
    'Apellido y Nombre',
    'Puesto',
    'Perfil Copa',
    'Habilitado Rampa',
    ...CURSOS_COPA.map(c => `${c.codigo} ${c.nombre}`),
  ]
  const escape = v => `"${String(v ?? '').replace(/"/g, '""')}"`
  const lines = [headers.map(escape).join(',')]
  for (const row of matrixRows) {
    const cells = [
      `${row.person.apellido || ''}, ${row.person.nombre || ''}`.trim(),
      row.person.puesto || '',
      row.profile,
      row.habilitadoRampa ? 'SI' : 'NO HABILITADO',
      ...CURSOS_COPA.map(c => {
        const st = row.coursesStatus[c.codigo]
        if (!st) return 'No aplica'
        return st.vencimiento ? `${st.label} (${st.vencimiento})` : st.label
      }),
    ]
    lines.push(cells.map(escape).join(','))
  }
  return `\uFEFF${lines.join('\r\n')}`
}
