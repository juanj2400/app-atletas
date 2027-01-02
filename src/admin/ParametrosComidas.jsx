// =====================================================================
// ParametrosComidas — parámetros del generador de comidas (lógica en lib/parametrosComidas.js).
// No se guardan en la base: valen mientras la pantalla esté abierta.
// =====================================================================
import { useState } from 'react'
import { REPARTOS } from '../lib/armarComidas'
import { RESTRICCIONES } from '../lib/parametrosComidas'
import { BOTON_SEC, CAMPO, claseToggle } from '../lib/estilos'
import BuscadorAlimentos from './BuscadorAlimentos'

const MAX_OBLIGATORIOS = 10

function ListaElegidos({ titulo, alimentos, onQuitar, onAgregar, lleno = false }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-semibold">{titulo}</p>
      {alimentos.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label={titulo}>
          {alimentos.map((a) => (
            <li key={a.id} className="flex items-center gap-2 rounded-full border border-borde bg-hundido py-1 pl-3 pr-1 text-sm">
              <span>{a.nombre}</span>
              <button type="button" onClick={() => onQuitar(a.id)} aria-label={`Quitar ${a.nombre}`}
                className="flex h-11 w-11 items-center justify-center rounded-full text-suave hover:text-alerta">×</button>
            </li>
          ))}
        </ul>
      )}
      <div><button type="button" onClick={onAgregar} disabled={lleno} className={BOTON_SEC}>+ Elegir alimento</button></div>
    </div>
  )
}

export default function ParametrosComidas({ parametros, onCambiar, sinComidas = false }) {
  const [buscando, setBuscando] = useState(null) // 'obligatorios' | 'prohibidos' | null
  const poner = (campo, valor) => onCambiar({ ...parametros, [campo]: valor })

  // Un alimento no puede estar a la vez en las dos listas.
  function elegir(alimento) {
    const otra = buscando === 'obligatorios' ? 'prohibidos' : 'obligatorios'
    const actual = parametros[buscando]
    if (actual.some((a) => a.id === alimento.id) || (buscando === 'obligatorios' && actual.length >= MAX_OBLIGATORIOS)) return
    onCambiar({ ...parametros, [buscando]: [...actual, alimento], [otra]: parametros[otra].filter((a) => a.id !== alimento.id) })
  }

  const alternar = (clave) => poner('restricciones', parametros.restricciones.includes(clave)
    ? parametros.restricciones.filter((r) => r !== clave)
    : [...parametros.restricciones, clave])
  const quitar = (campo) => (id) => poner(campo, parametros[campo].filter((a) => a.id !== id))

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-borde p-3">
      {!sinComidas && <div>
        <label htmlFor="pc-comidas" className="text-sm font-semibold">Comidas al día</label>
        <select id="pc-comidas" value={parametros.numComidas} onChange={(e) => poner('numComidas', Number(e.target.value))} className={CAMPO}>
          {Object.entries(REPARTOS).map(([n, comidas]) => (
            <option key={n} value={n}>{n}: {comidas.map((c) => c.nombre.toLowerCase()).join(', ')}</option>
          ))}
        </select>
      </div>}

      <ListaElegidos titulo="Usar sí o sí" alimentos={parametros.obligatorios} onQuitar={quitar('obligatorios')}
        onAgregar={() => setBuscando('obligatorios')} lleno={parametros.obligatorios.length >= MAX_OBLIGATORIOS} />
      <ListaElegidos titulo="No usar" alimentos={parametros.prohibidos} onQuitar={quitar('prohibidos')}
        onAgregar={() => setBuscando('prohibidos')} />
      {buscando && (
        <BuscadorAlimentos titulo={buscando === 'obligatorios' ? 'Usar sí o sí' : 'No usar'} textoBoton="Agregar"
          onElegir={elegir} onCerrar={() => setBuscando(null)} />
      )}

      <div>
        <label htmlFor="pc-palabras" className="text-sm text-suave">Palabras a evitar (separadas por comas)</label>
        <input id="pc-palabras" value={parametros.palabras} onChange={(e) => poner('palabras', e.target.value)}
          placeholder="Ej: lenteja, brócoli" className={CAMPO} />
      </div>

      <div role="group" aria-label="Restricciones" className="flex flex-wrap gap-2">
        {RESTRICCIONES.map((r) => (
          <button key={r.clave} type="button" aria-pressed={parametros.restricciones.includes(r.clave)} onClick={() => alternar(r.clave)}
            className={`${claseToggle(parametros.restricciones.includes(r.clave))} px-3`}>{r.etiqueta}</button>
        ))}
      </div>
      <p className="text-xs text-suave">Las restricciones se deducen del nombre del alimento. Si hay alergias, revisa la propuesta alimento por alimento.</p>
    </div>
  )
}
