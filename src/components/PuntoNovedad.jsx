// =====================================================================
// PuntoNovedad — punto de color + texto corto junto al nombre de un atleta con novedades (lista de atletas).
// El color solo refuerza: el texto dice qué pasó, así que no depende de distinguir colores.
//   nuevo    (azul)   hay actividad nueva desde tu última visita
//   atencion (ámbar)  hay algo para revisar (check-in con sueño/ánimo/recuperación bajos, o ejercicio cerrado con nota)
// =====================================================================
const COLOR = { nuevo: 'bg-enlace', atencion: 'bg-alerta' }
const ETIQUETA = { nuevo: 'Novedades', atencion: 'Para revisar' }

export default function PuntoNovedad({ nivel }) {
  if (!nivel) return null
  return (
    <span role="img" aria-label={ETIQUETA[nivel]} title={ETIQUETA[nivel]}
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${COLOR[nivel]}`} />
  )
}
