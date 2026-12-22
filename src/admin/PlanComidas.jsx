// =====================================================================
// PlanComidas — el entrenador arma las COMIDAS DEL DÍA de UN atleta (creador de dieta).
//
// Cada comida (desayuno, almuerzo, cena, snacks...) lleva sus alimentos con la cantidad exacta.
// Los alimentos pueden ser:
//   - del CATÁLOGO (/admin/alimentos): llevan estado (crudo/cocido), se miden en gramos y traen
//     macros. Sus gramos se calculan SOLOS (lib/dieta.js, sin IA) para cumplir el objetivo del
//     PLAN NUTRICIONAL vigente, que es la única referencia (no hay calculadora independiente).
//     Si el entrenador escribe los gramos de un alimento, queda "fijado" y el resto se ajusta.
//   - MANUALES (como antes): nombre libre y cualquier unidad, sin macros.
// El atleta lo ve en su pestaña Nutrición.
//
// Cómo funciona el guardado:
//   - Se EDITA un borrador en pantalla (estado local) y se guarda TODO junto con el botón
//     "Guardar comidas": la función de la base de datos `set_meal_plan` (migraciones 23 y 25)
//     reemplaza el menú completo en una sola operación (todo o nada) y guarda un SNAPSHOT de
//     los macros por 100 g y de los macros asignados a los gramos exactos.
//   - Al abrir NO se modifica el menú guardado (solo se avisa si se desvía del plan). Con el ajuste
//     automático activo, cada cambio estructural o del plan reajusta los gramos en el borrador;
//     nada se guarda hasta pulsar "Guardar comidas".
//   - Antes de enviar se valida en la pantalla (lib/comidas.js); la base de datos valida otra vez.
//   - COPIAR A OTRO ATLETA: el borrador en pantalla se puede copiar a la ficha de otro atleta (bandeja
//     temporal, lib/borradorMenuCopiado.js). Allí se abre como borrador SIN GUARDAR y es independiente:
//     el menú vigente de ese atleta solo se reemplaza si el entrenador pulsa "Guardar comidas" en su ficha.
// =====================================================================
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { cargarComidas } from '../lib/cargarComidas'
import { buscarVariante } from '../lib/buscarAlimentos'
import {
  COMIDAS_SUGERIDAS, MAX_ALIMENTOS, MAX_COMIDAS, UNIDADES,
  aBorrador, aPayload, alimentoNuevo, aplicarAlimentoCatalogo, comidaNueva, conClavesNuevas,
  filaDeCatalogo, huellaBorrador, moverComida, resumenComidas,
  ultimaActualizacion, validarComidas,
} from '../lib/comidas'
import { gramosEquivalentes } from '../lib/reemplazos'
import {
  MACROS, ajustarAlPlan, esDeCatalogo, macrosDeFila,
  objetivoDePlan, rolDeFila, totalesComida, totalesLista,
} from '../lib/dieta'
import { usePlanVigente } from '../lib/usePlanVigente'
import { TEXTO_MACRO, textoEstado } from '../lib/alimentos'
import { fechaCortaDeTimestamp } from '../lib/records'
import { CAMPO, BOTON, BOTON_SEC, TARJETA } from '../lib/estilos'
import BuscadorAlimentos from './BuscadorAlimentos'
import ObjetivoDieta from './ObjetivoDieta'
import Plegable from '../components/Plegable'
import ReemplazosAtleta from './ReemplazosAtleta'
import ArmarComidas from './ArmarComidas'
import CopiarMenuAAtleta from './CopiarMenuAAtleta'
import { borrarBorradorCopiado, guardarBorradorCopiado, leerBorradorCopiado } from '../lib/borradorMenuCopiado'

const numero = (n) => Number(n).toLocaleString('es-CO', { maximumFractionDigits: 1 })

// Un alimento dentro de una comida. Si es del catálogo: nombre fijo + estado, gramos, rol,
// "fijar gramos", macros en vivo y botones de intercambio. Si es manual: como siempre.
function FilaAlimento({ alimento: a, numero: n, nombreComida, onCambiar, onQuitar, onIntercambiar }) {
  const [buscando, setBuscando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [cambiandoEstado, setCambiandoEstado] = useState(false)
  const catalogo = esDeCatalogo(a)
  const macros = macrosDeFila(a)
  const rol = rolDeFila(a)
  const otroEstado = a.estado === 'crudo' ? 'cocido' : a.estado === 'cocido' ? 'crudo' : null

  async function pasarAOtroEstado() {
    setAviso('')
    setCambiandoEstado(true)
    const { alimento, error } = await buscarVariante(a.alimento, otroEstado)
    setCambiandoEstado(false)
    if (error) return setAviso(error)
    if (!alimento) return setAviso(`No hay «${a.alimento}» en estado ${otroEstado} en el catálogo. Agrégalo en el catálogo o usa «Cambiar alimento».`)
    // Si los gramos están fijados, se convierten para mantener las MISMAS calorías (p. ej. 100 g de arroz crudo
    // ≈ 281 g cocido). Si no están fijados, el ajuste automático al plan los recalcula solo.
    let cantidad
    if (a.fijo && macros) {
      const r = gramosEquivalentes({ aporteOriginal: macros, nuevo: alimento, criterio: 'calorias' })
      if (!r.error) cantidad = String(r.gramos).replace('.', ',')
      else setAviso(`${r.error} Se dejaron los mismos gramos: revísalos.`)
    }
    onIntercambiar(alimento, cantidad)
  }

  // Compacto: nombre + cantidad y macros. Solo un alimento manual vacío (recién agregado) nace abierto.
  const titulo = catalogo
    ? `${a.alimento} · ${textoEstado(a.estado)}`
    : (a.alimento.trim() || `Alimento ${n} (sin nombre)`)
  const resumen = catalogo
    ? `${a.cantidad.trim() || 0} g · ${numero(macros.calorias)} kcal · P ${numero(macros.proteina)} · C ${numero(macros.carbohidratos)} · G ${numero(macros.grasas)}${a.fijo ? ' · fijado' : ''}`
    : `${a.cantidad.trim() ? `${a.cantidad} ${a.unidad}` : 'Sin cantidad'} · manual`

  return (
    <div className="rounded-xl bg-hundido p-3">
     <Plegable
      titulo={titulo}
      resumen={resumen}
      abiertoInicial={!catalogo && a.alimento.trim() === ''}
      acciones={(
        <button
          type="button"
          onClick={onQuitar}
          aria-label={`Quitar el alimento ${n} de ${nombreComida || 'la comida'}`}
          className="min-h-11 px-2 text-sm font-semibold text-alerta"
        >
          Quitar
        </button>
      )}
     >
      {catalogo ? (
        <div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setBuscando((b) => !b)} className={BOTON_SEC}>Cambiar alimento</button>
            {otroEstado && (
              <button type="button" onClick={pasarAOtroEstado} disabled={cambiandoEstado} className={BOTON_SEC}>
                {cambiandoEstado ? 'Buscando...' : `Pasar a ${otroEstado}`}
              </button>
            )}
          </div>
          {aviso && <p role="alert" className="mt-1 text-sm text-alerta">{aviso}</p>}
          {buscando && (
            <div className="mt-2">
              <BuscadorAlimentos
                titulo="Cambiar por otro alimento"
                textoBoton="Usar este"
                onCerrar={() => setBuscando(false)}
                onElegir={(alimento) => { onIntercambiar(alimento); setBuscando(false) }}
              />
            </div>
          )}
        </div>
      ) : (
        <div>
          <label htmlFor={`${a.clave}-alimento`} className="text-xs text-suave">Alimento</label>
          <input id={`${a.clave}-alimento`} value={a.alimento} maxLength={80}
            onChange={(e) => onCambiar('alimento', e.target.value)}
            placeholder="Ej: Arroz blanco cocido" className={CAMPO} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor={`${a.clave}-cantidad`} className="text-xs text-suave">{catalogo ? 'Gramos' : 'Cantidad'}</label>
          <input id={`${a.clave}-cantidad`} inputMode="decimal" value={a.cantidad}
            onChange={(e) => onCambiar('cantidad', e.target.value)}
            placeholder="Ej: 150" className={CAMPO} />
        </div>
        <div>
          <label htmlFor={`${a.clave}-unidad`} className="text-xs text-suave">Unidad</label>
          {catalogo ? (
            // Los macros del catálogo son por 100 g: la unidad no se puede cambiar.
            <p id={`${a.clave}-unidad`} className="flex min-h-11 items-center px-1 text-sm text-suave">Gramos (g)</p>
          ) : (
            <select id={`${a.clave}-unidad`} value={a.unidad}
              onChange={(e) => onCambiar('unidad', e.target.value)} className={CAMPO}>
              {UNIDADES.map((u) => <option key={u.valor} value={u.valor}>{u.etiqueta}</option>)}
            </select>
          )}
        </div>
      </div>

      {catalogo && (
        <>
          {/* Macros de estos gramos, en vivo */}
          <p className="text-sm">
            <span className="font-bold">{numero(macros.calorias)} kcal</span>
            <span className="text-suave"> · P {numero(macros.proteina)} · C {numero(macros.carbohidratos)} · G {numero(macros.grasas)} g</span>
          </p>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor={`${a.clave}-rol`} className="text-xs text-suave">Cubre (para el cálculo)</label>
              <select id={`${a.clave}-rol`} value={a.rol} onChange={(e) => onCambiar('rol', e.target.value)} className={CAMPO}>
                <option value="">Auto ({rol ? TEXTO_MACRO[rol] : 'sin macros'})</option>
                {MACROS.map((m) => <option key={m.clave} value={m.clave}>{m.etiqueta}</option>)}
              </select>
            </div>
            <label className="flex min-h-11 items-end gap-2 pb-3 text-sm">
              <input type="checkbox" checked={a.fijo} onChange={(e) => onCambiar('fijo', e.target.checked)} />
              Fijar gramos
            </label>
          </div>
          <p className="text-xs text-suave">
            {a.fijo
              ? 'Gramos fijados: el ajuste automático no los cambia y calcula el resto alrededor.'
              : 'Los gramos los calcula el plan nutricional. Si los escribes tú, quedan fijados.'}
          </p>
        </>
      )}

      <div>
        <label htmlFor={`${a.clave}-nota`} className="text-xs text-suave">Nota (opcional)</label>
        <input id={`${a.clave}-nota`} value={a.nota} maxLength={120}
          onChange={(e) => onCambiar('nota', e.target.value)}
          placeholder="Ej: sin sal, a la plancha" className={CAMPO} />
      </div>
     </Plegable>
    </div>
  )
}

// Fila sin nada escrito (recién agregada): sirve para decidir qué bloques nacen abiertos.
const filaVacia = (a) => !a.base && a.alimento.trim() === '' && a.cantidad.trim() === '' && a.nota.trim() === ''

// Los alimentos de UNA comida (desde la migración 41 cada comida tiene una sola opción; el atleta cambia
// alimentos puntualmente desde su vista): sus filas, su total y los botones para agregar más.
function AlimentosDeComida({
  comida, nombreComida, onAgregarAlimento, onAgregarDelCatalogo, onCambiarAlimento, onQuitarAlimento, onIntercambiarAlimento,
}) {
  const [buscando, setBuscando] = useState(false)
  const alimentos = comida.alimentos
  const totales = totalesLista(alimentos)
  const lleno = alimentos.length >= MAX_ALIMENTOS
  const hayAlimentos = alimentos.some((a) => !filaVacia(a))

  return (
    <div className="flex flex-col gap-2">
      {alimentos.length === 0 && <p className="text-sm text-suave">Esta comida aún no tiene alimentos.</p>}
      {alimentos.map((a, j) => (
        <FilaAlimento
          key={a.clave}
          alimento={a}
          numero={j + 1}
          nombreComida={nombreComida}
          onCambiar={(campo, valor) => onCambiarAlimento(a.clave, campo, valor)}
          onQuitar={() => onQuitarAlimento(a.clave)}
          onIntercambiar={(alimento, cantidad) => onIntercambiarAlimento(a.clave, alimento, cantidad)}
        />
      ))}

      {hayAlimentos && (
        <p className="rounded-xl bg-hundido p-3 text-sm">
          <span className="font-semibold">Total de la comida: </span>
          <span className="font-bold">{numero(totales.calorias)} kcal</span>
          <span className="text-suave"> · P {numero(totales.proteina)} · C {numero(totales.carbohidratos)} · G {numero(totales.grasas)} g</span>
          {totales.sinMacros > 0 && (
            <span className="block text-xs text-suave">
              {totales.sinMacros} {totales.sinMacros === 1 ? 'alimento manual no suma' : 'alimentos manuales no suman'}.
            </span>
          )}
        </p>
      )}

      {buscando && (
        <BuscadorAlimentos
          titulo="Agregar del catálogo"
          textoBoton="Agregar"
          onCerrar={() => setBuscando(false)}
          // El buscador queda abierto para sumar varios alimentos seguidos
          onElegir={(alimento) => onAgregarDelCatalogo(alimento)}
        />
      )}

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setBuscando((b) => !b)} disabled={lleno} className={BOTON_SEC}>+ Del catálogo</button>
        <button type="button" onClick={onAgregarAlimento} disabled={lleno} className={BOTON_SEC}>+ Manual</button>
      </div>
    </div>
  )
}

// Una comida: nombre, orden (subir/bajar), sus alimentos y acciones.
function TarjetaComida({
  comida, indice, total, onCambiar, onMover, onQuitar,
  onAgregarAlimento, onAgregarDelCatalogo, onCambiarAlimento, onQuitarAlimento, onIntercambiarAlimento,
}) {
  const nombre = comida.nombre.trim()
  const totales = totalesComida(comida)
  // Compacta por defecto (nombre + total). Una comida recién agregada (sin nada escrito) nace abierta.
  const nueva = nombre === '' || comida.alimentos.every(filaVacia)
  const resumen = comida.alimentos.length === 0
    ? 'Sin alimentos'
    : `${comida.alimentos.length} ${comida.alimentos.length === 1 ? 'alimento' : 'alimentos'} · ${numero(totales.calorias)} kcal · P ${numero(totales.proteina)} · C ${numero(totales.carbohidratos)} · G ${numero(totales.grasas)} g`
  return (
    <div className={TARJETA}>
     {/* Subir/bajar quedan en el encabezado: se puede reordenar sin abrir cada comida. */}
     <Plegable
      titulo={nombre || `Comida ${indice + 1} (sin nombre)`}
      resumen={resumen}
      abiertoInicial={nueva}
      etiquetaAbrir="Abrir"
      acciones={(
        <>
          <button type="button" onClick={() => onMover(-1)} disabled={indice === 0}
            aria-label={`Subir ${nombre || `la comida ${indice + 1}`}`}
            className="min-h-11 min-w-11 rounded-xl border border-borde font-semibold disabled:opacity-40">↑</button>
          <button type="button" onClick={() => onMover(1)} disabled={indice === total - 1}
            aria-label={`Bajar ${nombre || `la comida ${indice + 1}`}`}
            className="min-h-11 min-w-11 rounded-xl border border-borde font-semibold disabled:opacity-40">↓</button>
        </>
      )}
     >
      <div>
        <label htmlFor={`${comida.clave}-nombre`} className="text-xs text-suave">
          Comida {indice + 1} · nombre
        </label>
        <input id={`${comida.clave}-nombre`} value={comida.nombre} maxLength={40}
          onChange={(e) => onCambiar('nombre', e.target.value)}
          placeholder="Ej: Desayuno" className={CAMPO} />
      </div>

      <div>
        <label htmlFor={`${comida.clave}-notas`} className="text-xs text-suave">Notas de la comida (opcional)</label>
        <input id={`${comida.clave}-notas`} value={comida.notas} maxLength={200}
          onChange={(e) => onCambiar('notas', e.target.value)}
          placeholder="Ej: 1 hora antes de entrenar" className={CAMPO} />
      </div>

      <AlimentosDeComida
        comida={comida}
        nombreComida={nombre || `la comida ${indice + 1}`}
        onAgregarAlimento={onAgregarAlimento}
        onAgregarDelCatalogo={onAgregarDelCatalogo}
        onCambiarAlimento={onCambiarAlimento}
        onQuitarAlimento={onQuitarAlimento}
        onIntercambiarAlimento={onIntercambiarAlimento}
      />

      <div className="flex justify-end">
        <button type="button" onClick={onQuitar} className={`${BOTON_SEC} text-alerta`}>
          Quitar comida
        </button>
      </div>
     </Plegable>
    </div>
  )
}

// Modo dieta base (migración 75, `modoBase`): sin atleta. `base` = { comidas } guardadas, `planReferencia` = objetivo con
// el que se calculan los gramos y `onGuardarBase(borrador)` -> { error? } guarda en `meal_templates` (no usa set_meal_plan).
export default function PlanComidas({ atletaId, nombreAtleta = '', versionPlan = 0, onCambiosSinGuardar, modoBase = false, base = null, planReferencia = null, onGuardarBase }) {
  const [borrador, setBorrador] = useState([])
  const [huellaGuardada, setHuellaGuardada] = useState(huellaBorrador([]))
  const [actualizado, setActualizado] = useState(null)
  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState('')
  const [version, setVersion] = useState(0)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState(null)
  const [auto, setAuto] = useState(true)
  const [paso, setPaso] = useState(1)
  const [avisos, setAvisos] = useState([])
  const [copiadoDe, setCopiadoDe] = useState(null) // nombre del atleta de origen si el borrador es una copia sin guardar
  const [copiando, setCopiando] = useState(false) // panel «Copiar a otro atleta» abierto
  const [copiadoA, setCopiadoA] = useState(null)   // { id, nombre } del último destino, para ofrecer abrirlo
  const navigate = useNavigate()
  const [plantillaOrigen, setPlantillaOrigen] = useState(null) // id de la dieta base de la que viene el borrador copiado
  const [pendienteAjuste, setPendienteAjuste] = useState(false) // recalcular con el plan de este atleta al terminar de cargar
  const [nombreBase, setNombreBase] = useState('')              // «Guardar como dieta base»
  const vigente = usePlanVigente(atletaId, versionPlan, modoBase)
  const plan = modoBase ? planReferencia : vigente.plan
  const cargandoPlan = vigente.cargando
  const errorPlan = vigente.error

  useEffect(() => {
    if (modoBase) {
      const inicial = base?.comidas ? conClavesNuevas(base.comidas) : []
      setBorrador(inicial)
      setHuellaGuardada(huellaBorrador(inicial))
      setErrorCarga('')
      setCargando(false)
      return
    }
    let cancelado = false
    cargarComidas(atletaId).then(({ comidas, error }) => {
      if (cancelado) return
      if (error) setErrorCarga(error)
      else {
        const inicial = aBorrador(comidas)
        // ¿Hay un borrador copiado de otro atleta esperando aquí? Entra como borrador SIN GUARDAR; lo guardado
        // (huellaGuardada) sigue siendo el menú vigente, así que `sucio` queda activo y nada cambia en la base.
        const copia = leerBorradorCopiado(atletaId)
        const hayCopiaUtil = copia && huellaBorrador(copia.borrador) !== huellaBorrador(inicial)
        if (copia && !hayCopiaUtil) borrarBorradorCopiado(atletaId) // idéntica a lo guardado: no hay nada que revisar
        setBorrador(hayCopiaUtil ? copia.borrador : inicial)
        setCopiadoDe(hayCopiaUtil ? copia.origenNombre : null)
        setPlantillaOrigen(hayCopiaUtil ? copia.plantillaId : null)
        setPendienteAjuste(Boolean(hayCopiaUtil && copia.ajustar))
        setHuellaGuardada(huellaBorrador(inicial))
        setActualizado(ultimaActualizacion(comidas))
        setErrorCarga('')
        setAvisos([])
      }
      setCargando(false)
    })
    return () => { cancelado = true }
  }, [atletaId, version, modoBase]) // eslint-disable-line react-hooks/exhaustive-deps -- `base` solo se lee al montar

  // ¿Hay cambios sin guardar? Se compara el contenido con el del último guardado (así, si
  // el entrenador deshace un cambio a mano, el aviso desaparece solo).
  const sucio = huellaBorrador(borrador) !== huellaGuardada

  // Avisa a la ficha (para que pregunte antes de cambiar de pestaña) y al navegador (cerrar o
  // recargar la página). Al desmontarse, se limpia el aviso.
  useEffect(() => {
    onCambiosSinGuardar?.(sucio)
    return () => onCambiosSinGuardar?.(false)
  }, [sucio, onCambiosSinGuardar])

  useEffect(() => {
    if (!sucio) return
    const avisar = (evento) => { evento.preventDefault(); evento.returnValue = '' }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [sucio])

  // Todo cambio al borrador pasa por `aplicar`: recibe el borrador NUEVO ya construido (copia, nunca
  // se muta). Si `reajustar` es true, los gramos de los alimentos no fijados se recalculan con el
  // plan nutricional vigente antes de guardarlo en pantalla.
  function aplicar(nuevo, reajustar, pasoUsado = paso) {
    setMensaje(null)
    if (!reajustar) return setBorrador(nuevo)
    const r = ajustarAlPlan({ comidas: nuevo, plan, paso: pasoUsado })
    setBorrador(r.comidas)
    setAvisos(r.avisos)
  }
  // Cambio de texto (nombre, notas, orden): no toca los gramos.
  const cambiar = (nuevo) => aplicar(nuevo, false)
  // Cambio que afecta al reparto (alimentos, roles, pesos): reajusta si el ajuste automático está activo.
  const cambiarYAjustar = (nuevo) => aplicar(nuevo, auto)

  // Si el plan nutricional cambia (el entrenador lo guardó arriba), las comidas se reajustan solas.
  // La primera lectura NO cuenta: abrir la ficha nunca modifica el menú guardado.
  const objetivoPlan = objetivoDePlan(plan)
  const claveObjetivo = objetivoPlan ? JSON.stringify(objetivoPlan) : ''
  const claveAnterior = useRef(null)
  useEffect(() => { claveAnterior.current = null }, [atletaId])
  useEffect(() => {
    if (cargandoPlan) return
    if (claveAnterior.current === null) { claveAnterior.current = claveObjetivo; return }
    if (claveAnterior.current === claveObjetivo) return
    claveAnterior.current = claveObjetivo
    if (auto && claveObjetivo && !cargando && !errorCarga) aplicar(borrador, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo debe reaccionar a un cambio del plan
  }, [claveObjetivo, cargandoPlan])

  const agregarComida = (nombre) =>
    // Empieza con una fila de alimento vacía para que escribir sea inmediato.
    cambiar([...borrador, { ...comidaNueva(nombre), alimentos: [alimentoNuevo()] }])

  const cambiarComida = (clave, campo, valor) =>
    cambiar(borrador.map((c) => (c.clave === clave ? { ...c, [campo]: valor } : c)))

  const cambiarPesoComida = (clave, valor) =>
    cambiarYAjustar(borrador.map((c) => (c.clave === clave ? { ...c, peso: valor } : c)))

  const quitarComida = (comida) => {
    if (comida.alimentos.length > 0 && !window.confirm(`¿Quitar «${comida.nombre.trim() || 'esta comida'}» con sus alimentos? (Se aplica al guardar.)`)) return
    cambiarYAjustar(borrador.filter((c) => c.clave !== comida.clave))
  }

  // Cambia la lista de alimentos de UNA comida. `fn` recibe la lista actual y devuelve la nueva (sin mutar).
  // Si `reajustar`, se recalculan los gramos con el Plan nutricional.
  const modificarAlimentos = (claveComida, fn, reajustar) => {
    const nuevo = borrador.map((c) => (c.clave !== claveComida ? c : { ...c, alimentos: fn(c.alimentos) }))
    return reajustar ? cambiarYAjustar(nuevo) : cambiar(nuevo)
  }

  // La unidad del alimento anterior se repite: suele ser la misma (gramos, gramos...).
  const agregarAlimento = (claveComida) =>
    modificarAlimentos(claveComida, (lista) => (
      lista.length >= MAX_ALIMENTOS ? lista : [...lista, alimentoNuevo(lista.at(-1)?.unidad)]
    ), false)

  // Agrega un alimento del catálogo; sus gramos los calcula el plan (si hay ajuste automático).
  // Si la comida solo tiene la fila vacía inicial, la reemplaza en vez de dejarla sobrando.
  const agregarDelCatalogo = (claveComida, alimento) =>
    modificarAlimentos(claveComida, (lista) => {
      const base = lista.length === 1 && filaVacia(lista[0]) ? [] : lista
      return base.length >= MAX_ALIMENTOS ? lista : [...base, filaDeCatalogo(alimento)]
    }, true)

  // INTERCAMBIO: la misma fila pasa a otro alimento del catálogo; los gramos se recalculan
  // (el alimento nuevo tiene otros macros), salvo que la fila esté fijada. `cantidad` (texto) solo llega
  // al pasar de crudo a cocido con la fila fijada: son los gramos equivalentes en calorías.
  const intercambiarAlimento = (claveComida, claveAlimento, alimento, cantidad) =>
    modificarAlimentos(claveComida, (lista) => (
      lista.map((a) => {
        if (a.clave !== claveAlimento) return a
        const nueva = aplicarAlimentoCatalogo(a, alimento)
        return cantidad === undefined ? nueva : { ...nueva, cantidad }
      })
    ), true)

  const cambiarAlimento = (claveComida, claveAlimento, campo, valor) => {
    // Rol y fijo cambian el reparto; los gramos escritos también (los demás se reajustan).
    const afectaReparto = campo === 'rol' || campo === 'fijo' || campo === 'cantidad'
    modificarAlimentos(claveComida, (lista) => lista.map((a) => {
      if (a.clave !== claveAlimento) return a
      // Escribir los gramos de un alimento del catálogo lo FIJA: el resto se ajusta a su alrededor.
      if (campo === 'cantidad' && esDeCatalogo(a)) return { ...a, cantidad: valor, fijo: true }
      return { ...a, [campo]: valor }
    }), afectaReparto)
  }

  const quitarAlimento = (claveComida, claveAlimento) =>
    modificarAlimentos(claveComida, (lista) => lista.filter((a) => a.clave !== claveAlimento), true)

  const cambiarAuto = (valor) => {
    setAuto(valor)
    if (valor) aplicar(borrador, true) // al encenderlo se reajusta de inmediato
  }
  const cambiarPaso = (valor) => {
    setPaso(valor)
    if (auto) aplicar(borrador, true, valor)
  }
  const liberarFijados = () =>
    aplicar(borrador.map((c) => ({ ...c, alimentos: c.alimentos.map((a) => (a.fijo ? { ...a, fijo: false } : a)) })), true)

  // Dieta base asignada: al terminar de cargar (menú y plan) se recalculan los gramos con el plan de ESTE atleta.
  // Sigue siendo un borrador: no se guarda nada hasta «Guardar comidas».
  useEffect(() => {
    if (!pendienteAjuste || cargando || cargandoPlan || errorCarga) return
    setPendienteAjuste(false)
    if (objetivoDePlan(plan)) aplicar(borrador, true)
    else setMensaje({ tipo: 'error', texto: 'Este atleta no tiene Plan nutricional con proteína, carbohidratos y grasas: los gramos son los de la dieta base. Define su plan y usa «Reajustar al plan».' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando termina de cargar
  }, [pendienteAjuste, cargando, cargandoPlan, errorCarga])

  // Guarda lo que ves como dieta base (con el objetivo del plan de este atleta como referencia de los gramos).
  async function guardarComoBase() {
    setMensaje(null)
    const problema = validarComidas(borrador)
    if (problema) return setMensaje({ tipo: 'error', texto: problema })
    const nombre = nombreBase.trim()
    if (nombre.length < 2) return setMensaje({ tipo: 'error', texto: 'Ponle un nombre de al menos 2 letras a la dieta base.' })
    const obj = objetivoDePlan(plan)
    if (!obj) return setMensaje({ tipo: 'error', texto: 'Para guardarla como base hace falta un Plan nutricional con proteína, carbohidratos y grasas (es su referencia).' })
    setGuardando(true)
    const { data, error } = await supabase.from('meal_templates')
      .insert({ nombre, comidas: borrador, referencia: { proteina_g: obj.proteina, carbohidratos_g: obj.carbohidratos, grasas_g: obj.grasas } }).select('id')
    setGuardando(false)
    if (error || !data?.length) {
      return setMensaje({ tipo: 'error', texto: error?.code === '23505' ? 'Ya tienes una dieta base con ese nombre.' : 'No se pudo guardar la dieta base. ¿Aplicaste la migración 75?' })
    }
    setNombreBase('')
    setMensaje({ tipo: 'ok', texto: 'Dieta base guardada. La verás en «Dietas base» del menú.' })
  }

  async function guardar() {
    setMensaje(null)
    const problema = validarComidas(borrador)
    if (problema) return setMensaje({ tipo: 'error', texto: problema })

    if (modoBase) {
      setGuardando(true)
      const r = await onGuardarBase(borrador)
      setGuardando(false)
      if (r?.error) return setMensaje({ tipo: 'error', texto: r.error })
      setHuellaGuardada(huellaBorrador(borrador))
      return setMensaje({ tipo: 'ok', texto: 'Dieta base guardada.' })
    }

    // Un borrador copiado reemplaza el menú vigente de ESTE atleta: se pide confirmación si ya tenía uno.
    if (copiadoDe && actualizado && !window.confirm(`Vas a reemplazar el menú actual de este atleta por el borrador copiado de ${copiadoDe}. El atleta verá el nuevo al instante. ¿Guardar?`)) return

    setGuardando(true)
    const { error } = await supabase.rpc('set_meal_plan', {
      p_user_id: atletaId,
      p_comidas: aPayload(borrador),
    })
    setGuardando(false)

    if (error) {
      // P0001 = mensaje que escribimos nosotros en la función (ya viene en español).
      return setMensaje({
        tipo: 'error',
        texto: error.code === 'P0001' ? error.message : 'No se pudieron guardar las comidas. Inténtalo de nuevo.',
      })
    }
    borrarBorradorCopiado(atletaId) // la copia ya cumplió su función
    setCopiadoDe(null)
    let textoOk = 'Comidas guardadas. El atleta ya las ve.'
    if (plantillaOrigen) {
      // Queda registrado a quién se asignó la dieta base (si falla, el menú ya está guardado).
      const v = await supabase.from('meal_template_assignments')
        .upsert({ template_id: plantillaOrigen, user_id: atletaId, created_at: new Date().toISOString() }, { onConflict: 'template_id,user_id' }).select('id')
      if (v.error || !v.data?.length) textoOk += ' No se pudo registrar la asignación de la dieta base en tu lista.'
      setPlantillaOrigen(null)
    }
    setMensaje({ tipo: 'ok', texto: textoOk })
    setVersion((v) => v + 1) // vuelve a leer lo guardado: así se ve exactamente lo que verá el atleta
  }

  // Deja el borrador en pantalla como copia para otro atleta. NO escribe en la base de datos ni cambia
  // este borrador. Si ya había una copia pendiente en el destino, se pide confirmación para reemplazarla.
  function copiarA(destino) {
    const nombre = destino.nombre_completo || 'este atleta'
    if (leerBorradorCopiado(destino.id) && !window.confirm(`${nombre} ya tiene un borrador copiado sin guardar. ¿Reemplazarlo por este?`)) return
    const ok = guardarBorradorCopiado(destino.id, { origenNombre: nombreAtleta || 'otro atleta', borrador })
    if (!ok) return setMensaje({ tipo: 'error', texto: 'No se pudo copiar el borrador (el navegador bloqueó el almacenamiento temporal).' })
    setCopiando(false)
    setCopiadoA({ id: destino.id, nombre })
    setMensaje(null)
  }

  function abrirDestino() {
    if (sucio && !window.confirm('Los cambios sin guardar de este atleta se perderán al salir (la copia ya quedó en el otro atleta). ¿Abrir su ficha?')) return
    navigate(`/admin/atletas/${copiadoA.id}`, { state: { abrir: 'comidas' } })
  }

  function descartar() {
    if (!window.confirm(copiadoDe
      ? `¿Descartar el borrador copiado de ${copiadoDe} y volver al menú guardado de este atleta?`
      : '¿Descartar los cambios y volver a lo último que guardaste?')) return
    borrarBorradorCopiado(atletaId)
    setCopiadoDe(null)
    setPlantillaOrigen(null)
    setPendienteAjuste(false)
    setMensaje(null)
    setVersion((v) => v + 1)
  }

  const lleno = borrador.length >= MAX_COMIDAS
  const colorMensaje = { error: 'text-alerta', ok: 'text-enlace' }

  return (
    <section className="flex flex-col gap-3">
      <div>
        <h3 className="text-lg font-bold">Comidas del día</h3>
        <p className="text-sm text-suave">
          Arma el menú del atleta: cada comida con sus alimentos. Con alimentos del catálogo (se eligen en crudo; usa «Pasar a
          cocido» si el menú es cocinado) los gramos se calculan solos para cumplir el Plan nutricional. Cada comida
          tiene una sola opción: desde su sección Nutrición el atleta puede cambiar un alimento (pasarlo a cocido o
          reemplazarlo por otro) solo por un día o de ahí en adelante, y aquí ves esos cambios.
        </p>
      </div>

      {cargando && <p className="text-suave">Cargando comidas...</p>}
      {errorCarga && <p role="alert" className="text-alerta">{errorCarga}</p>}

      {!cargando && !errorCarga && (
        <>
          <p className="text-sm text-suave">
            {resumenComidas(borrador)}
            {actualizado && ` · guardado el ${fechaCortaDeTimestamp(actualizado)}`}
          </p>

          <ObjetivoDieta
            plan={plan}
            cargandoPlan={cargandoPlan}
            errorPlan={errorPlan}
            comidas={borrador}
            auto={auto}
            paso={paso}
            avisos={avisos}
            onAuto={cambiarAuto}
            onPaso={cambiarPaso}
            onReajustar={() => aplicar(borrador, true)}
            onLiberar={liberarFijados}
            onPesoComida={cambiarPesoComida}
          />

          <div className={TARJETA}>
            <ArmarComidas
              plan={plan}
              cargandoPlan={cargandoPlan}
              hayComidas={borrador.some((c) => c.alimentos.length > 0)}
              paso={paso}
              // La propuesta entra como borrador SIN GUARDAR (los gramos ya vienen calculados con el plan).
              onAplicar={(r) => { setMensaje(null); setBorrador(r.comidas); setAvisos(r.avisos) }}
            />
          </div>

          {borrador.length === 0 && (
            <div className={TARJETA}>
              <p className="text-sm text-suave">Aún no hay comidas. Agrega la primera con los botones de abajo.</p>
            </div>
          )}

          {borrador.map((comida, i) => (
            <TarjetaComida
              key={comida.clave}
              comida={comida}
              indice={i}
              total={borrador.length}
              onCambiar={(campo, valor) => cambiarComida(comida.clave, campo, valor)}
              onMover={(delta) => cambiar(moverComida(borrador, i, delta))}
              onQuitar={() => quitarComida(comida)}
              onAgregarAlimento={() => agregarAlimento(comida.clave)}
              onAgregarDelCatalogo={(alimento) => agregarDelCatalogo(comida.clave, alimento)}
              onCambiarAlimento={(claveAlimento, campo, valor) => cambiarAlimento(comida.clave, claveAlimento, campo, valor)}
              onQuitarAlimento={(claveAlimento) => quitarAlimento(comida.clave, claveAlimento)}
              onIntercambiarAlimento={(claveAlimento, alimento, cantidad) => intercambiarAlimento(comida.clave, claveAlimento, alimento, cantidad)}
            />
          ))}

          <div className={`${TARJETA} flex flex-col gap-2`}>
            <p className="text-sm text-suave">Agregar una comida</p>
            <div className="flex flex-wrap gap-2">
              {COMIDAS_SUGERIDAS.map((nombre) => (
                <button key={nombre} type="button" onClick={() => agregarComida(nombre)} disabled={lleno} className={BOTON_SEC}>
                  + {nombre}
                </button>
              ))}
              <button type="button" onClick={() => agregarComida('')} disabled={lleno} className={BOTON_SEC}>
                + Otra
              </button>
            </div>
            {lleno && <p className="text-xs text-suave">Llegaste al máximo de {MAX_COMIDAS} comidas por día.</p>}
          </div>

          {copiadoDe && (
            <p role="status" className="rounded-xl border border-borde bg-hundido p-3 text-sm text-alerta">
              {plantillaOrigen
                ? `Dieta base «${copiadoDe}». Los gramos se recalcularon con el Plan nutricional de este atleta. Aún NO está guardada: el atleta sigue viendo su menú actual hasta que pulses «Guardar comidas». Revisa y ajusta lo que quieras.`
                : `Borrador copiado de ${copiadoDe}. Aún NO está guardado: el atleta sigue viendo su menú actual hasta que pulses «Guardar comidas». Los gramos vienen del otro atleta: revisa el objetivo y usa «Reajustar al plan» para recalcularlos con el plan de este atleta.`}
            </p>
          )}

          {mensaje && (
            <p role={mensaje.tipo === 'error' ? 'alert' : 'status'} className={colorMensaje[mensaje.tipo]}>
              {mensaje.texto}
            </p>
          )}
          {sucio && <p role="status" className="text-sm text-alerta">Tienes cambios sin guardar.</p>}

          <div className="flex gap-2">
            <button type="button" onClick={guardar} disabled={guardando || !sucio} className={`${BOTON} flex-1`}>
              {guardando ? 'Guardando...' : modoBase ? 'Guardar dieta base' : 'Guardar comidas'}
            </button>
            {sucio && !guardando && (
              <button type="button" onClick={descartar} className={BOTON_SEC}>Descartar</button>
            )}
          </div>
          {!modoBase && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1">
                <label htmlFor="nombre-dieta-base" className="text-sm text-suave">Guardar lo que ves como dieta base (para asignarla a otros atletas)</label>
                <input id="nombre-dieta-base" value={nombreBase} maxLength={80} onChange={(e) => setNombreBase(e.target.value)} placeholder="Nombre de la dieta base" className={CAMPO} />
              </div>
              <button type="button" onClick={guardarComoBase} disabled={guardando || borrador.length === 0} className={BOTON_SEC}>Guardar como base</button>
            </div>
            <button type="button" onClick={() => setCopiando((c) => !c)} disabled={borrador.length === 0}
              aria-pressed={copiando} className={BOTON_SEC}>
              Copiar este borrador a otro atleta
            </button>
            {borrador.length === 0 && <p className="text-xs text-suave">Agrega al menos una comida para poder copiarlo.</p>}
            {copiando && (
              <CopiarMenuAAtleta atletaOrigenId={atletaId} onElegir={copiarA} onCerrar={() => setCopiando(false)} />
            )}
            {copiadoA && (
              <div role="status" className={`${TARJETA} flex flex-col gap-2`}>
                <p className="text-sm">Borrador copiado a {copiadoA.nombre}. Lo verás sin guardar en su ficha; su menú actual no cambió.</p>
                <button type="button" onClick={abrirDestino} className={BOTON_SEC}>Abrir la ficha de {copiadoA.nombre}</button>
              </div>
            )}
          </div>
          )}
          {!modoBase && <ReemplazosAtleta atletaId={atletaId} version={version} />}

          {!modoBase && <p className="text-xs text-suave">
            Al guardar, el menú anterior se reemplaza por este y el atleta ve el nuevo al instante. Se guardan los macros
            de cada alimento tal como están ahora: si luego cambias el catálogo, este menú no se modifica.
          </p>}
        </>
      )}
    </section>
  )
}
