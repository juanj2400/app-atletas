// =====================================================================
// DosZonas — marco de DOS ZONAS para escritorio: un panel lateral fijo (`sticky`) y el contenido al lado.
//
// Desde 1280 px (`xl:`) el panel queda siempre a la vista mientras el contenido se desplaza. Por debajo de
// eso el panel NO se dibuja (es `hidden`) y solo queda el contenido, así que el celular no cambia:
// la pantalla debe seguir ofreciendo su navegación móvil de siempre (pestañas, botones...).
//
//   lateral:    contenido del panel (nombre, navegación, indicadores...)
//   lado:       'izquierda' (por defecto, 14 rem) | 'derecha' (20 rem)
//   etiqueta:   nombre accesible del panel
// Las clases son literales a propósito: Tailwind solo genera las que aparecen completas en el código.
// =====================================================================
export default function DosZonas({ lateral, etiqueta, lado = 'izquierda', children }) {
  const izquierda = lado === 'izquierda'
  return (
    <div className={`flex flex-col gap-4 xl:grid xl:items-start xl:gap-6 ${izquierda ? 'xl:grid-cols-[14rem_minmax(0,1fr)]' : 'xl:grid-cols-[minmax(0,1fr)_20rem]'}`}>
      <aside
        aria-label={etiqueta}
        className={`hidden xl:sticky xl:top-4 xl:flex xl:max-h-[calc(100dvh-2rem)] xl:flex-col xl:gap-4 xl:overflow-y-auto ${izquierda ? '' : 'xl:order-2'}`}
      >
        {lateral}
      </aside>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </div>
  )
}
