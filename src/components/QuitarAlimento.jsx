// =====================================================================
// QuitarAlimento — panel del ATLETA para quitar un alimento de su comida (migración 60): uno del menú de su
// entrenador o un extra que él mismo agregó. Pregunta hasta cuándo aplica («solo hoy» o «de hoy en adelante») y
// confirma. Es de PRESENTACIÓN: no guarda nada; llama a `onConfirmar({ alcance })`. Funciona sin conexión.
// Lo quitado del menú no se pierde: la comida muestra «Quitaste...» con un botón «Volver a poner».
// =====================================================================
import { useState } from 'react'
import { BOTON_SEC } from '../lib/estilos'
import SelectorAlcance from './SelectorAlcance'

export default function QuitarAlimento({ alimento: a, onConfirmar, onCerrar }) {
  const [alcance, setAlcance] = useState('dia')
  const esExtra = Boolean(a.extra)
  const ayuda = esExtra
    ? { dia: 'Hoy no cuenta; mañana vuelve a aparecer tu extra.', adelante: 'Tu extra deja de aparecer desde hoy. Si lo quieres otra vez, agrégalo de nuevo.' }
    : { dia: 'Mañana vuelve a tu menú normal.', adelante: 'Deja de aparecer cada día. Puedes volver a ponerlo cuando quieras.' }

  return (
    <div className="mt-2 flex flex-col gap-3 rounded-xl border border-borde bg-hundido p-3">
      <p className="text-base font-semibold">Quitar «{a.alimento}»</p>
      <p className="text-sm text-suave">Los demás alimentos de esta comida se ajustan solos para mantener sus calorías.</p>
      <SelectorAlcance valor={alcance} onCambio={setAlcance} nombre={`alcance-quitar-${a.clave}`} ayuda={ayuda} />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onConfirmar({ alcance })} className={`${BOTON_SEC} text-alerta`}>Quitar</button>
        <button type="button" onClick={onCerrar} className={BOTON_SEC}>Cancelar</button>
      </div>
    </div>
  )
}
