import CAPA from './CAPA'
import React,{useState} from 'react'
import PlanesPrivados from './PlanesPrivados'

export default function ProyectosGestion({ focusId }) {
  const [privateTab,setPrivateTab]=useState(false)
  return <div style={{display:'flex',flexDirection:'column',flex:1,minHeight:0,overflow:'hidden'}}>
    <div style={{display:'flex',gap:8,padding:'12px 16px',flexWrap:'wrap'}}>
      <button className={privateTab?'btn-ghost':'btn-primary'} onClick={()=>setPrivateTab(false)}>Proyectos de gestión</button>
      <button className={privateTab?'btn-primary':'btn-ghost'} onClick={()=>setPrivateTab(true)}>Planes privados</button>
    </div>
    {privateTab?<PlanesPrivados/>:<CAPA focusId={focusId} mode="gestion"/>}
  </div>
}
