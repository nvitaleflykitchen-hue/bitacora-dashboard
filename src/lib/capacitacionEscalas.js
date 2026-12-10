export const ESCALAS_COPA = [
  { code: 'COR', label: 'Córdoba (COR)', sedeIds: [21, 24], adpEmisor: 'ANAC / Aeropuertos Argentina (AA2000)', aerolineas: ['Copa Airlines'] },
  { code: 'ROS', label: 'Rosario (ROS)', sedeIds: [10], adpEmisor: 'Jurisdicción Local / Provincia de Santa Fe (AIR Rosario)', aerolineas: ['Copa Airlines', 'World2Fly (W2F)'] },
  { code: 'MDZ', label: 'Mendoza (MDZ)', sedeIds: [19], adpEmisor: 'ANAC / Aeropuertos Argentina (AA2000)', aerolineas: ['Copa Airlines'] },
  { code: 'SLA', label: 'Salta (SLA)', sedeIds: [20], adpEmisor: 'ANAC / Aeropuertos Argentina (AA2000)', aerolineas: ['Copa Airlines'] },
  { code: 'TUC', label: 'Tucumán (TUC)', sedeIds: [18], adpEmisor: 'ANAC / Aeropuertos Argentina (AA2000)', aerolineas: ['Copa Airlines'] },
]

export const ALL_COPA_SEDE_IDS = new Set(ESCALAS_COPA.flatMap(e => e.sedeIds))

export const PERFILES_COPA = [
  { code: 'P1', label: 'P1 · Cocina y Producción (Planta)' },
  { code: 'P2', label: 'P2 · Armado y Despacho (Runners)' },
  { code: 'P3', label: 'P3 · Choferes y Operadores GSE' },
  { code: 'P4', label: 'P4 · Señaleros / Ayudantes Rampa' },
  { code: 'P5', label: 'P5 · Responsables de Escala y Supervisores' },
]

export const CURSOS_COPA = [
  { codigo: 'HAB-01', nombre: 'Carnet de Conducir Nacional', perfiles: ['P3', 'P5'], vigenciaMeses: 12, notaMinima: null, toleranciaCero: true, entidad: 'Municipio / ANSV' },
  { codigo: 'HAB-02', nombre: 'Curso ANAC (Operación/Manejo en Aeródromo)', perfiles: ['P3', 'P5'], vigenciaMeses: 12, notaMinima: null, toleranciaCero: true, entidad: 'ANAC / Centro habilitado' },
  { codigo: 'HAB-03', nombre: 'ADP — Autorización de Conducción en Plataforma', perfiles: ['P3', 'P5'], vigenciaMeses: 12, notaMinima: null, toleranciaCero: true, entidad: 'AA2000/ANAC (COR,MDZ,SLA,TUC) · AIR (ROS)' },
  { codigo: 'SEC-01', nombre: 'PSA 001 — Seguridad de la Aviación Básico', perfiles: ['P2', 'P3', 'P4', 'P5'], vigenciaMeses: 12, notaMinima: null, toleranciaCero: true, entidad: 'Policía de Seguridad Aeroportuaria' },
  { codigo: 'SEC-02', nombre: 'PSA 004 — Supervisor en Seguridad Aeroportuaria', perfiles: ['P5'], vigenciaMeses: 12, notaMinima: null, toleranciaCero: true, entidad: 'Policía de Seguridad Aeroportuaria' },
  { codigo: 'COPA-01', nombre: 'AVSEC y Control de Precintos — Copa Airlines', perfiles: ['P2', 'P3', 'P4', 'P5'], vigenciaMeses: 12, notaMinima: null, toleranciaCero: true, entidad: 'Copa Airlines / Focal RRHH' },
  { codigo: 'COPA-02', nombre: 'SMS y Respuesta a Emergencias — Copa Airlines', perfiles: ['P1', 'P2', 'P3', 'P4', 'P5'], vigenciaMeses: 12, notaMinima: null, toleranciaCero: false, entidad: 'Copa Airlines / Focal RRHH' },
  { codigo: 'COPA-03', nombre: 'Seguridad en Rampa (Airside) — Copa Airlines', perfiles: ['P3', 'P4', 'P5'], vigenciaMeses: 12, notaMinima: null, toleranciaCero: true, entidad: 'Copa Airlines / Focal RRHH' },
  { codigo: 'COPA-04', nombre: 'Estándares Operativos AAB y Cocinas Copa', perfiles: ['P1', 'P2', 'P3', 'P4', 'P5'], vigenciaMeses: 12, notaMinima: null, toleranciaCero: false, entidad: 'Copa Airlines -> Replica Focal RRHH' },
  { codigo: 'IATA-01', nombre: 'Mercancías Peligrosas (IATA CBTA — Hielo Seco UN 1845)', perfiles: ['P2', 'P3', 'P5'], vigenciaMeses: 24, notaMinima: 80, toleranciaCero: true, entidad: 'Escuela IATA / Autoridad Aeronáutica' },
  { codigo: 'CAL-01', nombre: 'Inocuidad, BPM, Alérgenos y Comidas Especiales', perfiles: ['P1', 'P2', 'P5'], vigenciaMeses: 12, notaMinima: null, toleranciaCero: false, entidad: 'Jefatura de Calidad / Técnica Fly Kitchen' },
]

export const HOMOLOGACION_AEROLINEAS = [
  {
    aerolinea: 'Copa Airlines',
    normativa: 'Manual AAB (Rev. 07), Abastecimiento (Rev. 02), Mercancías Peligrosas (Rev. 06) · IOSA',
    requisitosClave: 'Precintos azules numerados, 3 paradas en rampa, velocidades 10/3 km/h, sin mariscos en Crew, IATA UN 1845 (80%).',
  },
  {
    aerolinea: 'World2Fly (W2F)',
    normativa: 'Base común IOSA / EASA + Operación MAD–ROS–MAD (WFL2075/2076)',
    requisitosClave: 'Crew Meals 50% / 50% (Cmte. y F/O siempre con opciones diferentes), ACK inmediato en Daily Catering Order, precintos A350/A330.',
  },
  {
    aerolinea: 'Arajet',
    normativa: 'IDAC (RAD 121) + Estándares IOSA · Homologación en Station Readiness',
    requisitosClave: 'Credenciales ANAC / ADP / PSA 001-004 vigentes + estiba y trincado de carros en Boeing 737 MAX 8 (homologado con Copa).',
  },
]

export const CRONOGRAMA_COPA = [
  { periodo: 'Enero', actividad: 'Consolidación del Plan Anual y solicitud de fechas recurrentes a Copa Airlines.', responsable: 'Encargado de RRHH (Focal)', entregable: 'Calendario anual aprobado' },
  { periodo: 'Febrero – Marzo', actividad: 'Réplica inicial en las 5 escalas (COR, ROS, MDZ, SLA, TUC) y validación de estándares W2F/Arajet.', responsable: 'Focal RRHH + Responsables de Escala', entregable: 'Planillas firmadas + Evaluaciones' },
  { periodo: 'Abril – Mayo', actividad: 'Campaña de recertificación de Seguridad en Plataforma (Airside), ANAC, ADP y SMS.', responsable: 'RRHH + Calidad', entregable: 'Certificados internos + Revisión licencias/ADP' },
  { periodo: 'Junio', actividad: '1ª Auditoría Interna Pre-IOSA (revisión cruzada de legajos en las 5 escalas).', responsable: 'Aseguramiento de la Calidad', entregable: 'Informe de desvíos y cierre en 15 días' },
  { periodo: 'Agosto – Septiembre', actividad: 'Actualización en Inocuidad, Alérgenos, SPML, Crew Meals W2F y AVSEC/PSA.', responsable: 'Calidad + Seguridad', entregable: 'Registros + Auditoría de sellos' },
  { periodo: 'Octubre', actividad: '2ª Auditoría Interna Pre-IOSA (simulación de inspección Copa Airlines).', responsable: 'Aseguramiento de la Calidad', entregable: 'Carpeta de auditoría 100% cerrada' },
  { periodo: 'Noviembre – Diciembre', actividad: 'Revisión de vencimientos bianuales de Mercancías Peligrosas (IATA) y balance anual.', responsable: 'RRHH + Calidad', entregable: 'Matriz de vencimientos actualizada' },
  { periodo: 'Permanente (Mensual)', actividad: 'Control de alertas de vencimiento a 60 días (Amarillo) y 30/15 días (Naranja) en AppGestión.', responsable: 'Encargado de RRHH / Responsable Local', entregable: 'Tablero de control actualizado' },
]

const LEGACY_CODE_MAP = {
  '01': 'COPA-04',
  '02': 'COPA-03',
  '03': 'HAB-03',
  '04': 'IATA-01',
  '05': 'COPA-01',
  '06': 'COPA-02',
  '07': 'CAL-01',
}

export function inferCopaProfile(person = {}) {
  if (person.perfil_operativo_copa && /^P[1-5]$/.test(person.perfil_operativo_copa)) {
    return person.perfil_operativo_copa
  }
  const puesto = String(person.puesto || '').toLowerCase()
  if (/encargad|supervis|jefe|geren|calidad|coord|focal|responsable/.test(puesto)) return 'P5'
  if (/chofer|conduct|gse|camion|cami[oó]n|repart/.test(puesto)) return 'P3'
  if (/se[ñn]aler|rampa|estiba/.test(puesto)) return 'P4'
  if (/armad|despach|runner|precint/.test(puesto)) return 'P2'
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
  if (training.curso_codigo) {
    return LEGACY_CODE_MAP[training.curso_codigo] || training.curso_codigo
  }
  const text = `${training.titulo || ''} ${training.objetivo || ''}`.toLowerCase()
  if (/carnet.*conduc|licencia.*conduc/.test(text)) return 'HAB-01'
  if (/anac/.test(text)) return 'HAB-02'
  if (/adp|conducci[oó]n.*plataforma|gse/.test(text)) return 'HAB-03'
  if (/psa\s*004|supervisor.*psa/.test(text)) return 'SEC-02'
  if (/psa\s*001|psa.*b[aá]sico/.test(text)) return 'SEC-01'
  if (/mercanc[ií]as peligrosas|iata|hielo seco|un\s*1845/.test(text)) return 'IATA-01'
  if (/avsec|precint|sello/.test(text)) return 'COPA-01'
  if (/sms|seguridad operacional|emergenc/.test(text)) return 'COPA-02'
  if (/plataforma|airside|rampa/.test(text)) return 'COPA-03'
  if (/est[aá]ndares.*copa|aab/.test(text)) return 'COPA-04'
  if (/inocuidad|bpm|al[eé]rgen|spml|vgml|gfml|ksml/.test(text)) return 'CAL-01'
  return null
}

function diffDays(dateIso, todayIso) {
  const target = Date.parse(`${dateIso}T00:00:00Z`)
  const base = Date.parse(`${todayIso}T00:00:00Z`)
  return Math.floor((target - base) / 86400000)
}

export function classifyExpiration(fechaVencimiento, todayIso) {
  if (!fechaVencimiento) return { status: 'sin_registro', label: 'Sin registro', color: '#FF5A5A', daysLeft: null }
  const daysLeft = diffDays(String(fechaVencimiento).slice(0, 10), todayIso)
  if (daysLeft <= 0) return { status: 'vencido', label: daysLeft === 0 ? 'Vence hoy' : `Vencido (${Math.abs(daysLeft)}d)`, color: '#FF5A5A', daysLeft }
  if (daysLeft <= 30) return { status: 'alerta_naranja', label: `Crítico ${daysLeft}d`, color: '#FB923C', daysLeft }
  if (daysLeft <= 60) return { status: 'alerta_amarilla', label: `Preventivo ${daysLeft}d`, color: '#FACC15', daysLeft }
  return { status: 'vigente', label: 'Vigente', color: 'var(--phosphor)', daysLeft }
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
    } else if (evalState.status === 'alerta_naranja' || evalState.status === 'alerta_amarilla') {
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
    activeScale,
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
      row.habilitadoRampa ? 'SI' : 'NO HABILITADO PARA OPERAR EN RAMPA / VUELO',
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
