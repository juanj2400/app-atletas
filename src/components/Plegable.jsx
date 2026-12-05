// =====================================================================
// Plegable — bloque que se muestra COMPACTO (título + resumen) y se expande para editar.
//
// Pensado para listas largas (días, ejercicios, comidas, alimentos): así no hay que subir y
// bajar por toda la página. Detalles importantes:
//   - El contenido NO se desmonta al plegar (solo se oculta con `hidden`): lo que el entrenador
//     escribió y aún no guardó no se pierde al cerrar el bloque.
//   - `abiertoInicial` solo cuenta al montar el componente (los bloques nuevos pueden nacer abiertos).
//   - El botón del encabezado lleva aria-expanded / aria-controls (accesibilidad).
//   - `acciones` se dibuja a la derecha del encabezado y siempre es visible (ej.: botones subir/bajar).
//   - `cerrarSenal` (opcional): un número que el padre sube en 1 cuando quiere PLEGAR el bloque
//     (por ejemplo, justo después de guardar). Si no se usa, no cambia nada.
//   - `abrirSenal` (opcional): cada número nuevo distinto de 0 ABRE el bloque, también al montarlo
//     (por ejemplo, al llegar desde un enlace a esa sección).
// =====================================================================
import { useId, useState } from 'react'

export default function Plegable({
  titulo, resumen = null, aviso = null, acciones = null,
  abiertoInicial = false, etiquetaAbrir = 'Editar', etiquetaCerrar = 'Cerrar',
  cerrarSenal = 0, abrirSenal = 0, className = '', children,
}) {
  const [abierto, setAbierto] = useState(abiertoInicial)
  // Cada vez que cambia `cerrarSenal` se pliega (se ajusta durante el render, sin useEffect:
  // así no se dispara solo al montar, tampoco en modo desarrollo/StrictMode).
  const [senalVista, setSenalVista] = useState(cerrarSenal)
  if (cerrarSenal !== senalVista) { setSenalVista(cerrarSenal); setAbierto(false) }
  const [abrirVista, setAbrirVista] = useState(0)
  if (abrirSenal !== abrirVista) { setAbrirVista(abrirSenal); if (abrirSenal !== 0) setAbierto(true) }
  const idCuerpo = useId()
  return (
    <div className={className}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-expanded={abierto}
          aria-controls={idCuerpo}
          onClick={() => setAbierto((a) => !a)}
          className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 rounded-xl text-left"
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{titulo}</span>
            {resumen && <span className="block text-sm text-suave">{resumen}</span>}
            {aviso && <span className="block text-sm text-alerta">{aviso}</span>}
          </span>
          <span className="shrink-0 text-sm font-semibold text-enlace">{abierto ? etiquetaCerrar : etiquetaAbrir}</span>
        </button>
        {acciones}
      </div>
      <div id={idCuerpo} hidden={!abierto} className={`mt-3 flex-col gap-3 ${abierto ? 'flex' : 'hidden'}`}>
        {children}
      </div>
    </div>
  )
}
