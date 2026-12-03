import { lazy, Suspense, useState } from 'react'
import { useAuth } from '../lib/auth'
import WorkspaceTabs from '../components/WorkspaceTabs'
import FlotaResumen from './flota/FlotaResumen'
import MntFlotaGestion from './mantenimiento/MntFlotaGestion'
import MntVehiculos from './mantenimiento/MntVehiculos'
import MntPlanes from './mantenimiento/MntPlanes'
import FlotaMatafuegos from './flota/FlotaMatafuegos'
import FlotaDocumentos from './flota/FlotaDocumentos'
import FlotaChecklist from './flota/FlotaChecklist'
import ContactosTab from '../components/ContactosTab'
import ContactosQuickBtn from '../components/ContactosQuickBtn'

const EstacionesEdenred = lazy(() => import('./flota/EstacionesEdenred'))

const VIEWS = {
  edenred: EstacionesEdenred,
  resumen: FlotaResumen,
  vehiculos: MntFlotaGestion,
  tickets: MntVehiculos,
  checklist: FlotaChecklist,
  preventivo: (props) => <MntPlanes defaultTipo="VEHICULO" {...props} />,
  matafuegos: FlotaMatafuegos,
  documentos: FlotaDocumentos,
  contactos: () => <ContactosTab modulo="flota" />,
}

const TABS = [
  { id:'resumen', label:'Resumen' },
  { id:'edenred', label:'Estaciones Edenred' },
  { id:'vehiculos', label:'Vehículos' },
  { id:'tickets', label:'Tickets' },
  { id:'checklist', label:'Checklist' },
  { id:'preventivo', label:'Preventivo', hideFor:['consultor'] },
  { id:'matafuegos', label:'Matafuegos', hideFor:['consultor'] },
  { id:'documentos', label:'Documentos', hideFor:['consultor'] },
  { id:'contactos', label:'Contactos' },
]

export default function FlotaHub({ onNavigate, focusId, focusType, onCreateNovedad }) {
  const { rol } = useAuth()
  const tabs = TABS.filter(tab => !tab.hideFor?.includes(rol))
  const [activeTab, setActiveTab] = useState(() => ({
    activo:'vehiculos',
    ticket:'tickets',
    plan:'preventivo',
    documento_flota:'documentos',
  }[focusType] || 'resumen'))
  const ActiveView = VIEWS[activeTab] || FlotaResumen
  const [vehicleFocus,setVehicleFocus]=useState(null)

  return (
    <WorkspaceTabs title="Flota" subtitle="Vehículos, matafuegos, documentación y mantenimiento preventivo" tabs={tabs} activeTab={activeTab} onTabChange={setActiveTab} rightSlot={<ContactosQuickBtn modulo="flota" />}>
      <Suspense fallback={<p role="status" className="p-4">Cargando…</p>}>
        <ActiveView onNavigate={onNavigate} onGoTab={setActiveTab} focusId={activeTab==='vehiculos'?(vehicleFocus||focusId):focusId} onOpenVehicle={id=>{setVehicleFocus(id);setActiveTab('vehiculos')}} onCreateNovedad={onCreateNovedad} />
      </Suspense>
    </WorkspaceTabs>
  )
}
