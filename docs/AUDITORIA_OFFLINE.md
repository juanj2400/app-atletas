# Auditoría del modo sin conexión (offline)

> Fecha: 2026-11-30. Alcance: `lib/almacenLocal.js`, `colaOffline.js`, `cacheOffline.js`, `vistaOffline.js`, `useCola.js`,
> `conexion.js`, `supabase.js`, `AuthProvider` (sesión local) y los flujos de check-in, series, cierres, día realizado y
> elección de comidas. Complementa `ARQUITECTURA.md` (decisión 9) y el invariante 20 de `AGENTS.md`.

## Cómo funciona (resumen)
- **Lectura:** `cargarConCache` lee de internet y guarda copia en IndexedDB (por usuario); sin red usa la copia.
- **Escritura:** `registrar()` guarda directo si hay red y la cola está vacía; si no, deja el registro en la cola
  (IndexedDB, clave única por usuario) con su `id`, fecha y hora reales. `sincronizarCola()` los sube **en orden** (`seq`).
- **Vistas:** `vistaOffline.js` (puro) suma lo pendiente a lo guardado; `Entrenar`, `EntrenarDia` y `Nutrición` se recargan
  solas al volver la red o al terminar de subir (`useConexion` + `useCola().subidos`).

## Hallazgos corregidos
| # | Problema | Efecto para el atleta | Corrección |
|---|----------|-----------------------|------------|
| 1 | Las peticiones a Supabase no tenían tiempo límite | Con señal débil (`onLine` en true) «Guardar serie» quedaba en «Guardando…» y el registro nunca pasaba a la cola; las pantallas no caían al caché | `supabase.js`: límite de 15 s en REST/Auth (no en Edge Functions); al vencer falla como error de red y el registro va a la cola |
| 2 | Idempotencia incompleta: los triggers `BEFORE INSERT` (límite de series, día realizado) corren **antes** del chequeo de duplicado | Si un insert llegó a la base pero se perdió la respuesta, el reintento salía «rechazado» (P0001) con un error falso aunque la serie ya estaba guardada | `colaOffline.yaExiste`: ante un rechazo se comprueba si el registro ya existe (por `id` o clave natural) y se da por subido |
| 3 | Lo anotado **mientras** se sube esperaba hasta 30 s (la subida en curso no lo veía) | «Por subir» tardaba en limpiarse | `correr` relee la cola tras cada pasada |
| 4 | Una serie borrada mientras se subía se subía igual (la pasada trabajaba con una foto de la cola) | Serie «fantasma» ya eliminada | Antes de subir cada registro se confirma que sigue pendiente (`leerDeCola`) |
| 5 | Tras un rechazo, repetir el mismo registro **sin señal** se descartaba como duplicado | El reenvío se perdía en silencio | `registrar` reemplaza el registro en `error` por el nuevo |
| 6 | Un check-in rechazado seguía contando como «hecho» (`PantallaAtleta`) | Entraba a la app sin check-in guardado | Solo cuenta el check-in `pendiente` |
| 7 | Al pasar de «sesión local» a sesión real la subida esperaba hasta 30 s | Demora al volver | `useSincronizacion` escucha también los cambios de conexión/sesión local |
| 8 | Nutrición no se recargaba al terminar de subir | La elección seguía marcada «pendiente» | `Nutricion` depende de `useCola().subidos` |
| 9 | El aviso de registros rechazados ocultaba «Sin conexión / Por subir» | Se perdía el estado de la red | `IndicadorConexion` muestra ambos |
| 10 | Una excepción al subir un registro cortaba toda la pasada sin contar el intento | — | Se trata como «reintentar» (cuenta el intento) |

## Revisado sin cambios (correcto)
- **Claves de la cola:** `serie` (sesión+ejercicio+n.º), `cierre` (ejercicio+fecha), `dia` (día+semana), `checkin` (fecha) y
  `comida` (id propio). Al borrar una serie pendiente la clave queda libre y la numeración usa el máximo+1: sin colisiones.
- **Orden:** `registrar` mete detrás de lo pendiente (la serie 3 nunca sube antes que la 2; el día cierra después de sus series).
- **Errores de la base:** `rechazado` queda en `error` con mensaje en español y no frena a los demás; `Descartar` es manual.
- **Varias pestañas:** `navigator.locks` evita subidas simultáneas. **Varios usuarios en un teléfono:** cada uno sube solo lo suyo
  y `limpiarCache` al salir no toca la cola.
- **Caché:** solo respuestas exitosas; los rechazos de la base no se tapan con datos viejos.

## Pruebas realizadas (2026-11-30)
- `npm run build` correcto.
- Cola real con IndexedDB simulado (`fake-indexeddb`) y un servidor falso que reproduce los triggers `BEFORE INSERT`:
  orden de subida; doble toque offline; 23505; respuesta perdida + trigger de límite; rechazo real sin bloquear a los demás;
  reintento tras rechazo; registro añadido durante la subida; borrado durante la subida; caída de red a mitad. Contra el código
  anterior fallaban las de los hallazgos 2, 3, 4 y 5.
- Tiempo límite: un `fetch` colgado falla a los 15,0 s como error de red; las Edge Functions no llevan límite.
- **No probado:** navegador real (service worker, modo avión, iOS Safari), Postgres real ni las pantallas; no hay tests automáticos
  en el repo (las pruebas fueron scripts temporales fuera del repositorio).

## Deuda / riesgos conocidos
- Un registro con error persistente de servidor (5xx/401/429) se reintenta para siempre y, por conservar el orden, frena a los
  siguientes; no hay tope de intentos (decisión conservadora para no perder datos).
- Un insert que sí llegó pero con la respuesta perdida, y cuyo reintento lo rechaza una regla distinta de la del propio registro,
  se verá como rechazo solo si el registro no existe en la base (`yaExiste`); si la comprobación misma falla por red, se reintenta.
- Borrar/reabrir lo ya subido (serie, cierre) sigue exigiendo internet (por diseño).
