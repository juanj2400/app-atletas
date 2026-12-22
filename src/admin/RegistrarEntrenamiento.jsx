// =====================================================================
// RegistrarEntrenamiento — el ENTRENADOR registra el entrenamiento POR el atleta (sesión presencial).
//
// Reutiliza las mismas pantallas del atleta (`Entrenar` para elegir el día y `EntrenarDia` para anotar cada
// serie, cerrar ejercicios y terminar la rutina) pasándoles el atleta: así el atleta se concentra en entrenar
// y el entrenador anota. Todo queda escrito con el id del atleta, igual que si lo hubiera anotado él.
//
// Rutas: /admin/atletas/:id/entrenar (elegir el día) y /admin/atletas/:id/entrenar/:diaId (anotar).
// Sin señal (gimnasio) lo anotado queda en este dispositivo y sube solo al volver el internet MIENTRAS esta
// pantalla esté abierta (`useSincronizacion`); si cierras la app con registros pendientes, vuelve a abrir esta
// pantalla del mismo atleta para que suban. Al salir, el atleta queda como «visto» para que lo que acabas de
// anotar tú no cuente como novedad (migración 42).
// =====================================================================
import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useSincronizacion } from '../lib/useCola'
import { CONTENIDO_ATLETA, CONTENIDO_ATLETA_AMPLIO, TARJETA } from '../lib/estilos'
import Encabezado from '../components/Encabezado'
import IndicadorConexion from '../components/IndicadorConexion'
import Entrenar from '../atleta/Entrenar'
import EntrenarDia from '../atleta/EntrenarDia'

export default function RegistrarEntrenamiento() {
  const { id, diaId } = useParams()
  const [atleta, setAtleta] = useState(null)
  const [estado, setEstado] = useState('cargando') // 'cargando' | 'listo' | 'no_encontrado' | 'error'

  // Sube lo que se anote sin señal a nombre de este atleta
  useSincronizacion(id)

  useEffect(() => {
    let cancelado = false
    setEstado('cargando')
    supabase.from('profiles').select('id, nombre_completo, email, rol').eq('id', id).maybeSingle()
      .then(({ data, error }) => {
        if (cancelado) return
        if (error) setEstado('error')
        else if (!data || data.rol !== 'client') setEstado('no_encontrado')
        else { setAtleta(data); setEstado('listo') }
      })
    return () => { cancelado = true }
  }, [id])

  // Al salir: lo que anotó el entrenador no es una novedad del atleta (sin bloquear ni avisar si falla)
  useEffect(() => () => {
    supabase.rpc('marcar_atleta_visto', { p_atleta: id }).then(() => {}, () => {})
  }, [id])

  const volverA = `/admin/atletas/${id}?pestana=entrenamiento`
  const nombre = atleta?.nombre_completo || atleta?.email || 'el atleta'

  return (
    <>
      <Encabezado titulo="Registrar entrenamiento" volverA={volverA} textoVolver="Ficha del atleta" />
      <main className={diaId ? CONTENIDO_ATLETA_AMPLIO : CONTENIDO_ATLETA}>
        {estado === 'cargando' && <p className="text-suave">Cargando atleta...</p>}
        {estado === 'error' && <p role="alert" className="text-alerta">No se pudo cargar al atleta. Revisa tu conexión.</p>}
        {estado === 'no_encontrado' && <p role="alert" className="text-alerta">No se encontró a este atleta.</p>}
        {estado === 'listo' && (
          <div className="flex flex-col gap-4">
            <p role="status" className={`${TARJETA} border-enlace text-sm`}>
              <span className="font-semibold">Estás registrando por {nombre}.</span>{' '}
              Lo que anotes queda en su historial como si lo hubiera hecho él.
            </p>
            {/* Pendientes y RECHAZOS de lo anotado por el atleta: sin esto un registro rechazado por la base pasaba en silencio */}
            <IndicadorConexion userId={id} />
            {diaId ? <EntrenarDia atleta={atleta} /> : <Entrenar atleta={atleta} />}
          </div>
        )}
      </main>
    </>
  )
}
