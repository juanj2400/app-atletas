// =====================================================================
// ArmarComidas — dos formas de pedirle a la app que proponga desayuno, almuerzo y cena (un plato por comida;
// lógica en lib/armarComidas.js):
//   1. «Con mi lista»: el entrenador elige una LISTA de alimentos del catálogo.
//   2. «Por cantidades»: dice cuántos alimentos de cada grupo quiere y la app los escoge (ArmarPorCantidades.jsx).
// Las dos terminan en el mismo motor y en el mismo borrador.
//
// Lo propuesto NO se guarda: se carga como borrador en «Comidas del día» (el padre lo recibe por
// `onAplicar`), donde el entrenador revisa, cambia alimentos, ajusta gramos y recién entonces pulsa
// «Guardar comidas». Los objetivos salen del Plan nutricional vigente (no se escriben aquí).
// =====================================================================
import { useState } from 'react'
import { armarComidas, MAX_ALIMENTOS_LISTA } from '../lib/armarComidas'
import { objetivoDePlan } from '../lib/dieta'
import { textoEstado } from '../lib/alimentos'
import { BOTON, BOTON_SEC, TARJETA, claseToggle } from '../lib/estilos'
import BuscadorAlimentos from './BuscadorAlimentos'
import ArmarPorCantidades from './ArmarPorCantidades'
import Plegable from '../components/Plegable'

export default function ArmarComidas({ plan, cargandoPlan, hayComidas, paso, onAplicar }) {
  const [modo, setModo] = useState('lista') // 'lista' | 'cantidades'
  const [lista, setLista] = useState([]) // alimentos elegidos (filas de `foods`)
  const [buscando, setBuscando] = useState(false)
  const [error, setError] = useState('')
  const [resultado, setResultado] = useState(null) // { avisos } de la última propuesta

  const sinPlan = !cargandoPlan && !objetivoDePlan(plan)
  const lleno = lista.length >= MAX_ALIMENTOS_LISTA

  function agregar(alimento) {
    setError('')
    setResultado(null)
    setLista((actual) => (
      actual.some((a) => a.id === alimento.id) || actual.length >= MAX_ALIMENTOS_LISTA ? actual : [...actual, alimento]
    ))
  }

  function quitar(id) {
    setResultado(null)
    setLista((actual) => actual.filter((a) => a.id !== id))
  }

  function cambiarModo(nuevo) {
    setModo(nuevo)
    setError('')
    setResultado(null)
  }

  // Las dos formas llaman aquí con SU lista de alimentos: mismo motor, mismo aviso de reemplazo y mismo borrador.
  function generarCon(alimentos) {
    setError('')
    const r = armarComidas({ alimentos, plan, paso })
    if (r.error) {
      setResultado(null)
      return setError(r.error)
    }
    if (hayComidas && !window.confirm(
      `Vas a REEMPLAZAR las comidas del borrador actual por la propuesta (desayuno, almuerzo y cena). `
      + 'No se guarda nada hasta que pulses «Guardar comidas»; si no te gusta, usa «Descartar cambios». ¿Continuar?',
    )) return
    onAplicar(r)
    setResultado({ avisos: r.avisos })
  }

  return (
    <Plegable titulo="Armar comidas automáticamente" resumen={modo === 'lista' && lista.length > 0 ? `${lista.length} alimentos en tu lista` : 'Propone desayuno, almuerzo y cena'}>
      <div className="flex flex-col gap-3">
        <div role="group" aria-label="Forma de armar las comidas" className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={modo === 'lista'} onClick={() => cambiarModo('lista')} className={claseToggle(modo === 'lista')}>Con mi lista</button>
          <button type="button" aria-pressed={modo === 'cantidades'} onClick={() => cambiarModo('cantidades')} className={claseToggle(modo === 'cantidades')}>Por cantidades</button>
        </div>

        {sinPlan && (
          <p role="status" className="text-sm text-alerta">
            Este atleta aún no tiene un Plan nutricional con calorías y macros. Guárdalo primero (arriba): de ahí salen los
            objetivos del día.
          </p>
        )}

        {modo === 'cantidades' && <ArmarPorCantidades cargandoPlan={cargandoPlan} sinPlan={sinPlan} onGenerar={generarCon} />}

        {modo === 'lista' && (<>
        <p className="text-sm text-suave">
          Elige los alimentos que quieres usar y la app arma el desayuno, el almuerzo y la cena. Cuida que cada alimento vaya en la comida que le corresponde (la avena en el desayuno,
          las lentejas en el almuerzo...) y no mezcla combinaciones raras. Usa las calorías y los macros del Plan
          nutricional y se reparten entre las 3 comidas (el almuerzo lleva un poco más). El menú se arma con el objetivo
          completo del plan (día de entreno o trabajo); si en el plan configuraste una reducción para los días libres, esa
          rebaja solo cambia el objetivo que ve el atleta ese día. Es una propuesta: la revisas y la ajustas antes de guardar.
        </p>

        {lista.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Alimentos de tu lista">
            {lista.map((a) => (
              <li key={a.id} className="flex items-center gap-2 rounded-full border border-borde bg-hundido py-1 pl-3 pr-1 text-sm">
                <span>{a.nombre} <span className="text-enlace">· {textoEstado(a.estado)}</span></span>
                <button type="button" onClick={() => quitar(a.id)} aria-label={`Quitar ${a.nombre} de la lista`}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-suave hover:text-alerta">×</button>
              </li>
            ))}
          </ul>
        )}

        {buscando ? (
          <BuscadorAlimentos
            titulo="Agregar a mi lista"
            textoBoton={'Agregar'}
            onElegir={agregar}
            onCerrar={() => setBuscando(false)}
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setBuscando(true)} disabled={lleno} className={BOTON_SEC}>+ Agregar alimento</button>
            {lista.length > 0 && (
              <button type="button" onClick={() => { setLista([]); setResultado(null) }} className={BOTON_SEC}>Vaciar lista</button>
            )}
          </div>
        )}
        {lleno && <p className="text-xs text-suave">Llegaste al máximo de {MAX_ALIMENTOS_LISTA} alimentos en la lista.</p>}
        {lista.length > 0 && lista.length < 6 && (
          <p className="text-xs text-suave">
            Con pocos alimentos los platos se parecerán. Lo ideal: 3 o más proteínas, 2 o más bases de carbohidrato
            (arroz, papa, pan, arepa, avena), 1 o 2 verduras, una fruta y una grasa (aguacate o aceite).
          </p>
        )}

        <button type="button" onClick={() => generarCon(lista)} disabled={lista.length === 0 || cargandoPlan || sinPlan} className={BOTON}>
          Generar propuesta
        </button>
        </>)}
        {error && <p role="alert" className="text-sm text-alerta">{error}</p>}

        {resultado && (
          <div role="status" className={`${TARJETA} flex flex-col gap-2 bg-hundido`}>
            <p className="text-sm">
              Propuesta cargada abajo como borrador. <strong>Aún no está guardada</strong>: revisa cada opción, cambia
              lo que no te convenza y pulsa «Guardar comidas».
            </p>
            {resultado.avisos.length > 0 && (
              <>
                <p className="text-sm font-semibold text-alerta">A tener en cuenta</p>
                <ul className="list-disc pl-5 text-sm text-alerta">
                  {resultado.avisos.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </Plegable>
  )
}
