// =====================================================================
// CopiarMenuAAtleta — panel para elegir a qué atleta se copia el borrador del menú.
// Lista los atletas con acceso activo (menos el de origen) con un buscador por nombre (el mismo de
// /admin, lib/filtrarAtletas.js). Elegir a uno NO guarda nada en la base de datos: solo avisa al
// padre (PlanComidas), que deja la copia en la bandeja temporal (lib/borradorMenuCopiado.js).
// =====================================================================
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { filtrarAtletasPorNombre } from '../lib/filtrarAtletas'
import { CAMPO, BOTON_SEC, TARJETA } from '../lib/estilos'

export default function CopiarMenuAAtleta({ atletaOrigenId, onElegir, onCerrar }) {
  const [atletas, setAtletas] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    let cancelado = false
    supabase
      .from('profiles')
      .select('id, nombre_completo, email, activo')
      .eq('rol', 'client')
      .order('nombre_completo')
      .limit(200)
      .then(({ data, error: errorBD }) => {
        if (cancelado) return
        if (errorBD) setError('No se pudo cargar la lista de atletas.')
        else setAtletas(data.filter((a) => a.id !== atletaOrigenId && a.activo !== false))
        setCargando(false)
      })
    return () => { cancelado = true }
  }, [atletaOrigenId])

  const visibles = filtrarAtletasPorNombre(atletas, busqueda)

  return (
    <div className={`${TARJETA} flex flex-col gap-2`}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">Copiar el borrador a otro atleta</p>
        <button type="button" onClick={onCerrar} className="min-h-11 px-2 text-sm font-semibold text-suave">Cerrar</button>
      </div>
      <p className="text-sm text-suave">
        Se copia lo que ves ahora en pantalla (incluso lo no guardado). El otro atleta no ve nada y su menú actual
        no cambia: allí queda como borrador y solo se reemplaza si pulsas «Guardar comidas» en su ficha.
      </p>

      {cargando && <p className="text-suave">Cargando atletas...</p>}
      {error && <p role="alert" className="text-alerta">{error}</p>}
      {!cargando && !error && atletas.length === 0 && <p className="text-suave">No hay otros atletas con acceso activo.</p>}

      {!cargando && !error && atletas.length > 0 && (
        <>
          <label htmlFor="copiar-menu-buscar" className="text-sm text-suave">Buscar atleta por nombre</label>
          <input id="copiar-menu-buscar" type="search" value={busqueda} autoComplete="off"
            onChange={(e) => setBusqueda(e.target.value)} placeholder="Ej: Juan" className={CAMPO} />
          {visibles.length === 0 && <p className="text-suave">Ningún atleta coincide con «{busqueda.trim()}».</p>}
          <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto">
            {visibles.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => onElegir(a)} className={`${BOTON_SEC} w-full text-left`}>
                  {a.nombre_completo || 'Sin nombre'}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
