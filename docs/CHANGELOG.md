# CHANGELOG — MyProgress

Registro cronológico de cambios. Agregar entradas nuevas arriba (`feat`, `fix`, `refactor`, `db`, `docs`, `chore`).

---
## 2027-01-01 — Nutrición del atleta por pasos
- `feat`: la pestaña Nutrición de la ficha queda en 3 pasos (Objetivo, Menú, Seguimiento) con el detalle plegado.
- `feat`: «Proponer menú» en la ficha: la app escoge los alimentos del catálogo y arma las comidas; elegirlos a mano es opcional. Sin SQL.

## 2027-01-01 — Secciones de pliometría y estiramientos, buscador y perfiles
- `feat`: el día tiene secciones aparte para pliometría (al principio) y estiramientos (al final), en el editor y en el entrenamiento. El buscador de ejercicios ya no los mezcla. Sin SQL: la sección sale del ejercicio (`lib/secciones.js`).
- `fix`: al reemplazar, buscar por nombre ya no se limita al grupo del ejercicio actual y explica por qué un resultado no se puede usar. Acepta «y»/«i» y «and»/«&» («clean and jerk»). Sin SQL.
- `feat`: la lista del perfil de ejercicios queda plegada, con filtro y desplazamiento propio.

## 2027-01-01 — Cambiar ejercicios desde el paso Halterofilia
- `feat`: el paso «Halterofilia» del asistente muestra los ejercicios de cada sesión (y su sentadilla) con botón «Cambiar». Sin SQL.

## 2027-01-01 — Cambiar ejercicios de halterofilia adapta la carga
- `fix`: al reemplazar un ejercicio de halterofilia (asistente y editor), series, repeticiones, % del RM, descanso y plan por semanas se adaptan al nuevo (p. ej. tirón 4×3 al 90 % → Envión 5×2 al 72 %). Antes heredaba los del anterior. Motores sin cambios. Sin SQL.

## 2027-01-01 — Cardio en la vista previa y manejo de las bases
- `feat`: el cardio se edita, quita o añade en la vista previa (al asignar y al crear una base). «Rutinas base» y «Dietas base» tienen Editar, Duplicar, Renombrar y Eliminar.
- `fix`: el asistente perdía los intervalos del cardio al crear la rutina. **SQL: `migracion_86_intervalos_en_asistente.sql` antes del código.**

## 2027-01-01 — El botón «Crear rutina» se quedaba en «Creando...»
- `fix`: al asignar una base, la rutina se creaba pero la pantalla fallaba antes de abrirla (faltaba pasar `calibrar`); además no se guardaba la calibración marcada. Sin SQL.

## 2027-01-01 — Perfiles de ejercicios para rutinas base
- `feat`: en el primer paso de «Nueva rutina base» se elige o crea un perfil: la lista de ejercicios que usará el generador, con rango de repeticiones opcional por ejercicio. «Añadir», «Buscar otro» y las alternativas se limitan al perfil; se avisa qué no entró. Con perfil no se ofrece «Regenerar».
- `db`: tabla `exercise_profiles` (solo admin). **SQL: `migracion_85_perfiles_ejercicios.sql` antes del código.**

## 2027-01-01 — Isométricos en el asistente y parámetros de comidas
- `fix`: «Añadir ejercicio» del asistente ofrece isométricos; aviso para activar el plan por semanas. Sin SQL.
- `feat`: generador de comidas con 2 a 6 comidas, alimentos obligatorios y prohibidos y restricciones por nombre. Sin SQL.

## 2027-01-01 — Sentadillas con pausa en las metodologías
- `feat`: en el asistente se elige «con pausa» o «sin pausa» para la sentadilla trasera y la frontal de la metodología, por separado. Sin SQL.

## 2027-01-01 — RM de fuerza al asignar una base
- `db`: migración 84, `rm_referencia_kg` ya no exige `porcentaje_rm`.
- `feat`: al asignar se pide el RM (opcional) de las sentadillas trasera y frontal (con y sin pausa), banca y peso muerto que tenga la base; en fuerza manda sobre el calculado con las series.

## 2027-01-01 — Metodologías de halterofilia
- `feat`: estilos ruso, búlgaro, chino, clásico y estándar (`lib/metodologias.js`), con condiciones del entrenador: máximo de repeticiones (olímpicos, tirones, sentadilla), % máximo, series máximas, accesorios, volumen y frecuencia de descarga. Al bajar repeticiones suben las series para conservar el volumen. Se puede planificar sin competencia (3–16 semanas). El asistente elige los ejercicios de cada sesión según el estilo y añade la sentadilla. Son estilos propios, no tablas oficiales. Sin SQL.
- `feat`: guía «¿Cuál elijo?» antes de elegir: para quién es cada estilo, cuándo evitarlo, qué ejercicios pone y un ejemplo de 6 semanas con las condiciones puestas.
- `feat`: la cantidad de ejercicios se elige por separado: «Ejercicios por día» cuenta solo musculación y la halterofilia tiene «ejercicios por sesión» (Auto o 1–6).
- `feat`: con un plan vigente, la sentadilla trasera y frontal y el peso muerto convencional o sumo siguen el plan aunque estén en hipertrofia o triple (el peso muerto con la mitad de series). Rango de repeticiones mínimo–máximo para sentadilla y tirones: al cambiar las repeticiones la carga se mueve 2,5 % por cada una.

## 2027-01-01 — Cronómetro de descanso
- `feat`: al guardar una serie arranca el descanso del ejercicio (no tras la última). Barra abajo con −15 s, +30 s y Saltar; se minimiza al tocar fuera; vibra (no en iPhone) y pita al terminar, con opción de silenciar; mantiene la pantalla encendida donde se puede. Con el teléfono bloqueado no se garantiza el aviso. Sin SQL.

## 2026-12-31 — Asistente paso a paso
- `feat`: la rutina base se arma en 7 pasos (base, semana, enfoque, volumen, equipo, extras, revisar), con vista previa al lado y sin perder respuestas al volver. Al asignar una base hay 3 pasos: confirmar los datos guardados del atleta, «¿va a competir?» (fecha y RM de arranque y envión, precargados de sus récords, con curvas antes de crear) y crear. Si compite no se aplica el plan de duración: queda un solo plan con fechas. Sin SQL.

## 2026-12-30 — Seguimiento del plan de competencia
- `feat`: planeado contra hecho (sesiones, repeticiones, intensidad y fallos por semana) y aviso de sesiones perdidas (menos de 2/3 la semana anterior) con tres opciones: seguir, repetir la semana o bajar 5 puntos. Aparece también en la lista de atletas. Sin SQL.

## 2026-12-29 — Plan de competencia
- `feat`: en el editor, fecha de competencia con % de arranque/envión, despegues y sentadilla por semana, editables y con gráficas. Manda sobre el bloque y las descargas, y baja las series de los accesorios. Cada ejercicio de halterofilia tiene un papel (competitivo, variante, auxiliar, tirón), un RM de referencia y un %; arranque y envión comparten un tope semanal de repeticiones. **SQL: `migracion_83_plan_competencia.sql` antes del código.**

## 2026-12-29 — Gráficas de proyección
- `fix`: las curvas aplican pesado/ligero/medio en fuerza repetida y ya no recortan porcentajes bajos.
- `fix`: «Plan por semanas» partía de porcentajes redondeados, perdía la marca de descarga y aplicaba dos veces la semana inicial. Sin SQL.

## 2026-12-29 — Ejercicios por día en el asistente
- `feat`: la sección «Duración y estilo» se reemplaza por «Ejercicios por día» (Auto o 3–10 por día). Se quitan la duración de sesión, la preferencia y el recorte de series por tiempo. Sin SQL.
- `fix`: la opción B ya no repite un ejercicio en el mismo día al agregar extras de volumen.

## 2026-12-27 — Filtro de ejercicios por músculo
- `feat`: biblioteca y selector filtran por músculo principal (`FiltroMusculo`).
- `fix`: la biblioteca trae `exercise_muscles` por páginas (Supabase corta en 1.000 filas). Sin SQL.

## 2026-12-27 — Búsqueda de ejercicios
- `feat`: las palabras se buscan en cualquier orden (`lib/buscarEjercicios.js`) y el selector tiene «Ver más» (antes cortaba en 30). Sin SQL.

## 2026-12-27 — Limpieza de la biblioteca de ejercicios
- `refactor`: el filtro usa categorías sin solaparse (Compuestos incluye fuerza; se quita «Básicos»).
- `db`: repetidos marcados como eliminados; tipos, nombres e implementos corregidos. **SQL: `migracion_82_limpieza_ejercicios.sql` (después de la 81).**

## 2026-12-27 — Mejor uso del espacio en computador
- `style`: desde 1280 px el contenido llega a 100rem; editor de rutina, comidas, biblioteca y alimentos muestran la guía o los filtros en una columna fija; notas, usuarios y listas base usan varias columnas. Sin SQL.

## 2026-12-27 — Filtros por categoría y pliometría
- `feat`: la biblioteca y el selector de ejercicios filtran por Básicos, Aislados, Halterofilia, Estiramientos y Pliometría (`lib/filtrosEjercicio.js`, `FiltroCategoria`).
- `db`: 11 ejercicios de pliometría, sin músculos (no suman volumen ni los elige el asistente). **SQL: `migracion_81_pliometria.sql`.**

## 2026-12-27 — Elegir y ordenar los días en el generador
- `feat`: en «Nueva rutina base» se elige el tipo de cada día (empuje, tirón, torso, pierna, cuerpo completo) y se reordenan. Sin SQL.

## 2026-12-27 — Iconos de la app instalada
- `style`: iconos PWA y `apple-touch-icon` en amarillo y negro. Sin SQL.

## 2026-12-27 — Lista de atletas con resumen del día
- `feat`: `ListaAtletas` muestra activos, cuántos completaron su día hoy y con alertas, y un botón «Registrar» por atleta. Sin SQL.

## 2026-12-27 — Nutrición del atleta: el día de un vistazo
- `style`: el total del menú de hoy sube encima de las comidas, con barras de calorías y macros frente al objetivo del día. Sin SQL.

## 2026-12-27 — Micronutrientes en la dieta
- `feat`: barras de fibra, minerales, vitaminas y sodio al armar la dieta (`BarraMicros`, `lib/micros.js`), y campos opcionales por 100 g en el alimento. **SQL: `migracion_80_micronutrientes.sql` antes del código.**

## 2026-12-27 — Nueva rutina base más cómoda en computador
- `feat`: desde 1280 px, «Series por músculo» y la proyección van en una columna fija a la derecha. Sin SQL.
- `change`: se quitan «Nivel» y «Articulaciones a cuidar» de la rutina base (queda nivel intermedio y sin articulaciones marcadas). Las lesiones del atleta se siguen aplicando al asignarle una plantilla.

## 2026-12-27 — Resumen al terminar el día
- `feat`: en el día realizado, `LogrosDelDia` muestra series, kg movidos, días realizados en la semana y las mejores marcas (`v_athlete_prs`) logradas en ese día. Sin SQL.

## 2026-12-27 — Entrenar y Mi rutina más claros
- `feat`: `Entrenar` marca los días «A medias» con sus series guardadas y «Seguir»; `EntrenarDia` muestra la barra de ejercicios terminados; campos de peso, repeticiones y tiempo más grandes. Sin SQL.

## 2026-12-27 — Nuevo diseño del inicio de sesión
- `style`: `PaginaCentrada` (login, recuperar, restablecer y avisos) con pantalla dividida en computador y barras de progreso en celular; marca «My**Progress**»; login sin tarjeta y campos más altos. Sin SQL.

## 2026-12-26 — Paleta negro y amarillo, y estado de guardado
- `style`: tokens de `src/index.css` (negro/amarillo; avisos naranja rojizo), nuevo `text-sobre-primario` sobre fondos amarillos, `theme-color` y favicon.
- `feat`: `EntrenarDia` muestra si todo está guardado o cuántos registros faltan por subir. Sin SQL.

## 2026-12-25 — El día se guarda solo al completar los ejercicios
- `fix`: en `EntrenarDia` (atleta y modo entrenador), cuando no queda ningún ejercicio pendiente se guarda `routine_day_completions` sin tocar «Terminar rutina»; antes, si no se tocaba el botón, el día no quedaba como realizado. La nota del día se escribe antes de la última serie. Los días solo de cardio conservan el botón. Sin SQL.
- `fix`: un día sin terminar muestra las series y cierres de toda la semana (lunes a domingo), también sin señal; antes solo los de hoy. El día se guarda con la fecha de lo último anotado.

## 2026-12-23 — Rango completo de series por músculo (migración 79) y ciclos solo desde el Dashboard
- `db`: `migracion_79_rango_series_musculo.sql` — `routine_muscle_targets.series_max` (nullable; CHECK ≥ `series_semanales` y ≤ 100). `series_semanales` = mínimo; `series_max` = tope; NULL = número exacto (filas previas intactas). Redefine `set_routine_muscle_targets` (acepta `series_max`), `duplicate_routine` (base 65, copia `series_max`) y `crear_rutina_guiada` (base 72, lee `series_max`). **Aplicar antes del código.**
- `feat`: el asistente ya no guarda el punto medio: guarda mínimo y tope. El panel «Series por grupo muscular» del editor acepta `12` o `10-14` y marca «Dentro del rango» / falta (bajo el mínimo) / excede (sobre el tope).
- `refactor`: `CiclosAtleta` (ficha del atleta) ya no crea macro/mesociclos; solo muestra, edita fechas y elimina. Los ciclos salen del Dashboard (asignación con plan largo).

## 2026-12-22 — Asistente: «No volver a ofrecérselo a este atleta»
- `feat`: en «Ajustar» de cada ejercicio de la vista previa (al asignar una base a un atleta) hay un botón que lo agrega a la lista negra de ESE atleta (`athlete_exercise_blacklist`, la misma de su ficha). Desde ese momento no sale en alternativas, regeneraciones ni rotación; el ejercicio actual de la propuesta se reemplaza a mano. No aparece al armar una rutina base (no hay atleta). Sin SQL: la tabla ya existía.

## 2026-12-22 — Articulaciones con datos reales por ejercicio (migración 78, fase 3)
- `feat`: cada ejercicio puede marcar qué articulaciones carga y cuánto (botón «Articulaciones» en la biblioteca): **alta** = el asistente lo descarta si esa articulación está marcada para el atleta; **media** = se permite pero la vista previa avisa «⚠ carga media en rodilla»; sin marca = sin carga relevante. Botón «Proponer desde el nombre» para partir de lo que antes se deducía.
- `compat`: mientras un ejercicio no esté revisado (`exercises.articulaciones_revisadas = false`) se sigue usando el filtro por nombre (`lib/restricciones.js`), así que nada cambia hasta que lo revises. Filtro «Solo con articulaciones sin revisar» con contador.
- `db`: **migración 78**: `exercises.articulaciones_revisadas`, tabla `exercise_joints` (lectura para todos, escritura solo admin) y RPC `set_exercise_joints`. Aplícala antes del código.

## 2026-12-22 — Asistente de rutinas: reemplazos por parecido de estímulo (fase 2)
- `feat`: las alternativas al reemplazar un ejercicio ahora se ordenan por **parecido de estímulo** (60 % reparto de músculos por coseno de factores, 15 % mismo patrón de movimiento, 15 % mismo tipo, 10 % mismo implemento) y cada una muestra el porcentaje, los motivos y el **efecto en las series semanales por músculo** (p. ej. «Isquios −2»). Siguen filtradas por músculo principal, equipo del atleta, lista negra y articulaciones.
- `feat`: casilla «Reemplazar también en los otros N días donde aparece» (conserva series, reps y descanso de cada fila). Sin SQL.
- Pendiente (necesita almacenamiento nuevo): «no volver a ofrecerle este ejercicio a este atleta».

## 2026-12-22 — Asistente de rutinas: series por grupo muscular con rangos (fase 1)
- `feat`: se quitó el apartado «Músculos prioritarios» (máx. 3) del asistente. Ahora hay **«Series por grupo muscular»**: cada músculo es Auto, Mantener o Crecer. Mantener y Crecer rellenan un rango editable de series semanales con las referencias del nivel (mantener: del mínimo de mantenimiento al mínimo para progresar; crecer: de ahí a la zona productiva). El generador (`generarRutina`, entrada `objetivosSeries`, número o `{ min, max }`) completa con aislados hasta el mínimo del rango y recorta series (mínimo 2 por ejercicio) si pasa del máximo; un rango por encima del MRV del nivel lo decide el entrenador. Se guarda en `routine_muscle_targets` el punto medio del rango (la tabla guarda un solo número; el rango no se conserva).
- `feat`: la vista previa muestra **Series por músculo** como real / rango + directas, con estado (sin trabajo, bajo el rango, en el rango, sobre el rango); se actualiza al cambiar series, ejercicios o reemplazos. Avisos nuevos si un músculo sale lejos del rango.
- `feat`: en el editor de rutina, el panel «Grupos prioritarios y volumen objetivo» pasó a **«Series por grupo muscular»**: se ven todos los grupos con su volumen real y un campo de objetivo (vacío = sin objetivo); ya no hay botones de «prioritarios». Misma RPC `set_routine_muscle_targets`. Sin SQL.

## 2026-12-22 — Eliminar ejercicios y alimentos aunque estén asignados (migración 77)
- `feat`: un ejercicio con uso (rutinas, series o cierres) ya se puede «Eliminar de la biblioteca»: borrado lógico con `exercises.eliminado` (migración 77). Desaparece de la lista, de los selectores, de «Básicos» y de lo que propone el asistente y la rotación; las rutinas ya armadas lo conservan y el historial queda intacto. «Ver eliminados» + «Restaurar» lo devuelven. Sin uso sigue borrándose de verdad.
- `feat`: en el catálogo de alimentos «Desactivar/Activar» pasó a «Eliminar/Restaurar» (con confirmación); los menús ya armados guardan su copia (snapshot) y no cambian. Sin SQL para alimentos (ya usaban `foods.activo`).
- `db`: **migración 77** agrega `exercises.eliminado boolean default false`. Aplícala antes del código.

## 2026-12-22 — Usuarios: el error de red ya no culpa al internet cuando sí hay
- `fix`: `lib/adminUsuarios.js` — un `FunctionsFetchError` con internet mostraba «No hay conexión»; ahora dice que no se pudo contactar la función `admin-usuarios` y dónde mirar. Solo cambia el mensaje. Sin SQL.

## 2026-12-22 — La meta de hipertrofia/triple ya cuenta el historial de filas anteriores
- `fix`: la meta de hoy (`lib/motores/metaMotor.js` + `lib/cargarMotores.js`) leía solo las series de ESA fila de rutina; al cambiar o reasignar la rutina el motor ignoraba el historial anterior y proponía pesos/reps que no coincidían con «Última vez» (que va por ejercicio). Ahora, en `hipertrofia` y `triple`, cuenta todo el historial del ejercicio (misma variante con/sin pausa), igual que `user_exercise_state`. Fuerza y halterofilia siguen por fila (su ciclo empieza con el bloque). Sin SQL.

## 2026-12-22 — Registrar por el atleta: avisa de lo que no se sube
- `fix`: `RegistrarEntrenamiento` ahora muestra el aviso de registros por subir y de registros que la base rechazó (antes solo existía en la pantalla del atleta, así que un rechazo pasaba en silencio). Sin SQL.

## 2026-12-22 — Notas del entrenador a un atleta (migración 76)
- `feat`: nueva pantalla «Notas a atletas» (`/admin/notas`, en el menú): eliges un atleta, escribes una nota o recomendación (hasta 600 caracteres) y se envía. Al atleta le aparece como ventana emergente en «Entrenar» solo el día que se envió (fecha local); al cerrarla no vuelve a salir en ese dispositivo. En la pantalla queda el historial reciente con «Borrar».
- `db`: **migración 76** `athlete_notes` (RLS: admin todo; el atleta solo lee las suyas). Aplícala antes del código.

## 2026-12-22 — La ficha del atleta ya no crea: solo modifica lo asignado
- `refactor`: se quitaron de la ficha del atleta las opciones de crear. **Rutinas:** «Crear con el asistente» y «Nueva rutina en blanco» (ahora un aviso y un acceso a «Rutinas base»); en el editor, «Copiar a un atleta». El asistente con atleta (`/admin/atletas/:id/asistente-rutina`) solo funciona con `?plantilla=` (asignar una base) y, sin ella, vuelve a «Rutinas base»; ahí ya no se contestan preguntas ni se guardan plantillas. **Comidas:** el generador «Armar comidas» (con mi lista / por cantidades), «Guardar como base» y «Copiar este borrador a otro atleta». El generador de comidas sigue en la dieta base del Dashboard.
- Siguen en la ficha: modificar rutinas y menús ya asignados (ejercicios, series, gramos, agregar o quitar comidas y alimentos), cargas y progresión, descargas, ciclos, Plan nutricional (calorías de cada atleta), registro de entrenamiento y mediciones. Sin SQL.

## 2026-12-22 — Dietas base globales que se ajustan a cada atleta (migración 75)
- `feat`: nueva pantalla «Dietas base» (`/admin/dietas`, en el menú): crea una dieta con el editor de comidas de siempre pero sin atleta (`/admin/dietas/nueva`, con un objetivo de referencia de proteína, carbohidratos y grasas), o guarda el menú de un atleta con «Guardar como base». La lista muestra a qué atletas se asignó cada una.
- «Asignar y ajustar» deja la dieta como **borrador** en la ficha del atleta con los gramos **recalculados con su Plan nutricional** (misma cuenta de `ajustarAlPlan`); su menú solo cambia al pulsar «Guardar comidas» y ahí queda registrada la asignación. Sin Plan nutricional con macros se avisa y quedan los gramos de la base.
- Migración 75: tablas `meal_templates` y `meal_template_assignments` (solo admin, RLS). **Aplicarla antes del código.** Sin `drop` ni `delete`. `set_meal_plan` no cambia.

## 2026-12-21 — Plan largo: duración, mesociclos y descargas programadas (migración 74)
- `feat`: en el asistente, sección «Duración y curvas»: objetivo (musculación, fuerza base, halterofilia, bajada de peso), inicio y duración en **semanas, mesociclos o fecha final**. `lib/planLargo.js` genera el plan semana a semana (volumen, intensidad de referencia, descargas, mesociclos; con fecha final, pico y competencia) y se edita en una tabla antes de crear.
- Al «Crear rutina» la RPC `aplicar_plan_largo` (todo o nada) crea el macrociclo y los mesociclos del atleta (`training_cycles`), **programa sus semanas de descarga** (`deload_weeks` con fechas futuras) y guarda el plan en `routine_assignments`. «Rutinas base» muestra el plan de cada asignado. Las cargas siguen saliendo de los motores: el plan es guía; lo automático son los ciclos visibles y las descargas.
- Migración 74: `activar_descarga` solo choca con descargas que se solapen, `cancelar_descarga` solo cancela la que está en curso, nueva `cancelar_descarga_programada` («Quitar» en la ficha). **Aplicarla antes del código.** Requiere la 73. Sin `drop` ni `delete`.

## 2026-12-21 — Rutinas base globales y asignación a atletas (migración 73)
- `feat`: nueva pantalla «Rutinas base» (`/admin/bases`, en el menú del entrenador): lista tus plantillas, a qué atletas se asignó cada una (con estado de su rutina y enlace) y permite **asignarla**. «Nueva rutina base» abre el asistente sin atleta (`/admin/bases/nueva`) para armarla y guardarla en «Mis plantillas».
- Asignar abre el asistente del atleta con la base cargada: se ajusta a su lista negra, lesiones y equipo y se puede retocar (descanso, progresión, fijar/regenerar) antes de «Crear rutina», que la deja en **borrador** y guarda el vínculo en `routine_assignments`. Editar la rutina del atleta no cambia la base ni a los demás.
- Migración 73: tabla `routine_assignments` (solo admin, RLS). **Aplicarla antes del código**; sin ella la lista de bases funciona pero no muestra asignados ni guarda el vínculo (se avisa).

## 2026-12-21 — Asistente: descanso, progresión y calibración por ejercicio; fijar y regenerar
- `feat`: en la vista previa del asistente, «Ajustar» ahora edita el **descanso** y la **progresión** (hipertrofia, fuerza, halterofilia o ninguna, con las mismas reglas del editor) y, en fuerza y halterofilia, la casilla **«Calibrar antes de la primera serie»**. Al reemplazar un ejercicio se conservan series, repeticiones y descanso (y el motor de fuerza si el nuevo admite carga).
- «Fijar» protege un ejercicio; «Regenerar lo no fijado» pide otra propuesta al generador evitando lo que ya salió. Lo fijado se conserva con todos sus ajustes en el espacio equivalente del día (o como ejercicio añadido). Halterofilia, fuerza base y lo añadido a mano no se regeneran.
- La calibración se guarda al crear la rutina en `calibracion_ejercicios` (por atleta y ejercicio, migración 68). Si falla, la rutina queda creada y se avisa. **Sin SQL nuevo.** Lógica pura en `lib/regenerarPropuesta.js` y `lib/ajustesAsistente.js`.

## 2026-12-18 — Asistente: quitar, añadir y reordenar ejercicios; plan por semanas al crear (migración 72)
- Vista previa del asistente: «Quitar ejercicio», «↑ Subir»/«↓ Bajar» (dentro de «Ajustar») y «Añadir ejercicio» por día y opción, con «Restaurar quitados». Un día sin ejercicios impide crear.
- Sección «Plan por semanas» en la vista previa (fuerza y halterofilia): se aplica a la propuesta y viaja en `escalera` dentro de `crear_rutina_guiada`.
- Migración 72: `validar_plan_escalera` y `crear_rutina_guiada` aceptan `escalera = {plan, meta}`. **Aplicarla antes del código**; sin ella el plan se ignora sin avisar.

## 2026-12-19 — La ficha recuerda la sección elegida
- `fix`: en escritorio, la sección elegida en el panel de la ficha se guarda en la URL (`&seccion=...`) junto con la pestaña; al recargar o volver se queda en la misma sección en vez de la primera de la pestaña. Sin SQL.

## 2026-12-18 — Aviso cuando la calibración no se puede leer
- `fix`: si la lectura de `calibracion_ejercicios` / `calibraciones` falla (sin conexión o migración 68 sin aplicar), `cargarDatosMotores` marca las filas con `calibracionFalla` y «Cargas» del atleta lo avisa junto al interruptor. Antes se entrenaba sin calibración sin ningún aviso. El atleta no ve este aviso (no puede actuar sobre él). Sin SQL.

## 2026-12-18 — Check-in en dos columnas (escritorio)
- `style`: desde `md`, el check-in reparte las preguntas en dos columnas (calorías, título y botón a todo el ancho; horas y peso, y ánimo y recuperación, lado a lado). En celular no cambia. Sin SQL.

## 2026-12-18 — Calibración de 1RM también en halterofilia
- `feat`: la serie de calibración previa a la primera serie vale ahora para ejercicios de **fuerza y halterofilia** (no para musculación). El entrenador la activa en «Cargas» del atleta para ambos tipos; `metaHalterofilia` aplica el factor a la carga del día calibrado y usa el 1RM de la primera calibración si no hay otro RM. La progresión de halterofilia se evalúa por fallos técnicos, así que el ajuste no altera el cierre del bloque. Sin SQL (la migración 68 ya sirve para ambos). Los ejercicios ya activados en halterofilia no existían: hay que activarlos.

## 2026-12-18 — Lista de atletas con panel lateral (escritorio)
- `style`: desde 1280 px, la búsqueda, los filtros («solo con novedades / alertas»), el contador y los cumpleaños van en un panel fijo a la izquierda y la lista de atletas empieza arriba, sin quedar empujada. En celular no cambia. Sin SQL.
## 2026-12-18 — Plan por semanas: fases y curva objetivo (migración 71)
- `set_plan_semanas(id, plan, meta, quitar)`: guarda fases por semana y objetivo de repeticiones e intensidad en `escalera.meta`; `set_progresion` los conserva. En la pantalla: fase por semana, objetivo editable y diferencia frente al plan.

## 2026-12-18 — Plan por semanas: zonas por día e INOL
- Cada día muestra sus repeticiones, intensidad media y reparto por zonas (<70, 70–80, 80–90, 90+). La semana muestra el INOL (reps / (100 − %)) frente al guardado.

## 2026-12-18 — Plan por semanas en el editor de rutina
- `admin/PlanSemanas.jsx` (perezoso, Recharts): semana a semana, porcentaje/series/repeticiones editables por día para fuerza y halterofilia, curvas «guardado» frente a «modificado», avisos (salto > 10 puntos, zona de Prilepin, descarga que no baja) y guardado con `set_plan_semanas` (migración 70). Sin SQL nuevo.

## 2026-12-18 — Mis datos más compacto en escritorio
- `style`: título, secciones (Medidas / Récords) y el botón «Ver mi resumen…» van en una sola fila en escritorio. Mis datos usa el ancho amplio desde 1280 px.
- `style`: en Récords del atleta, el ranking de 1RM queda a la izquierda y el detalle del ejercicio a la derecha desde 1280 px (en la ficha del entrenador, desde 1536 px; prop `dosColumnas` de `RecordsAtleta`). Sin SQL.

## 2026-12-18 — Entrenar el día con panel lateral (escritorio)
- `style`: desde 1280 px, `EntrenarDia` muestra a la derecha un panel fijo con el avance del día (barra y «n de total»), la lista de ejercicios con sus series (al tocar uno se baja a él) y el cierre del día (nota y «Terminar rutina»). Vale también para el entrenador que registra por el atleta. Los ejercicios van en una columna a 1280 px y en dos desde 1536 px.
- `style`: esa pantalla usa el ancho amplio (`CONTENIDO_ATLETA_AMPLIO`); el resto de pantallas del atleta no cambia. En celular no cambia nada. Sin SQL.

## 2026-12-18 — Ficha del atleta en dos zonas (escritorio)
- `style`: desde 1280 px la ficha tiene un panel fijo a la izquierda (datos, «Registrar entrenamiento» y navegación por pestañas y secciones) y a la derecha se ve UNA sección a la vez, abierta y sin bajar. En celular no cambia (pestañas y secciones apiladas).
- `style`: el contenido de la ficha usa el ancho amplio (`CONTENIDO_ADMIN_AMPLIO`). El Resumen reparte sus dos columnas desde 1536 px.
- `feat`: «Informe de 4 semanas» entra en el índice de Progreso. Nuevos `components/DosZonas.jsx` (reutilizable) y `lib/useMediaQuery.js`. Sin SQL.

## 2026-12-18 — Resumen mensual del atleta y barra lateral plegable
- `feat`: al entrar en un mes nuevo (con el check-in ya hecho) el atleta ve una vez el resumen del mes calendario anterior: sesiones, peso, mejoras de fuerza, sueño y, si tiene plan nutricional, calorías, con una conclusión y una meta. Sin SQL. Botón «Ver mi resumen de …» en Mis datos; el entrenador lo ve (cualquier mes) en la ficha › Progreso › Resumen mensual.
- `feat`: sin al menos 3 sesiones y 8 check-ins en el mes no se muestra (atletas nuevos).
- `feat`: la barra lateral de escritorio se pliega a solo iconos y recuerda la elección en el dispositivo.
## 2026-12-17 — Plan manual por semanas: base (migración 70)
- RPC `set_plan_semanas` y `routine_exercises.escalera = {"plan": [4 semanas]}` para fuerza y halterofilia. Los motores y la proyección leen el plan; `set_progresion` lo conserva. Con plan propio, cada día de fuerza lleva su propio ciclo (no usa el día autoridad). Falta la pantalla para editarlo.

## 2026-12-17 — Esquema de fuerza en «Ajustar» del asistente
- Migración 69: `crear_rutina_guiada` guarda `fuerza_esquema` y `fuerza_semana_inicial`. En la vista previa se elige el esquema y la semana de inicio; la proyección cambia al instante.

## 2026-12-17 — Proyección semana a semana en el generador
- `lib/proyeccion.js` y `components/ProyeccionRutina.jsx` (perezoso, Recharts): series, repeticiones e intensidad por semana (4, 8 o 12) y series por músculo. Solo lectura, sin SQL. Escenario «cumple todo».

## 2026-12-18 — Editor de rutina en dos zonas en escritorio
- `style`: desde 1280 px el editor muestra los días a la izquierda y un panel fijo a la derecha con configuración, objetivos, volumen semanal y copiar; en celular y tablet queda igual. Sin SQL.
## 2026-12-17 — Cardio por intervalos y registrado, estiramientos, rango visible y purga
- `feat`/`db`: cardio por intervalos (fuerte/suave/rondas) con cronómetro, y confirmación del atleta de cuántos minutos hizo (tabla `cardio_logs`, migración 65).
- `db`: 15 ejercicios de estiramiento (segundos) y movilidad (repeticiones) sin músculos asignados (migración 68).
- `feat`: el rango de repeticiones se ve siempre en el entrenamiento, aunque haya meta del día.
- `db`/`chore`: planchas, colgados y similares pasan a segundos; se borran variantes «con pausa» sin uso (migración 67) y el editor ya no ofrece activar la pausa. Consulta de repetidos en `supabase/revisar_ejercicios_repetidos.sql`.
## 2026-12-17 — Serie de calibración de 1RM (fuerza)
- `feat`/`db` (migración 68): el entrenador activa la calibración por atleta y ejercicio (Cargas). Antes de la primera serie el atleta calienta, hace 2 reps al 87 % y responde 3 preguntas; las cargas del día se ajustan entre −5 % y +5 %. Sin 1RM base, una subida por escalones de 3 reps da la referencia inicial. El motor exige a ese día la carga calibrada.

## 2026-12-16 — Alternativas y plantillas en el asistente
- `feat`: al ajustar un ejercicio se sugieren hasta 5 alternativas del mismo músculo principal, seguras y con el equipo del atleta.
- `feat`/`db`: plantillas propias (migración 64): guardar la propuesta ajustada sin datos del atleta y usarla con otro. El importador de alimentos pasa a generar la migración 65.

## 2026-12-16 — Ajustar la propuesta del asistente e importar alimentos de tiendas
- `feat`: en la vista previa del asistente, «Ajustar» cambia series, repeticiones, peso/RM/% y permite reemplazar el ejercicio antes de crear la rutina. Sin SQL.
- `feat`: `scripts/importar_alimentos.mjs` trae productos de D1 y Ara desde Open Food Facts a un CSV para revisarlos contra la etiqueta y genera el SQL solo con los aprobados.

## 2026-12-15 — Resumen en dos columnas en escritorio
- Desde 1280 px: indicadores a la izquierda y check-ins a la derecha.

## 2026-12-15 — Aviso de descarga en la lista
- La lista de atletas también avisa tras 6 semanas sin descarga.

## 2026-12-15 — Tope de casa en «Series → reps → peso»
- En opción B no supera el peso máximo declarado; en el tope suma repeticiones.

## 2026-12-15 — Entrenar: un ejercicio abierto a la vez
- Se despliega el ejercicio en curso; los demás quedan en una línea.

## 2026-12-15 — Informe completo
- Series hechas, peso, calorías y 3 conclusiones con reglas fijas.

## 2026-12-15 — Resumen con 4 indicadores
- Entrenos, récords, peso y calorías arriba; máximo 3 avisos visibles; el resto plegado.

## 2026-12-15 — Entreno más compacto
- Cargas: un día a la vez y detalle al tocar cada ejercicio. Volumen plegado.
## 2026-12-15 — Ficha del atleta más ligera
- Nutrición y secciones de Progreso plegables, informe primero, check-ins compactos y «Nueva rutina» plegada.

## 2026-12-15 — Informe de 4 semanas (primera versión)
- Ficha del atleta → Progreso: cumplimiento, fuerza, bienestar y notas. Sin SQL.

## 2026-12-15 — Progresión «Series → reps → peso»
- Nuevo motor `triple` (`lib/motores/triple.js`), migración 63. 
- Aviso al entrenador tras 6 semanas sin descarga (no la activa solo).

## 2026-12-06 · El menú del atleta sigue las calorías del día (días libres)
- **fix/feat:** el menú ya no era el mismo todos los días en teoría pero sí en la práctica: el objetivo de un día libre (con reducción de carbohidratos del plan) se calculaba pero el menú no cambiaba, y la pantalla decía «te pasas». Ahora `lib/menuDelDia.js` recalcula los gramos con `calcularGramos` (macros base vs. del día, se aplica la diferencia) solo en días con objetivo distinto; cada comida toma como presupuesto su menú ya ajustado. En días de entreno o trabajo no cambia nada.
- **fix:** el reajuste automático usaba el nombre `fijo`, que ya existía para los gramos fijados por el entrenador (`gramos_fijos`) y lo pisaba; ahora el bloqueo del atleta se llama `bloqueado` y los alimentos fijados por el entrenador no se reajustan.
- **Sin migración.** El tope de «de hoy en adelante» usa el menú del día más exigente de la semana y el presupuesto de cada estado.
- **Verificado:** `npm run build`; lógica con un plan de ejemplo (día de entreno sin cambios; día libre: proteína 180 y grasas 70 iguales, carbohidratos 270→179, presupuesto por comida = menú del día). **Sin verificar:** pantallas, Supabase real, planes reales con `dias_entrena`/`dias_trabaja`.
- **Riesgos/deuda:** si el plan no tiene días configurados (`dias_entrena`/`dias_trabaja`) no hay día libre y no se ajusta; las kcal del plan y las del menú pueden diferir unas decenas (viene de antes); el reemplazo guardado «de hoy en adelante» conserva sus gramos en días de otro tipo.

---

## 2026-12-06 · Nutrición del atleta: la comida se reajusta sola
- **feat:** al quitar un alimento, los demás de esa comida suben para mantener sus kcal (tope ×2); al agregar o ajustar uno, los demás bajan (mínimo 30 %). La tarjeta muestra «Ajustado… (antes X g)» y, si no se llega, cuánto queda por debajo. «Agregar» muestra cómo quedan los demás antes de guardar. Se quitó la sugerencia manual de «cuánto bajar» (ya no hace falta).
- **Sin migración.** Es un cálculo al mostrar (`ajustarAlPresupuesto` en `lib/reemplazos.js`); no se guardan filas nuevas. Reemplazos y extras quedan «fijos»; los del menú sin tocar son «ajustables». El tope de agregar considera a los ajustables en su mínimo.
- **Verificado:** `npm run build`; lógica pura con ejemplos (quitar uno, quitar dos con tope ×2, agregar, idempotencia, tope). **Sin verificar:** pantallas en navegador/celular, Supabase real, cola offline.
- **Riesgos/deuda:** el ajuste es proporcional (quitar el pollo sube el arroz, no reparte por macro); los factores 0,3 y 2 son criterio propio; el atleta no ve el cálculo guardado (el entrenador tampoco: solo ve sus cambios, no los ajustes automáticos).

---

## 2026-12-06 · El entrenador administra los récords de un atleta
- **db (migración 61, aplicar ANTES del código):** `routine_logs.excluir_de_records` (oculta una serie de récords sin borrarla; el atleta no puede tocarla), RPC `excluir_series_de_records`, tabla `athlete_manual_records` (marcas anotadas por el entrenador; el atleta las lee), vistas `v_athlete_prs`/`v_best_reps_by_weight` con las marcas manuales, las series excluidas y la columna `es_manual`, y `marcas_base_motor` que ignora las series excluidas. Sin `drop` ni `delete`; se puede repetir. **Sin borrar `routine_logs`** (invariante 33).
- **feat (entrenador):** en Progreso › Récords, «Administrar récords»: anotar un récord (ejercicio, peso, repeticiones, fecha, nota), borrarlo, y quitar/restaurar series de los récords (las 30 más pesadas del ejercicio).
- **feat (atleta):** ve esas marcas en Récords con «anotado por tu entrenador»; las gráficas de evolución las incluyen. Lo anotado por el entrenador no cuenta como novedad.
- **Verificado:** PostgreSQL 16 local con esquema + migraciones 02–61 (la 61 aplicada dos veces): atleta no puede marcar series ni escribir marcas manuales ni llamar la RPC; admin excluye/restaura (idempotente), anota (nota recortada) y borra; el PR cambia al excluir y al anotar; otro atleta no ve ni borra; rechazo de nota corta, peso 0 e isométrico; `npm run build`; validación pura con ejemplos. **Sin verificar:** pantallas en navegador/celular, Supabase real, la marca base de los motores con datos (solo se añadió una condición).
- **Riesgos/deuda:** una serie excluida sigue contando para «última vez», progresión y volumen (decisión); las marcas manuales no alimentan los motores; los isométricos no se anotan a mano; la lista de series muestra solo las 30 más pesadas; `user_exercise_state` no se recalcula al excluir (solo `cargar_records_en_estado()` a mano).

---

## 2026-12-06 · Nutrición del atleta: tope de calorías por comida
- **feat:** el atleta ya no puede subir las calorías del día. Cada comida tiene como tope las kcal que armó el entrenador: «Agregar» muestra cuántas kcal le caben, propone la cantidad que cabe y bloquea pasarse; si no cabe, dice cuántos gramos bajar de qué alimento. Nuevo «Ajustar cantidad» (mismo alimento, menos gramos) en «Cambiar». «Cambiar», «Volver a poner» y «Volver al original» también respetan el tope. Un cambio «de hoy en adelante» se valida contra hoy y contra mañana. Se quitó el texto que invitaba a agregar para llegar al objetivo.
- **Sin migración ni dependencias.** Lógica en `lib/reemplazos.js` (`topeKcalDeComida`, `gramosQueCaben`, `sugerenciasDeBajada`...).
- **Verificado:** `npm run build`; lógica pura con ejemplos (presupuesto, comida llena, quitar y agregar, «hoy» vs «en adelante», sugerencias de bajada). **Sin verificar:** pantallas en navegador/celular, Supabase real, cola offline.
- **Riesgos/deuda:** la regla es solo de pantalla (la base no la impone; falta un trigger en `meal_swaps`). Menús con alimentos sin macros no permiten cambiar ni agregar. El tope es por comida (no se pueden mover kcal entre comidas) y el extra se liga por nombre de comida.

---

## 2026-12-05 · Nutrición del atleta: agregar y quitar alimentos de sus comidas
- **db (migración 60, aplicar ANTES del código):** `meal_swaps` gana `accion` (`reemplazar` por defecto, `quitar`, `agregar`) y `ajuste_id`; `alimento_original` admite null; check de coherencia; el trigger `calcular_reemplazo` valida el extra que se quita; RPC `buscar_alimentos_agregar(texto)`. No cambia ni borra datos y se puede repetir.
- **feat (atleta):** en Nutrición, cada comida tiene «Agregar alimento» (cualquier alimento del catálogo, cantidad en gramos, vista previa de lo que aporta y de cómo queda el día, «solo hoy» o «de hoy en adelante») y cada alimento tiene «Quitar». Lo agregado se marca «Agregado por ti» y suma en los totales; lo quitado sale de los totales y queda en «Quitaste de esta comida» con «Volver a poner». El total del día ahora dice cuánto **falta (o sobra)** para el objetivo de hoy, con los macros que faltan.
- **feat (entrenador):** «Cambios de alimentos del atleta» y las novedades muestran «agregó…» y «quitó…».
- **refactor:** `SelectorAlcance` y `FilaAlimentoCatalogo` se extrajeron de `CambiarAlimento` para reutilizarlos.
- **Verificado:** PostgreSQL 16 local con las migraciones 02–59 y la 60 (aplicada dos veces): compatibilidad con inserciones de la app vieja (sin `accion`), recálculo de macros (el cliente no puede falsearlos), rechazo de combinaciones inválidas, quitar un extra propio (y rechazo si es ajeno, inexistente o no es «agregar»), solo-inserción y aislamiento entre atletas (RLS), buscador (máx. 30, sin cocidos ni inactivos, con y sin tilde, anon sin permiso) y cascada. Lógica pura: 33 comprobaciones (vigencia «solo hoy» frente a «en adelante», lo más reciente gana, reemplazo+quitar, quitar extra, volver a poner, totales). Pantalla con jsdom y Supabase simulado: buscar, elegir, cantidad, vista previa, agregar, quitar el extra, quitar y volver a poner, cena sin alimentos, sin conexión y solo lectura; `npm run build`. **Sin verificar:** navegador/celular real ni Supabase real; la cola offline con IndexedDB real.
- **Riesgos/deuda:** los extras se ligan a la comida por su NOMBRE (como los reemplazos): si el entrenador la renombra, dejan de verse. «Volver a poner» devuelve el alimento original del menú (no un reemplazo anterior). Agregar solo permite gramos (no unidades). El objetivo que se muestra es el del día según el plan; lo que el atleta come fuera de las comidas armadas no se registra. Si se sube el código sin aplicar la 60, la lista de cambios del atleta falla al leer las columnas nuevas (la pantalla sigue, sin reemplazos): por eso el SQL va primero.

## 2026-12-05 · Ficha del atleta en cinco pestañas por tarea
- **refactor:** Resumen, Entreno, Progreso, Nutrición y Ficha. La cabecera deja nombre, correo y edad; nacimiento y estatura pasan a «Ficha». Descarga, ciclos, bloques y periodos nacen plegados. Check-ins: 4 a la vista. Sin migración ni dependencias.
- **feat:** aviso de lesiones activas en el panel del Resumen.
- **Verificado:** sintaxis e imports con esbuild; ficha en Chromium a 360 px con datos y rutas simulados (5 pestañas sin desborde, aviso de lesión, 4 check-ins, plegables que se abren desde panel y chips); avisos y novedades con ejemplos. **Sin verificar:** `npm run build`, Supabase real, gráficas, celular real.
- **Riesgos/deuda:** las secciones plegadas siguen cargando sus datos al abrir la pestaña.

---

## 2026-12-05 · Editor de rutinas: ordenar arrastrando y mover/copiar ejercicios a otro día
- **db (migración 59, aplicar ANTES del código):** RPC `reordenar_ejercicios_dia` (reordena en una sola operación atómica; los ejercicios de la otra opción A/B o bloque conservan su posición) y `mover_ejercicios_a_dia` (mueve o copia a otro día de la MISMA rutina). Solo funciones nuevas, solo admin; sin cambios de tablas ni borrados. **Ojo con el número:** el remoto ya tenía una 58 (`peso_checkin_corregido`), por eso esta es la 59.
- **feat:** botón «Ordenar arrastrando» en cada día con 2 o más ejercicios: cada tarjeta muestra un asa para arrastrarla (dedo o ratón; teclado ↑/↓ sobre el asa); las tarjetas se pliegan al entrar; se guarda al soltar y, si falla, la lista vuelve a como estaba. Las flechas ↑/↓ siguen en el modo normal.
- **feat:** en «Seleccionar varios», nuevos «Mover a…» y «Copiar a…» con selector de día destino; llegan al final del otro día con su opción, bloque y prescripción.
- **Sin dependencias nuevas** (el arrastre es código propio: `lib/ordenArrastre.js`, `lib/useOrdenArrastrable.js`, `admin/ListaOrdenable.jsx`).
- **Verificado:** PostgreSQL 16 local (migraciones 02–59, la 59 aplicada dos veces): reordenar conserva en su sitio los ejercicios de la otra opción, resuelve órdenes repetidos y devuelve 0 si no hay cambios; mover deja las series ligadas y una sola foto de versión; copiar conserva la prescripción y NO copia `motor_desde` ni series; errores (otra rutina, mismo día, días mezclados, lista vacía, inexistentes), atleta (42501) y anon sin permiso. Cuentas del arrastre: 14 comprobaciones. Pantalla con jsdom y Supabase simulado (posiciones simuladas): arrastre de 150 px, guardado optimista, error que revierte, teclado, mover, copiar y error al mover; `npm run build`. **Sin verificar:** arrastrar con el dedo en un celular real (eventos táctiles, desplazamiento automático y foco tras mover con teclado: jsdom no permite comprobarlos) ni Supabase real.
- **Riesgos/deuda:** el arrastre solo funciona dentro de una misma lista (no entre opción A y B ni entre bloques; para eso se usa «Mover a…» u otras acciones). Mover y copiar son solo a días de la misma rutina. Las flechas ↑/↓ siguen siendo no atómicas (podrían migrarse a la nueva RPC).

## 2026-12-05 · Documentación al día
- **docs:** el dueño confirma que todas las migraciones del README de SQL están aplicadas y que el hosting es solo Cloudflare. Se quitan del backlog el modo offline para series (ya implementado) y el cronómetro de descanso (descartado).
- **Verificado:** en el código, serie, cierre, día realizado, check-in y reemplazo de alimento usan `registrar()`. **Sin verificar:** Supabase real ni el modo sin conexión en un celular.

---

## 2026-12-05 · Corregir el peso de un check-in
- **db (migración 58, aplicar ANTES del código):** `daily_check_ins.peso_corregido_en` y `peso_original_kg`, llenadas por trigger. Aditiva.
- **feat:** en las mediciones del atleta, el entrenador cambia o deja vacío el peso de un check-in con confirmación; las gráficas lo marcan como corregido.
- **Verificado:** migración 58 dos veces en PostgreSQL 16 local con `auth` simulado (atleta no puede corregir ni fingir la marca; admin corrige; original conservado; rango); lógica con tsx; ESLint en los archivos tocados. **Sin verificar:** `npm run build`, pantallas, Supabase real.
- **Riesgos/deuda:** la lista muestra los últimos 60 check-ins con peso o corregidos; no hay historial de correcciones intermedias; el resto del check-in no se edita.

---

## 2026-12-05 · Gráficas de peso con ambos orígenes y su autor
- **feat:** atleta y entrenador ven Tendencia (nueva para el entrenador), Oscilación y Evolución con los pesos de mediciones y de check-ins; punto relleno = entrenador, hueco = atleta, con leyenda y autor al tocar. Si un día hay dos, se dibujan ambos y se calcula con el del entrenador. Sin migración.
- **Verificado:** lógica pura con tsx (fechas repetidas, dos pesos el mismo día, cálculos sin cambios, sin mutar datos); ESLint en los archivos tocados. **Sin verificar:** `npm run build`, las gráficas en pantalla, Supabase real.
- **Riesgos/deuda:** el entrenador ve las últimas 30 mediciones y los últimos 60 check-ins con peso, así que los rangos de fechas pueden no coincidir; el "peso actual" del resumen del entrenador sigue siendo solo el oficial.

---

## 2026-12-05 · Rotación de accesorios al empezar un bloque
- **feat:** panel «Rotar accesorios» en «Cargas y progresión»: propone reemplazos para aislados (A y B), primero los no hechos en 12 semanas; cada cambio se confirma. Sin migración.
- **Verificado:** `proponerRotacion` con la biblioteca de las migraciones (341 ejercicios; los 128 aislados no básicos tienen propuesta) y casos de equipo, articulaciones, lista negra y filas que no rotan; en PostgreSQL 16 local, reemplazo de una fila B: la serie y el récord del ejercicio anterior se conservan; ESLint en los archivos tocados. **Sin verificar:** `npm run build`, el panel en pantalla, Supabase real.
- **Riesgos/deuda:** «Mantener» no se recuerda al cerrar el panel; las notas de la fila se conservan y pueden referirse al ejercicio anterior; equipo y articulaciones se deducen en parte por nombre.

---

## 2026-12-05 · Hipertrofia: respeta el peso máximo de casa
- **feat:** en filas de la opción B con motor de hipertrofia la meta no supera `athlete_equipment.peso_max_kg` (casa); si el siguiente salto lo supera se propone el tope exacto y, en el tope, se progresa en repeticiones. Aplica también a la meta de descarga y a las alertas de la lista. Sin migración.
- **Verificado:** casos concretos con tsx (llegar al tope, progresar en repeticiones, peso anotado por encima, bajadas del 10 %, descarga, alertas); sin tope, 36 000 sesiones aleatorias dan igual que el motor anterior; ESLint en los archivos tocados. **Sin verificar:** `npm run build`, pantallas, Supabase real, modo sin conexión.
- **Riesgos/deuda:** con mancuernas se asume que se anota el peso de una; el peso que escribe el atleta no se bloquea (solo la meta); las copias sin conexión antiguas no traen el tope hasta volver a cargar con señal.

---

## 2026-12-05 · Editor de rutinas: seleccionar varios ejercicios para quitarlos
- **feat:** en cada día con 2 o más ejercicios aparece «Seleccionar varios». Con el modo activo, cada tarjeta muestra una casilla (en lugar de las flechas ↑/↓), hay «Todos / Ninguno», un contador «N de M seleccionados» y «Quitar seleccionados» (con confirmación que lista los nombres) o «Cancelar». Funciona con opciones A/B (solo lo que se ve) y con rutinas híbridas (ambos bloques).
- **Cómo borra:** una sola instrucción (`delete ... in (...)`), todo o nada. Sin SQL.
- **Verificado:** en PostgreSQL 16 local (migraciones 02–56): borrar 3 de 4 ejercicios de una vez devuelve los 3, deja UNA sola foto de la versión anterior (con los 4), conserva las 3 series ya registradas (quedan sin vínculo a la rutina) y el atleta no puede borrar. Pantalla probada con jsdom y Supabase simulado: casillas, Todos/Ninguno, confirmación rechazada (no borra), error de la base (conserva lo marcado y avisa), éxito (la lista pasa de 4 a 2 sin recargar la página, ~100 ms con latencia simulada), Cancelar; `npm run build`. **Sin verificar:** navegador real ni Supabase real.
- **Riesgos/deuda:** las filas marcadas pierden sus cambios sin guardar al quitarse (la confirmación las lista por nombre). Reordenar sigue siendo con flechas (↑/↓, intercambio de `orden` en dos escrituras no atómicas): arrastrar requeriría una función SQL atómica nueva (propuesta pendiente).

## 2026-12-04 · Plan nutricional: se quita «Estado calórico» del formulario
- **feat:** en «Definir plan» (`ConfiguradorPlan`) desaparece el bloque «Estado calórico» (el texto automático con configuración completa y el selector «Estado calórico (opcional)» manual). Era redundante con el «Objetivo físico» (déficit / recomposición / volumen) de arriba.
- **Comportamiento al guardar (sin SQL):** con configuración completa, `objetivo_calorico` se sigue guardando solo (déficit / superávit / normocalórica, comparando calorías y gasto) para que lo sigan mostrando la tarjeta del plan, el panel y el historial. Sin configuración completa (modo manual) ya no hay forma de elegirlo: se guarda vacío y esas pantallas simplemente no lo muestran.
- **No cambia:** el «Estado calórico» de las mediciones (`metrics.estado_calorico`) y su resumen en Mediciones.
- **Verificado:** `npm run build`; formulario probado con jsdom (sin el bloque, «Objetivo físico» intacto, y el guardado envía `p_objetivo` = déficit/superávit según el caso y vacío en modo manual). **Sin verificar:** pantalla en navegador real.
- **Riesgos/deuda:** las pantallas que muestran el estado del plan (tarjeta, panel, historial) siguen mostrándolo; si también te resulta redundante con el objetivo físico, se puede quitar de ahí aparte.

## 2026-12-04 · Armar comidas por cantidades (segunda forma)
- **feat:** en «Comidas del día», «Armar con mi lista» pasa a «Armar comidas automáticamente» con dos pestañas: «Con mi lista» (igual que antes) y «Por cantidades». En la segunda das cuántas proteínas, carbohidratos, grasas, verduras y frutas quieres para el día (por defecto 3/2/1/2/1) y la app escoge los alimentos del catálogo; ves la lista (Fijar / Cambiar / Otra combinación) y «Generar propuesta» usa el mismo motor y el mismo borrador sin guardar.
- **Archivos:** `src/lib/elegirAlimentos.js` (lógica pura nueva), `src/admin/ArmarPorCantidades.jsx` (nuevo), `src/admin/ArmarComidas.jsx` (pestañas y generación compartida), `src/lib/estilos.js` (`claseToggle`). **Sin SQL.**
- **Verificado:** con el catálogo base de las migraciones (291 alimentos activos) y un plan de ejemplo, 800 elecciones con cantidades 3/2/1/2/1, 2/2/1/2/1 y 4/3/2/3/2: cantidades exactas, sin repetidos, las tres comidas siempre generadas; misma semilla da el mismo resultado; fijar, cambiar y avisos de cobertura; pantalla probada con jsdom y Supabase simulado; `npm run build`. **Sin verificar:** navegador real ni tu Supabase real (tu catálogo puede diferir).
- **Riesgos/deuda:** la clasificación por comida es una heurística por nombre (puede escoger algo poco habitual para una comida): por eso hay vista previa con «Cambiar». Con 1 proteína y 1 base no se pueden cubrir las 3 comidas (la vista previa lo avisa). Si un grupo tiene más de 150 alimentos solo se usan los primeros 150 por nombre. `claseToggle` está duplicada en otros archivos (`ObjetivosVolumen`, `CargasAtleta`, `EditorRutina`): conviene migrarlos a `lib/estilos.js`.

## 2026-12-04 · Asistente: respuestas guardadas por atleta
- **db (migración 57, aplicar ANTES del código):** tabla `athlete_assistant_prefs` con RLS solo administrador. Aditiva.
- **feat:** el asistente precarga nivel, articulaciones (guardadas más lesiones activas) y cardio, y los guarda al crear la rutina.
- **Verificado:** esquema y migraciones 02–57 en PostgreSQL 16 local con `auth` simulado (57 dos veces; admin upsert; atleta y anon sin acceso; CHECK); lógica con tsx; ESLint (sintaxis y `no-undef`) en los archivos tocados. **Sin verificar:** `npm run build`, pantallas, Supabase real.
- **Riesgos/deuda:** una zona que entró por una lesión queda guardada al crear la rutina; si la lesión se cierra, hay que desmarcarla a mano. Los valores permitidos están duplicados en JS y en los `CHECK`.

---

## 2026-12-04 · Asistente: equilibrio por patrones de movimiento
- **feat:** el asistente deduce el patrón de cada compuesto por el nombre (`lib/patrones.js`), evita repetirlo en el día, lo reparte en la semana y avisa si hay mucho más empuje que tracción o falta sentadilla/zancada o bisagra. Sin migración.
- **fix:** el asistente ya no elige solo las variantes «· con pausa» (migración 56); si el entrenador la pone en «incluir», se usa. Reemplaza la nota anterior según la cual bastaba la penalización por nombre.
- **Verificado:** 60 combinaciones con la biblioteca exportada más variantes simuladas (patrones repetidos en un día: 52 de 696; antes 120 de 652); pruebas previas del asistente y motores con tsx (una aserción de equipo ahora admite goblet en casa con mancuernas); sintaxis y `no-undef` con ESLint en `src/` (único aviso: `IDBKeyRange`, global del navegador). **Sin verificar:** `npm run build`, pantallas, Supabase real.
- **Riesgos/deuda:** el patrón sale del nombre (criterio propio); un ejercicio renombrado o nuevo puede quedar sin clasificar.

## 2026-12-04 · Variante «con pausa» como ejercicio propio (reemplaza el interruptor)
- **db (migración 56, aplicar ANTES del código):** `exercises.variante_de_id` (una variante por ejercicio) y RPC `crear_variante_pausa` / `cambiar_variante_pausa` (solo admin). Solo `drop constraint` de su propia restricción (repetible); sin delete. Las columnas `pausa_estiramiento` / `con_pausa` se conservan como legado.
- **feat:** en el editor, «¿Con pausa en el máximo estiramiento? Sí/No» se reemplazó por «Variante del ejercicio: Normal / Con pausa». «Con pausa» crea (si no existe) y usa el ejercicio «<nombre> · con pausa» de la biblioteca: el nombre se ve en rutina, entreno, Récords y Cargas, y los récords se separan solos. Filas antiguas con pausa: se pasan a la variante o se apaga la marca.
- **fix:** el asistente (opción B de casa) ya no marca filas con la pausa antigua: la pide en la nota.
- **Verificado:** migraciones 02–56 en PostgreSQL 16 local (crear, idempotencia, cambiar a variante y volver, fila antigua, isométrico/halterofilia/variante de variante/nombre repetido rechazados, atleta y anon sin permiso; 56 aplicada dos veces); editor probado con jsdom y Supabase simulado; `npm run build`. **Sin verificar:** pantallas en un navegador real ni Supabase real.
- **Riesgos/deuda:** cambiar de variante reinicia peso inicial, RM y % del RM de esa fila; las series antiguas «con pausa» NO se pasan a la variante nueva (queda decisión del entrenador); si se renombra el ejercicio normal, la variante no cambia de nombre; la biblioteca no tiene aún un botón propio «Crear variante» (se crea desde la fila de la rutina).

## 2026-12-04 · Editor de rutinas: cambios que no se reflejaban hasta recargar
- **fix:** `EditorRutina.jsx` usaba `fallo(...)` sin definirla (la borró por accidente el commit `e5137f0`). Al agregar, quitar, reemplazar o guardar, el cambio SÍ llegaba a la base, pero `aplicar` lanzaba `ReferenceError` antes de recargar: la pantalla no se actualizaba y el botón quedaba en «Guardando...». Se restauró el helper.
- **fix:** `guardar` (ejercicio) y `guardarDia` liberan el botón con `try/finally`, así un error inesperado ya no lo deja en «Guardando...».
- **Verificado:** `npm run build` sin errores; chequeo `no-undef` sobre `src/` sin hallazgos. **Sin verificar:** prueba manual en pantalla ni Supabase real.
- **Riesgos/deuda:** `fallo` también está duplicada en `BloqueCardio.jsx`; convendría moverla a `src/lib/`.

## 2026-12-04 · Historial de bloques y sesiones omitidas
- **db (migración 55, aplicar ANTES del código):** tabla `routine_blocks` con RLS de solo lectura y trigger en `routines`. Sin drop de datos ni delete.
- **feat:** sección «Bloques» en la ficha del atleta: semanas de cada bloque, sesiones hechas y omitidas.
- **Verificado:** migraciones hasta la 55 en PostgreSQL 16 local (trigger al activar, cambiar y reactivar; RLS); lógica con tsx; sintaxis de `src/`. **Sin verificar:** `npm run build`, pantallas, Supabase real.
- **Riesgos/deuda:** el historial empieza al aplicar la migración; se compara con los días actuales de la rutina (si cambias los días, cambia el conteo pasado).

## 2026-12-04 · Asistente: objetivo, nivel, articulaciones y topes de volumen
- **feat:** objetivo halterofilia, nivel de experiencia, articulaciones a cuidar (preseleccionadas desde las lesiones activas), topes de series semanales, recorte por duración y orden por exigencia. Sin migración.
- **feat:** la fuerza base nace con el motor de fuerza (salvo en hipertrofia) y arranque, envión y despegues con el de halterofilia.
- **fix:** el motor de fuerza sin marca usa el peso inicial del ejercicio.
- **Verificado:** 192 combinaciones con la biblioteca real; rutinas generadas guardadas y activadas en PostgreSQL 16 local; sintaxis de `src/`. **Sin verificar:** `npm run build`, pantallas, Supabase real.
- **Riesgos/deuda:** contraindicaciones por nombre (criterio propio, no médico); umbrales y tiempos estimados son criterio propio; con articulaciones marcadas puede quedar un músculo sin ejercicio (se avisa).

## 2026-12-04 · Alertas de progresión en la lista de atletas
- **feat:** la lista del entrenador muestra ejercicios estancados (2 o más sesiones) o con 3 o más fallos técnicos, con filtro «Solo con alertas de progresión». Sin migración.
- **Verificado:** pruebas de lógica con node y sintaxis de `src/`. **Sin verificar:** `npm run build`, pantallas, consultas contra Supabase real.
- **Riesgos/deuda:** se calculan en el navegador con 120 días de series; con muchos atletas convendrá pasarlas a una función de la base. No hay botón para descartar una alerta.

## 2026-12-04 · Cardio semanal en el asistente
- **db (migración 54, aplicar ANTES del código):** `routine_day_completions.bloques_cardio`; reemplaza (con `drop constraint`) la regla de «al menos 1 ejercicio» por una que también admite cardio. No borra filas.
- **feat:** 0–7 días de cardio con objetivo, impacto y momento; lo exigente no se pone antes de pierna pesada o halterofilia; pulsaciones según la edad; opción B de casa; con mucho cardio se quita volumen aislado de pierna.
- **fix:** un día solo de cardio ya se puede terminar.
- **Verificado:** migraciones hasta la 54 en PostgreSQL 16 local (crear, activar y terminar un día de cardio); 135 combinaciones del asistente; sintaxis de `src/`. **Sin verificar:** `npm run build`, pantallas, cola sin conexión en un teléfono, Supabase real.
- **Riesgos/deuda:** minutos, zonas y umbrales son criterio propio; el atleta no registra datos de cada sesión de cardio; los días propios cuentan en el progreso semanal.

## 2026-12-04 · Inventario de equipo y opción B de casa
- **db (migración 53, aplicar ANTES del código):** tabla `athlete_equipment` con RLS (lee el atleta lo suyo; escribe solo admin). Sin drop de datos ni delete.
- **feat:** sección «Equipo» en la ficha del atleta; el asistente arma A y B según el inventario y respeta rack, banco y barra de dominadas; con tope de peso en casa: unilaterales, 12–20 reps, nota de bajada lenta y pausa en compuestos.
- **Verificado:** migraciones hasta la 53 en PostgreSQL 16 local (RLS) y generador probado con la biblioteca de 341 ejercicios; sintaxis de `src/`. **Sin verificar:** `npm run build`, pantallas, Supabase real.
- **Riesgos/deuda:** los requisitos de equipo se deducen del nombre; el motor de hipertrofia no conoce el tope de peso (puede sugerir más de lo que hay en casa); el inventario no modifica rutinas ya creadas.

## 2026-12-03 · Bloque de 4 semanas común a la rutina
- **db (migración 52, aplicar ANTES del código):** `routines.bloque_inicio`, trigger al activar, relleno de las rutinas activas y `marcas_base_motor` actualizada. Sin drop ni delete.
- **feat:** fuerza y halterofilia descargan la misma semana; «Cargas y progresión» muestra la semana y permite empezar un bloque nuevo.
- **Verificado:** migraciones hasta la 52 en PostgreSQL 16 local y pruebas de lógica con node. **Sin verificar:** `npm run build`, pantallas, Supabase real.
- **Riesgos/deuda:** al empezar un bloque, el Training Max se recalcula desde las series (los incrementos de ciclo no reflejados en un récord se pierden); no hay historial de bloques ni sesiones marcadas como omitidas.

## 2026-12-03 · Marca de partida automática en fuerza y halterofilia
- **db (migración 51, aplicar ANTES del código):** función de solo lectura `marcas_base_motor()`. Sin drop ni delete.
- **fix:** un atleta o ejercicio nuevo ya no queda sin peso para siempre ni hace falta ejecutar `cargar_records_en_estado()`; las series de más de 10 reps ya no inflan el Training Max si hay series más cortas.
- **Verificado:** migraciones hasta la 51 en PostgreSQL 16 local (historial previo, calibración, aislado, RLS); pruebas de lógica con node. **Sin verificar:** `npm run build`, pantallas, Supabase real.
- **Riesgos/deuda:** el límite de 10 reps es criterio propio; una marca antigua muy alta (antes de una lesión) se sigue usando; los ejercicios ya en ciclo pueden ver cambiar su peso sugerido al aplicar esto.

## 2026-12-03 · Corte definitivo: se retiran los sistemas de progresión anteriores
- **db (migración 50, aplicar y subir el código enseguida):** convierte los ejercicios asignados (`doble` → hipertrofia; `escalera` → fuerza o, sin 1RM, hipertrofia), guarda respaldo, agrega `motor_desde`, quita `doble`/`escalera` del CHECK y de `set_progresion` y recarga récords. No borra series ni récords.
- **refactor:** se eliminó el código de rango de repeticiones y fuerza simple; el asistente crea ejercicios con motor de hipertrofia. La progresión `carga` de isométricos se conserva.
- **fix:** en hipertrofia el último peso usado manda sobre el peso inicial.
- **Verificado:** migraciones hasta la 50 en PostgreSQL 16 local con ejercicios asignados (conversión, respaldo, RLS, copias); pruebas de lógica con node; sintaxis de `src/`. **Sin verificar:** `npm run build`, pantallas, Supabase real.
- **Riesgos/deuda:** los convertidos a fuerza pasan a tener 4 series mínimo; sin 1RM no hay peso sugerido; una app sin actualizar puede mostrar los convertidos sin meta.

## 2026-12-03 · Motores V2 en la rutina (fase 2)
- **db (migración 49, aplicar ANTES del código):** `progresion_tipo` admite `hipertrofia`, `fuerza` y `halterofilia`; `set_progresion` actualizado; columna `routine_logs.fallos`. Solo `drop constraint` (recreado).
- **feat:** selector de motor con sugerencia en el editor y en Cargas; meta del día calculada por el motor; campo de fallos en halterofilia; alertas en Cargas. Los ejercicios sin motor siguen igual.
- **Verificado:** migraciones hasta la 49 en PostgreSQL 16 local (guardar motor, copiar rutina y día, permisos, fallos); 32 + 13 comprobaciones de lógica; sintaxis de `src/`. **Sin verificar:** `npm run build`, pantallas, offline real, Supabase real.
- **Riesgos/deuda:** copiar una rutina reinicia el ciclo y el Training Max vuelve al récord; cambiar el RM de referencia recalcula los bloques; sin señal, series de días anteriores sin subir pueden no contar; una serie con 0 repeticiones logradas no se puede anotar; el asistente aún crea progresión anterior.

## 2026-12-03 · Motores de progresión V2 (fase 1) y app sin RPE
- **db (migración 48, aplicar ANTES del código):** tabla `user_exercise_state` con RLS y función `cargar_records_en_estado()`, que la llena con los récords de `routine_logs`. Sin drop ni delete.
- **feat:** `src/lib/motores/` (doble progresión, ciclos con Training Max, halterofilia con fallos técnicos, alertas). Aún no la usa ninguna pantalla.
- **refactor:** se quitó el RPE del editor, la pantalla de entrenar, récords, historial, asistente y semana de descarga; se eliminó `lib/rpe.js`. No se borran datos antiguos.
- **Verificado:** esquema + migraciones 02–48 en PostgreSQL 16 local (con un sustituto mínimo de `auth`), carga de récords, repetición y lectura con RLS; 32 comprobaciones de los motores con `node`; sintaxis de `src/`. **Sin verificar:** `npm run build`, pantallas, Supabase real.
- **Riesgos/deuda:** el 1RM con muchas repeticiones se infla (Epley); `peso_trabajo_kg` nace del récord y puede ser alto para trabajar; la Edge Function de IA (en pausa) todavía lee RPE.

## 2026-12-02 · La PWA instalada detecta versiones nuevas sin abrirla en el navegador
- **Sin SQL ni migración.** Un solo archivo de código: `components/AvisoActualizacion.jsx`.
- **fix (PWA):** el aviso buscaba versión nueva solo con `visibilitychange` y un temporizador que el celular congela en segundo plano, y «Después» ocultaba el aviso hasta relanzar la app (en una app instalada puede tardar días). Ahora pregunta al servidor al registrar, cada hora y al volver a primer plano (`visibilitychange`, `pageshow`, `focus`, `online`; máx. 1 vez cada 30 s), con limpieza de listeners; «Después» solo lo oculta y reaparece al volver a la app pasados 10 min. Se mantiene `registerType: 'prompt'` (la recarga sigue siendo decisión del atleta).
- **Docs:** `AGENTS.md` (invariante 6), `docs/ARQUITECTURA.md` (9b), `docs/REQUERIMIENTOS.md`.
- **Verificado:** `npm run build` OK; leí el `sw.js` generado (tiene el manejador de `SKIP_WAITING`, sin `clientsClaim`) y el código de `workbox-window`/`vite-plugin-pwa` (al registrar, una versión ya en espera dispara el aviso). **Sin verificar:** nada en un iPhone/Android real ni los encabezados de caché de tu dominio en Cloudflare (comprueba con `curl -I https://TU-DOMINIO/sw.js`).
- **Riesgos/deuda:** en iOS un app congelada solo despierta cuando el atleta la abre; hasta entonces no hay forma de actualizarla (no hay sincronización en segundo plano). El aviso puede aparecer en medio de un entrenamiento al volver a la app: «Después» lo oculta 10 min.

## 2026-12-02 · Eliminar ejercicios (admin) y más opciones en el asistente de rutina
- **Sin SQL ni migración.** Se puede subir el código directamente.
- **feat (entrenador, Biblioteca de ejercicios):** botón «Eliminar» en cada ejercicio. Primero revisa si está en rutinas, tiene series de atletas o cierres: si se usa, no deja eliminarlo, muestra cuántos usos tiene y ofrece abrir «Datos» para marcarlo como restringido; si no se usa, pide confirmación y lo borra. No hay borrado forzado (decisión del dueño).
- **feat (entrenador, Asistente de rutina):** duración de la sesión (45/60/75/90 min: limita ejercicios por día, quita primero los aislados menos importantes), preferencia (equilibrada / más compuestos / más máquinas), implementos disponibles (solo opción A) y ejercicios específicos: incluir (máx. 6, se fuerzan en el primer día que trabaje su músculo) o excluir (nunca se eligen). Con valores neutros la rutina generada es idéntica a la de antes.
- **Nuevos/tocados:** `admin/EliminarEjercicio.jsx`, `lib/usoEjercicio.js`, `lib/cargarUsoEjercicio.js` (nuevos); `admin/Ejercicios.jsx`, `admin/AsistenteRutina.jsx`, `lib/generadorRutina.js`. Docs: `AGENTS.md` (29 y 32), `docs/ARQUITECTURA.md` (6j, 6j-bis), `docs/REQUERIMIENTOS.md`.
- **Verificado:** `npm run build` OK; lógica pura probada con `node` y una biblioteca sintética (22 comprobaciones: valores neutros = rutina idéntica, tope por duración, recorte conserva compuestos, filtro de implementos, preferencias, incluir/excluir y su conflicto, isométrico avisado, combinación con A/B + cardio + prioritarios, textos de uso y error 23503). **Sin verificar:** las pantallas en navegador/celular, el borrado contra tu Supabase real (RLS y claves foráneas) ni el asistente con tu biblioteca real.
- **Riesgos/deuda:** `EJERCICIOS_POR_DURACION` y los bonos de preferencia son criterio propio; si tu biblioteca tiene muchos ejercicios sin `implemento` clasificado, el filtro por implementos los deja fuera (avisa); los incluidos solo aplican a la opción A; entre la revisión de uso y el borrado alguien podría usar el ejercicio, pero la clave foránea lo bloquea y se muestra un mensaje.

## 2026-12-02 · «Qué debo sentir» en el ejercicio y nota opcional al terminar el día
- **db (migración 47, aplicar ANTES del código):** `exercises.pista_sensacion` (text, 1–300) y `routine_day_completions.nota` (text, 1–500), ambas nullable. Sin drop ni delete; se puede repetir. Sin cambios de RLS.
- **feat (atleta, Entrenar › día):** el recuadro desplegable «Cómo se hace» se reemplaza por «Qué debo sentir», siempre visible: «Trabaja» (músculos con factor 1), «Ayudan» (factor <1) y la pista de intención del entrenador. Antes de «Terminar rutina» aparece un campo «Nota del entrenamiento (opcional)» (máx. 500) que se guarda con el cierre del día, también sin señal.
- **feat (atleta/entrenador):** la nota se ve en el resumen del día realizado (`ResumenDiaRealizado`) y el entrenador la ve en `HistorialEntrenamiento`. El formulario de ejercicios (admin) tiene el campo nuevo «Qué debo sentir»; «Cómo se hace» pasa a ser solo para el entrenador.
- **Nuevos/tocados:** `supabase/sql/migracion_47_que_debo_sentir_y_nota_del_dia.sql`, `lib/queDeboSentir.js` (nuevo), `lib/cierres.js` (`validarNotaDia`, `unirNotasDia`), `atleta/EntrenarDia.jsx`, `components/ResumenDiaRealizado.jsx`, `admin/FormEjercicio.jsx`, `admin/Ejercicios.jsx`, `admin/HistorialEntrenamiento.jsx`. Docs: `AGENTS.md` (11 y 31), `docs/ARQUITECTURA.md` (51, 6l), `docs/REQUERIMIENTOS.md`.
- **Verificado:** `npm run build` OK; lógica pura probada con `node` (orden principal/ayudan, código de músculo sin nombre, nota vacía/500/501, unión de notas con días sin series). **Sin verificar:** la migración en Postgres real, las pantallas en navegador/celular, la cola offline con nota real.
- **Riesgos/deuda:** las `descripcion` sembradas (256 ejercicios) dejan de verse para el atleta y `pista_sensacion` está vacía en toda la biblioteca: hasta que el entrenador la escriba, solo se ven los músculos (y un ejercicio sin músculos ni pista no muestra el recuadro). Si se sube el código antes del SQL, la pantalla del día falla al cargar. La nota no se puede editar después de terminar el día.

## 2026-12-02 · Reemplazo de alimentos del atleta: la cantidad iguala calorías (sin macro dominante)
- **feat (atleta, Nutrición › «Cambiar» › «Reemplazar por otro alimento»):** la cantidad calculada ahora SIEMPRE aporta las mismas kcal que el alimento original, así las calorías de esa comida y del día no cambian. Se elimina el criterio por macro dominante y el respaldo «si pide más de 1500 g». Los macros P/C/G del alimento nuevo pueden variar: se muestran, pero no se compensan en otros alimentos. Sin SQL ni migración.
- **refactor:** `calcularReemplazo` ya no recibe criterio; se eliminan `criterioDeReemplazo` y `ETIQUETA_CRITERIO` (exportada) y los campos `criterio`/`criterioPedido`. Los sugeridos se ordenan por cercanía en kcal por 100 g (antes, macro dominante). `ajustarAlPlan` y los roles del entrenador (`dieta.js`) NO cambian.
- **Nuevos/tocados:** `lib/reemplazos.js`, `lib/sugerenciasReemplazo.js`, `components/CambiarAlimento.jsx`. Docs: `AGENTS.md` (invariante 23), `docs/ARQUITECTURA.md` (6d).
- **Verificado:** `npm run build` OK; lógica pura probada con `node` (150 g de pechuga → 190 g de arroz cocido o 278 g de banano ≈ 247 kcal; alimento con 0 kcal da error; cantidad editada a mano; orden de sugeridos). **Sin verificar:** la pantalla en navegador/celular y tu Supabase real.
- **Riesgos/deuda:** con kcal iguales la proteína puede caer mucho (pechuga → arroz: −41 g) y la pantalla solo avisa de cambios en kcal, no de macros; la marca «Sugerido» de la RPC (migración 45) sigue usando el macro dominante (cambiarla requiere migración); el entrenador no ve compensación ni aviso de macros del día.

## 2026-12-02 · Botón de video junto al nombre del ejercicio (atleta)
- **feat (atleta, Entrenar › día):** si el ejercicio tiene `video_url`, aparece un botón «Video» (icono de play; solo el icono en pantallas muy angostas) a la derecha del nombre, antes del contador de series. Abre el video en otra pestaña sin perder la rutina. «Cómo se hace» queda solo con la descripción escrita (el enlace ya no vive ahí). Sin SQL ni migración: `exercises.video_url` ya existía y la consulta ya lo traía.
- **Nuevos/tocados:** `components/BotonVideoEjercicio.jsx` (nuevo), `lib/enlaces.js` (nuevo, `esEnlaceWeb`: solo http/https, segunda barrera tras el `CHECK` SQL), `atleta/EntrenarDia.jsx`. Docs: `REQUERIMIENTOS.md`, `ARQUITECTURA.md`.
- **Verificado:** `npm run build` OK; `esEnlaceWeb` probada con `node` (https, http, espacios, `javascript:`, vacío, null). **Sin verificar:** la pantalla en un celular real ni con tu rutina real.
- **Riesgos/deuda:** el video necesita internet (la app offline abre el botón pero el navegador no cargará el video sin señal); el modo entrenador (`/admin/atletas/:id/entrenar`) usa el mismo `EntrenarDia`, así que también lo muestra.

---

## 2026-12-02 · Reemplazar un alimento por cualquiera del catálogo, con sugeridos primero
- **db (migración 45):** `buscar_alimentos_reemplazo(uuid, text)` ya no se limita a la categoría: busca en todo el catálogo activo (solo bases, máx. 30 filas) y agrega `sugerido` (misma categoría y mismo macro dominante que el original; orden: sugeridos, misma categoría, resto). El trigger `calcular_reemplazo` deja de exigir la misma categoría (sigue validando que el alimento exista y esté activo, y calcula el snapshot). Sin cambios de tablas ni datos. Contiene `drop function if exists` de la RPC de la 41 (repetible). **Aplicar antes del código** (requiere la 41).
- **feat (atleta, Nutrición › «Cambiar» › «Reemplazar por otro alimento»):** lista con **Sugeridos** (marca «Sugerido»: parecidos al original y que encajan con desayuno, almuerzo o cena) y **Otros alimentos**; el atleta puede buscar y elegir cualquiera. La cantidad sale calculada y ahora es **editable** (1–10 000 g, 1 decimal) con el aporte y el cambio de kcal en vivo.
- **feat (cantidad):** si igualar el macro dominante es imposible o pide más de 1500 g (p. ej. pollo → banano para igualar proteína), se igualan las calorías y se avisa; más de 1500 g muestra «cantidad muy grande: revísala».
- **Nuevos/tocados:** `lib/sugerenciasReemplazo.js` (nuevo, puro), `lib/reemplazos.js` (`calcularReemplazo` con respaldo por calorías, `recalcularConGramos`, `GRAMOS_RAZONABLES_MAX`), `lib/buscarReemplazos.js` (solo comentario), `components/CambiarAlimento.jsx`, `components/ListaComidas.jsx` (pasa el nombre de la comida). `AGENTS.md` (invariante 23), `docs/ARQUITECTURA.md`, `docs/REQUERIMIENTOS.md`.
- **Verificado:** `npm run build` OK; lógica pura probada con `node` (comida por nombre, sugeridos, cantidades, gramos editados, lista sin la columna `sugerido`); migración 45 probada en Postgres 16 temporal con tablas **simuladas** (no el Supabase real): antes la 41 bloqueaba pollo → banano; después lo permite con snapshot correcto, rechaza alimento desactivado y cantidad > 10 000 g, exige sesión, aplica dos veces sin error y deja los permisos solo para `authenticated`. **Sin verificar:** tu Supabase real (RLS de `meal_swaps`), la pantalla en un navegador/celular y el catálogo real (cuántos alimentos salen como sugeridos).
- **Riesgos/deuda:** «Sugerido» es criterio propio (categoría + macro dominante + heurística por nombre; el catálogo no guarda el momento del día); el límite de 30 filas deja fuera alimentos hasta que el atleta escribe en el buscador; un alimento con macros dominantes distintos al original (p. ej. huevo frente a pollo) no sale como sugerido aunque sea de la misma categoría; el atleta puede ahora subir calorías muy distintas a su plan (solo se le avisa, no se bloquea); el trigger acepta cualquier alimento activo por id (catálogo global, no sensible).
## 2026-12-02 · Récords de isométricos y halterofilia sin pausa
- **feat (Récords):** los isométricos muestran su mejor marca como tiempo («45 s con 20 kg»), mejor tiempo con cada peso y evolución del tiempo, en lugar de «× 1 repetición». Se calcula en el cliente desde `routine_logs.tiempo_seg` (`lib/records.js`); `RecordsAtleta` y `GraficosRecord` (prop `esIso`). **Sin SQL.**
- **feat (editor):** en halterofilia se oculta «¿Con pausa en el máximo estiramiento?» y se guarda siempre `false`. El RPE sigue siendo opcional (Sí/No).
- **Aclaración:** la halterofilia ya tenía tratamiento propio (reps fijas, series, % del RM, RM de referencia) desde la migración 29; no hizo falta rehacerlo.
- **Probado:** funciones puras de `records.js` con `node` (10 casos). **Sin verificar:** `npm run build`, la pantalla en navegador, RLS (que el atleta pueda leer `exercises.es_isometrico`; si no pudiera, los isométricos se verían como antes).
- **Deuda:** el «mejor tiempo» usa hasta 1.000 series recientes por atleta; la progresión por % del RM en halterofilia no se hizo (necesita migración).

---

## 2026-12-02 · Ejercicios isométricos
- **db (migración 46, aplicar ANTES del código):** `exercises.es_isometrico`; `tiempo_seg` en `routine_exercises` y `routine_logs`; progresión `'carga'`; triggers que fuerzan las reglas (solo series+tiempo+peso opcional; log con `repeticiones = 1`, sin RPE ni 1RM); `set_progresion`, `duplicate_routine`, `duplicate_routine_day`, `copiar_opcion_a_en_b`, `foto_rutina` y `crear_rutina_guiada` redefinidas con `tiempo_seg`.
- **feat:** casilla «Isométrico» en la biblioteca; editor de rutina con series / tiempo por serie / peso opcional y progresión «solo subir peso»; el atleta registra segundos en vez de reps; textos, historial y comparación de periodos muestran tiempo. El asistente de rutinas excluye isométricos.
- **Probado:** migraciones 1–46 en Postgres 16 temporal (dos veces) + pruebas de comportamiento como superusuario; 35 casos de lógica pura. **Sin verificar:** `npm run build`, la pantalla en navegador y RLS como usuario normal.
- **Deuda/riesgos:** Récords muestran isométricos como «× 1 repetición»; caches offline previos al despliegue no traen `tiempo_seg`; los ejercicios ya existentes (p. ej. Plancha) hay que marcarlos como isométricos a mano.

---

## 2026-12-04 · Creación guiada de rutinas y opciones A/B por día
- **Renumeración:** mis migraciones eran la 41 y la 42, pero `main` ya tenía 41 (nutrición) y 42 (novedades): quedaron como la **43** (opciones A/B) y la **44** (`crear_rutina_guiada`). Aplicar en orden: 43 y luego 44, ANTES del código.
- **db (migración 44):** RPC `crear_rutina_guiada(p_user, p_rutina jsonb)` (solo admin): crea rutina en borrador + objetivos de volumen + días + ejercicios + cardio en una sola transacción; las reglas las siguen imponiendo los CHECK y triggers existentes. Sin `drop` ni `delete`.
- **feat (asistente):** `admin/AsistenteRutina.jsx` (`/admin/atletas/:id/asistente-rutina`, botón «Crear con el asistente» en Rutinas): días, prioridad, músculos prioritarios, halterofilia (sesiones, énfasis, RM), fuerza base (RM de sentadilla/banca/peso muerto), cardio y opciones A/B, con vista previa en vivo y avisos. La lógica es `lib/generadorRutina.js` (pura; constantes de partida editables, criterio propio, sin inventar datos del atleta).
- **Probado:** migración 43 y 44 en Postgres 16 temporal (incluye todo-o-nada ante errores) y el generador con la biblioteca real creando 6 rutinas por la RPC. **Sin verificar:** `npm run build` aquí; la pantalla no se ha visto funcionando.

## Opciones A y B por día (p. ej. gimnasio y casa)
- **db (migración 43):** `routines.usa_opciones` + nombres de opción (máx. 30); `opcion` ('A'/'B') en `routine_exercises` y `routine_cardio`; `routine_day_completions.opcion`; triggers que impiden crear B sin opciones activas y desactivarlas con B existente; RPC `copiar_opcion_a_en_b` y `quitar_opcion_b_rutina` (solo admin); `duplicate_routine`, `duplicate_routine_day` y `foto_rutina` redefinidas con `opcion`. **Aplicar antes del código.**
- **feat (atleta):** en «Entrenar» ve las dos opciones del día y elige (`SelectorOpcion`); hacer A o B completa el mismo día. Si ya registró series en una, la otra queda bloqueada ese día. La cola offline guarda la opción elegida.
- **feat (entrenador):** `EditorRutina` con interruptor «Opciones A y B», nombres editables, pestañas A/B en cada día, «Copiar la opción A en la B» y cardio por opción. El historial de periodos rotula los cambios de la opción B.
- **Reglas:** el volumen semanal cuenta solo la opción A; las cargas se separan por opción; sin opciones todo es A y nada cambia.
- **Sin verificar en este entorno:** `npm run build` (sin `node_modules` ni red). La migración 43 sí se probó en Postgres 16 temporal y las libs puras con `node`.

## 2026-12-03 · El entrenador registra el entrenamiento por el atleta
- **feat (admin):** botón «Registrar entrenamiento por el atleta» en la ficha › Entrenamiento y pantalla `admin/RegistrarEntrenamiento` (`/admin/atletas/:id/entrenar[/:diaId]`) para anotar series, cerrar ejercicios y terminar la rutina del día POR el atleta en sesiones presenciales. Aviso fijo de por quién se registra.
- **refactor:** `Entrenar` y `EntrenarDia` aceptan la prop `atleta` (`usuarioId` en lugar de `perfil.id`; enlaces según el modo; sin el ciclo en modo entrenador). Sin la prop se comportan igual que antes.
- **Sin SQL:** las políticas existentes ya permiten escribir al admin (series, cierres, días realizados) y los triggers dependen de `new.user_id`. Al salir se marca al atleta como visto para que no cuente como novedad.
- **Verificado:** `npm run build` OK; políticas y triggers revisados en los SQL. **Sin verificar:** probar el flujo completo en tu Supabase y en el celular (serie → cierre → terminar día, con y sin señal).
- **Riesgos/deuda:** solo HOY y rutina activa; lo anotado sin señal sube solo con esa pantalla abierta; no incluye check-in ni nutrición; si el atleta y tú anotan el mismo día, comparten la misma sesión (el tope de series lo impone la base).

## 2026-12-02 · Novedades de los atletas para el entrenador
- **db (migración 42):** `athlete_seen` (última vez que cada admin abrió a cada atleta; sin escritura directa), RPC `marcar_atleta_visto` y `novedades_atletas()` (conteos por atleta desde esa fecha). **Aplicar antes del código** (requiere la 41).
- **feat (lista de atletas):** punto junto al nombre —azul: actividad nueva; ámbar: para revisar— con una línea de texto y casilla «Solo con novedades». Una sola llamada para todos los atletas.
- **feat (ficha):** tarjeta «Novedades» al inicio de Resumen con lo ocurrido desde tu última visita; cada línea lleva a su sección. Se marca como visto a los 1,5 s (cancelable).
- **Nuevos:** `lib/novedades.js`, `lib/useNovedadesAtleta.js`, `admin/NovedadesAtleta.jsx`, `components/PuntoNovedad.jsx`.
- **Verificado:** `npm run build` OK; `lib/novedades.js` probada con `node`; tarjetas renderizadas en servidor; migración 42 probada en Postgres 16 local con tablas simuladas (permisos, ventana de 7/14 días, «visto» por admin, escritura directa bloqueada). **Sin verificar:** tu Supabase real, la pantalla en un navegador/celular y rendimiento con muchos atletas.
- **Riesgos/deuda:** series hechas sin señal pueden no contarse si ya viste al atleta después de hacerlas; recargar la ficha después de verla muestra «Sin novedades»; los umbrales (5 h de sueño, 7/14 días) son criterio propio; sin paginación (pensado para decenas de atletas).

## 2026-12-01 · Catálogo sin duplicados crudo/cocido, reemplazos puntuales del atleta y una opción por comida
- **db (migración 41):** `foods.variante_de` (cocido → su crudo, con triggers de enlace y de `activo`), RPC `variante_alimento` y `buscar_alimentos_reemplazo`, tabla `meal_swaps` (solo inserción, RLS, trigger `calcular_reemplazo` con misma categoría) y `set_meal_plan` de una sola opción (ignora `alternativas`). **Aplicar antes del código.** Contiene el `delete` interno de `set_meal_plan`.
- **feat (catálogo):** los buscadores del creador de dieta muestran solo la base (crudo o procesado); «Pasar a cocido» del entrenador convierte los gramos si estaban fijados (mismas calorías). El catálogo de gestión sigue mostrando todo.
- **feat (atleta):** botón «Cambiar» por alimento: pasar a cocido/crudo, reemplazar por otro de la misma categoría (cantidad calculada con `lib/reemplazos.js`) o volver al original, «solo hoy» o «de hoy en adelante»; funciona sin señal para guardar (cola tipo `reemplazo`).
- **refactor:** se retira el sistema de 3 opciones por comida (`comidas.js`, `dieta.js`, `armarComidas.js`, `ListaComidas`, `PlanComidas`, `ArmarComidas`; se eliminan `EleccionesComidas` y `lib/eleccionesComidas.js`). `meal_choices` y las filas con `opcion` 2/3 quedan sin uso. Nuevo `admin/ReemplazosAtleta` (solo lectura).
- **fix (admin, ficha del atleta):** la pestaña activa vive en la URL (`?pestana=`): ya no vuelve a «Resumen» al recargar ni al volver del editor de rutinas; aviso del navegador al recargar con comidas sin guardar.
- **Renumeración:** mi migración era la 40, pero ya existía `migracion_40_implementos_y_basicos`; quedó como la **41**.
- **Verificado:** `npm run build` OK; lógica pura (`reemplazos`, `comidas`, `dieta`, `armarComidas`) probada con `node`; migración 41 probada en Postgres 16 local con tablas simuladas (no el Supabase real). **Sin verificar:** RLS real de tu proyecto, uso en celular y la UI en el navegador.
- **Deuda/riesgos:** el check-in sigue mostrando crudo y cocido por separado; desactivar el crudo desactiva su cocido; sin tope de filas de `meal_swaps` por atleta.

## 2026-11-30 · Implementos con salto de carga, básicos por objetivo y menos rangos de reps
- **db (migración 40):** `exercises.implemento` y `exercises.basico_de` (con CHECK), trigger `limitar_basicos_por_objetivo` (máx. 3 por objetivo), clasificación inicial de implementos por nombre y 9 básicos iniciales. No toca `routine_exercises`. Sin `drop` de datos (solo `drop constraint/trigger if exists` de lo propio, repetible). **Aplicar antes del código.**
- **feat (rutinas):** al agregar un ejercicio el salto de carga se sugiere según su implemento (polea y máquina 5 kg; barra, mancuernas, disco, peso corporal y otro 2,5 kg); sigue editable. Nuevo atajo «Básicos» (`BasicosRapidos.jsx`) al agregar ejercicios de musculación. La biblioteca permite fijar implemento y básico.
- **refactor (rangos de reps):** de 13 a 6 rangos de referencia en `lib/rangosReps.js`; los rangos antiguos ya guardados se muestran como «Personalizado» sin perder datos.
- **Sin verificar en este entorno:** `npm run build` y Postgres real (sin `node_modules` ni servidor); las libs puras sí se probaron con `node`.

## 2026-11-30 · Lectura más clara para el atleta (entrenar y comidas)
- **feat (UI atleta):** en «Entrenar» (día): nombre del ejercicio y contador más grandes, **Meta de hoy** destacada (título en grande y borde de color), prescripción y «Última vez» en tamaño normal, campos de peso/reps/RPE con letra grande y etiquetas más legibles. En «Comidas del día»: nombre de la comida y de cada alimento más grandes, **cantidad en grande y negrita** a la derecha, macros y notas de 12 a 14 px. Sin cambios de lógica ni de SQL.

## 2026-11-30 · Días de entreno/trabajo y reducción opcional en días libres
- **db (migración 39):** `nutrition_plans.dias_entrena`, `dias_trabaja` y `reduccion_dias_libres_pct` (con CHECK); `set_nutrition_plan` se reemplaza con 3 parámetros nuevos opcionales (contiene `drop function`; se puede repetir).
- **feat (plan nutricional):** el configurador pregunta qué días entrena y trabaja el atleta y, opcionalmente, reduce un % de las calorías (1–50) los días libres, **solo de carbohidratos**. Vista previa de la semana con avisos (sin días libres, carbohidratos insuficientes, kcal bajo el TMB).
- **feat (atleta):** «Tu objetivo diario» muestra el objetivo de HOY (tipo de día, kcal y macros) y la semana. El balance semanal de calorías compara cada día con su objetivo y la adherencia usa el promedio semanal.
- **feat (armado de comidas):** el número de opciones por comida ya no es fijo en 3: se elige 1, 2 o 3 (máximo de la app).
- **Alcance:** solo cambia el objetivo del día; el menú de «Comidas del día» sigue siendo uno solo con el objetivo completo.
- **Orden de despliegue:** aplicar la migración 39 en Supabase ANTES de subir el código (los selects del plan leen las columnas nuevas).
- **docs:** `ARQUITECTURA` (punto 6f), `REQUERIMIENTOS` y `supabase/sql/README.md`.

## 2026-11-30 · Reemplazar ejercicio en la rutina y armado automático de comidas
- **feat (rutinas, migración 38):** cada ejercicio de un día tiene el botón «Reemplazar». La RPC `reemplazar_ejercicio_rutina(uuid, uuid)` (solo admin) cambia el ejercicio de la fila SIN borrarla: se conservan el orden, el bloque, las series, las repeticiones, el RPE, el descanso, las notas y la progresión; se reinician el peso inicial, el RM de referencia y el % del RM (salvo halterofilia, regla de la migración 30). La foto de la rutina (migración 22) se toma antes del cambio; las series y los cierres del ejercicio anterior se desenlazan de la fila pero conservan su `exercise_id`, así que el historial y los récords no se pierden y el ejercicio nuevo no hereda series. `SelectorEjercicio` recibe `grupoInicial`, `excluirId` y `pregunta`.
- **feat (nutrición):** «Comidas del día» tiene el panel «Armar con mi lista de alimentos»: el entrenador elige alimentos del catálogo y se propone desayuno, almuerzo y cena con las opciones que se elijan por comida, de 1 a 3 (`lib/armarComidas.js`, `admin/ArmarComidas.jsx`; el 3 es el tope de la app, `MAX_OPCIONES`). Usa el Plan nutricional vigente y el motor de `lib/dieta.js` (opción 1 reparte el día; las alternativas igualan la opción 1). La coherencia por comida se decide con una heurística por nombre y categoría (avena solo en desayuno, lentejas en almuerzo y cena, lo dulce solo con lácteos...). La propuesta entra como borrador SIN GUARDAR y avisa si la lista es corta o el día no llega al plan.
- **Orden de despliegue:** aplicar la migración 38 en Supabase ANTES de subir el código (el botón «Reemplazar» llama a esa RPC). El armado de comidas no necesita SQL.
- **docs:** `ARQUITECTURA` (punto 6e, RPC y archivos), `REQUERIMIENTOS`, `AGENTS` (invariante 5) y `supabase/sql/README.md`.

## 2026-11-29 · Músculo Aductores, más ejercicios y alimentos elaborados
- **db (migración 37, solo datos):** nuevo grupo muscular **Aductores** (aparece solo en Biblioteca de ejercicios, Volumen muscular y Objetivos de volumen porque la app lee `muscle_groups`); **71 ejercicios nuevos** de musculación con sus músculos principales (1.0) y secundarios (0.5), 9 de ellos trabajan los aductores; y **50 alimentos compuestos o elaborados** (hamburguesas, pizza, empanadas, platos colombianos, sopas, pastas, desayunos y postres) con macros por 100 g y porción genérica.
- **Regla de récords:** todos los aislados y accesorios nuevos quedan con `calcula_1rm = false` (solo récord de peso/reps, sin 1RM estimado); solo 7 levantamientos principales bilaterales lo conservan.
- **Efecto en lo que ya existe:** peso muerto sumo, sentadilla sumo con mancuerna y zancada lateral suman aductores como secundario (0,5); el orden de pantorrillas y core pasa a 14 y 15. No se edita ninguna migración aplicada y la 37 se puede repetir sin duplicar. Sin cambios de código.
- **docs:** `ARQUITECTURA`, `REQUERIMIENTOS` y `supabase/sql/README.md`.

## 2026-11-29 · Editor de rutinas: el ejercicio se pliega al guardar
- **feat (entrenador):** al pulsar «Guardar» en un ejercicio (series, repeticiones, peso inicial, progresión, etc.) y guardarse bien, su tarjeta se **pliega sola** y queda compacta con su resumen, igual que el día con «Guardar día». Si falla el guardado, queda abierta para reintentar sin perder lo escrito. Se reabre con «Editar». Sin SQL.

## 2026-11-29 · Copiar el borrador del menú a otro atleta
- **feat (entrenador):** en «Comidas del día», botón **«Copiar este borrador a otro atleta»**: eliges al atleta (lista de atletas activos con buscador por nombre) y el borrador en pantalla —incluso lo no guardado— queda como **borrador sin guardar** en su ficha (se abre directo en «Cuerpo y nutrición › Comidas» con un aviso). Es independiente: el menú vigente del otro atleta no cambia hasta que pulses «Guardar comidas» allí (pide confirmación si ya tenía menú). «Descartar» vuelve a su menú guardado. Los gramos vienen del origen: «Reajustar al plan» los recalcula con el plan del destino.
- **Cómo:** bandeja temporal en `sessionStorage` (`lib/borradorMenuCopiado.js`); nada se escribe en la base hasta guardar, con la RPC `set_meal_plan` de siempre. Solo copia el menú, no el Plan nutricional (es dato personal del atleta). Sin SQL.
- **docs:** `ARQUITECTURA`, `REQUERIMIENTOS`, invariante 18 de `AGENTS.md`.

## 2026-11-29 · Buscador de atletas por nombre en /admin
- **feat (entrenador):** cuadro «Buscar atleta por nombre» sobre la lista de `/admin`: sin tildes ni mayúsculas, cada palabra debe estar en el nombre (en cualquier orden), con contador y aviso si nadie coincide. Los cumpleaños siguen mostrando a todos los activos. Nuevo `lib/filtrarAtletas.js` (puro). Sin SQL.

## 2026-11-29 · No pedir más progresión si el ejercicio ya mejoró esa semana
- **feat (atleta y entrenador):** si un ejercicio se repite en la misma semana (lunes–domingo local) y en esa semana ya se mejoró (más peso o más repeticiones que la última sesión anterior a la semana; en fuerza simple también más series), la meta de la siguiente sesión de esa semana es **mantener lo logrado** (mismo peso y repeticiones/paso) en vez de pedir otra repetición o más peso. La semana siguiente la progresión vuelve a su cálculo normal. Si en la semana hubo una mejora y luego una sesión peor, se mantiene el mejor nivel de la semana. Sin mejora esa semana, no cambia nada. No aplica en semana de descarga (esa meta es otra).
- **Cómo:** `calcularUltimaVez(previos, semanaInicio)` agrega `semana` (sesiones de la semana y sesión base) y `calcularMeta(fila, series, semana)` devuelve el motivo nuevo `mantener_semana`. La ficha del entrenador («Cargas y progresión») muestra la misma meta que ve el atleta. Sin SQL.
- **docs:** `ARQUITECTURA` (decisión 4), `REQUERIMIENTOS` (Progresión), invariante 16 de `AGENTS.md`.

## 2026-11-29 · Cardio dentro de los días de entrenamiento, con calorías estimadas
- **db (migración 36, aplicar ANTES del código):** tabla `routine_cardio` (RLS, versionado del historial) y `duplicate_routine`, `duplicate_routine_day` y `foto_rutina` actualizadas.
- **feat (entrenador):** apartado «Cardio» en cada día del editor, separado de los ejercicios: máquina, minutos, pulsaciones y, en caminadora, inclinación y velocidad, con vista previa de las calorías estimadas.
- **feat (atleta):** su día muestra el cardio asignado en una sección aparte (solo lectura) con las calorías estimadas; también en la lista de días y sin señal.
- **feat:** `lib/cardio.js` (estimación determinista sin IA: pulsaciones/Keytel, caminadora/ACSM, MET del Compendio) y comparación de cardio en el historial de periodos.
- **docs:** invariante 25 de `AGENTS.md`.

## 2026-11-29 · Pausa en máximo estiramiento y 1RM controlable por ejercicio
- **db (migración 35, aplicar ANTES del código):** `routine_exercises.pausa_estiramiento`, `routine_logs.con_pausa`, `exercises.calcula_1rm`; vistas `v_athlete_prs` y `v_best_reps_by_weight` separan por variante (`con_pausa`); `aplica_1rm = tipo <> 'aislado' y calcula_1rm`; hiperextensiones del catálogo base quedan sin 1RM; `duplicate_routine`, `duplicate_routine_day` y `foto_rutina` incluyen la pausa.
- **feat (entrenador):** opción Sí/No «¿Con pausa en el máximo estiramiento?» en cada ejercicio de la rutina; casilla «Estimar 1RM» en la biblioteca de ejercicios; el historial de periodos compara la pausa.
- **feat (atleta):** la serie se guarda con su variante (también sin señal); Récords muestra «X con pausa en máximo estiramiento» como récord aparte.
- **docs:** invariantes 12 y 13 de `AGENTS.md`.

## 2026-11-29 · Paso 48 — Duplicar día y reordenar días en el editor de rutinas
- **feat (entrenador):** botón **«Duplicar día»** en cada día del editor: crea una copia al **final** de la rutina con todos sus ejercicios y su configuración (bloque halterofilia/musculación, series, reps, RPE, descanso, progresión doble/escalera, % del RM y también peso inicial y RM de referencia, porque es el mismo atleta). Nombre automático «Día N · …» (`nombreParaCopia`, `lib/nombresDia.js`), sin pisar el día original ni los demás. Se bloquea mientras el día tenga cambios sin guardar (se copia lo guardado). Nuevos botones **↑/↓** para **reordenar días** (renumera 1..n; no atómico: varios `update` seguidos). El número dentro del nombre no se renumera solo al mover.
- **db:** `migracion_34_duplicar_dia.sql` — RPC atómica `duplicate_routine_day(p_day_id, p_nombre)` (solo admin, `security definer`, bloqueo por rutina para no repetir `orden`). Sin sentencias destructivas. **Aplicar SQL primero (después de la 33).**
- **docs:** `AGENTS.md` (invariante 24), `ARQUITECTURA`, `REQUERIMIENTOS`, `supabase/sql/README.md`.

## 2026-11-29 · Paso 47 — Grupos prioritarios y volumen objetivo por rutina
- **feat (entrenador):** en el editor de rutinas, tarjeta **«Grupos prioritarios y volumen objetivo»**: se marcan los grupos musculares prioritarios y se escribe sus series semanales objetivo. Cada grupo muestra en vivo el volumen acumulado de la rutina frente al objetivo (barra, «Faltan 2,5 series» / «Objetivo cumplido» / «Te pasas por 2 series») y el encabezado plegado resume el estado. Se actualiza al guardar ejercicios y al escribir objetivos. «Guardar objetivos» reemplaza todo de una vez. Usa `calcularVolumen` (directas ×1, indirectas ×0,5; supone cada día una vez por semana). Nuevos `lib/objetivosVolumen.js` (puro) y `admin/ObjetivosVolumen.jsx`. «Copiar a un atleta» copia también los objetivos.
- **db:** `migracion_33_objetivos_volumen.sql` — tabla `routine_muscle_targets` (RLS: solo admin lee), RPC `set_routine_muscle_targets` (valida todo antes de borrar; tope 1–100 por grupo, criterio propio) y `duplicate_routine` reemplazada (misma base que la 29 + copia de objetivos). Contiene un `delete` dentro de la RPC: el SQL Editor puede avisar «Potential issue detected» (esperable). **Aplicar SQL primero.**
- **docs:** `AGENTS.md` (invariante 24), `ARQUITECTURA`, `REQUERIMIENTOS`, `supabase/sql/README.md`.

## 2026-11-29 · Check-in: la pregunta de calorías solo con plan nutricional vigente
- **feat (atleta):** si el atleta no tiene plan nutricional vigente, el check-in no muestra ni exige «¿Cómo fueron tus calorías de ayer?» (ni los alimentos de ajuste) y se guarda sin `cumplimiento_calorias` (queda `null`; esos días no entran al balance de *Calorías de la semana*). Con plan vigente, el flujo es el de siempre. Si no se puede saber (sin señal y sin copia guardada, o error de lectura) se pregunta, por seguridad. `CheckIn.jsx` lee el plan con `cargarConCache` (clave `plan-activo`). Sin SQL.

## 2026-11-29 · Editor de rutinas: el día se pliega al guardar
- **feat (entrenador):** al pulsar «Guardar día» y guardarse bien, el cuadro del día se **pliega solo** (si falla, queda abierto para reintentar). `Plegable` gana la prop opcional `cerrarSenal` (número que el padre sube para plegarlo; sin usarla, no cambia nada en las demás pantallas). Sin SQL.

## 2026-11-29 · Editor de rutinas: RPE condicional, ejercicios plegados y «Guardar» con estado
- **feat (entrenador):** (1) RPE: se pregunta primero «¿Usar RPE en este ejercicio?» (Sí/No, `pide_rpe`); con «No» se oculta el campo y con «Sí» aparece un **desplegable** de RPE objetivo (1–10 en pasos de 0,5, o «Sin objetivo»; un valor antiguo fuera de la lista se conserva). (2) Un ejercicio recién agregado **nace plegado** (antes nacía abierto); se añaden botones ↑/↓ para **reordenarlo** (intercambia `orden` con su vecino del mismo bloque: dos `update` seguidos, no atómicos). (3) «Guardar» (ejercicio), «Guardar día» y «Guardar datos» se **bloquean mientras guardan y quedan en «Guardado»** hasta que haya un cambio nuevo; un ejercicio plegado con cambios sin guardar muestra «Cambios sin guardar».
- **refactor:** nuevo `src/lib/rpe.js` (puro). Se quita el `useRef` de «ejercicios conocidos» de `DiaRutina`.
- **docs:** `REQUERIMIENTOS` (editor de rutinas) y `ARQUITECTURA` (lista de `lib/`). Sin SQL ni columnas nuevas.
- **Pendiente de verificar en el navegador:** build, reordenar (sin restricción única de `orden` en la BD, verificado leyendo `migracion_04`) y que el botón se reactive al editar.

## 2026-11-29 · Migración de hosting: Netlify → Cloudflare
- **chore:** Se elimina `public/_redirects` (Cloudflare lo rechaza: «Infinite loop detected», código 100324). El SPA ahora lo resuelve `wrangler.jsonc` con `assets.not_found_handling = "single-page-application"`. Nuevo `wrangler.jsonc` en la raíz (sirve `dist/`).
- **docs:** `AGENTS.md` (stack, flujo e invariante 6), `ARQUITECTURA`, `REQUERIMIENTOS`, `README`, comentarios de `vite.config.js` y `AvisoActualizacion.jsx`.
- **Configuración fuera del repo:** variables de BUILD `VITE_SUPABASE_URL` y `VITE_SUPABASE_KEY` en Cloudflare; Redirect URL nueva en Supabase Auth. Sin SQL.

## 2026-11-29 · Paso 46 — Tres opciones por comida (alternativas) y elección del atleta
- **feat (entrenador):** Cada comida puede tener hasta **3 opciones**. La opción 1 es la principal: define las kcal y macros de la comida y es la que suma el día. Las opciones 2 y 3 (alternativas) usan otros alimentos y el cálculo automático (`calcularGramosAlternativas`, `lib/dieta.js`) las ajusta a los macros que logra la opción 1. Cada alternativa muestra su diferencia en kcal y macros frente a la opción 1 y se avisa si queda fuera de ±5 % (solo un aviso; el entrenador decide). Botón «Copiar la opción 1 y cambiar alimentos» y «Quitar esta opción». Opciones plegadas por defecto (`Plegable`). Nuevo `EleccionesComidas`: qué opciones eligió el atleta en los últimos 7 días.
- **feat (atleta):** En Nutrición, una comida con varias opciones muestra botones «Opción 1/2/3» con sus kcal; mirar una opción no la elige, el botón «Elegir la opción N para hoy» sí. Se puede cambiar de opinión (vale la última). Funciona sin señal: la elección entra a la cola offline (tipo `comida`) y sube sola (`lib/colaOffline.js`, `lib/eleccionesComidas.js`).
- **db:** `migracion_31_comidas_alternativas.sql` — `meal_foods.opcion` (lo existente queda en la 1), unicidad `(meal_id, opcion, orden)` y `set_meal_plan` reemplazada (acepta `alternativas`; mismo formato si no hay). `migracion_32_elecciones_comidas.sql` — tabla `meal_choices` (solo inserción, RLS). **Aplicar SQL primero, la 31 y luego la 32.** Contienen un `drop constraint` y el `delete` interno de `set_meal_plan`; el SQL Editor puede avisar «Potential issue detected» (esperable).
- **docs:** `AGENTS.md` (invariantes 18, 20 y nueva 23), `ARQUITECTURA` (6d), `REQUERIMIENTOS`, `supabase/sql/README.md`.

## 2026-11-29 · Paso 45 — % del RM y reps fijas también en rutinas normales
- **db:** `migracion_30_porcentaje_tipo_halterofilia.sql` — reemplaza el CHECK de la 29 por el trigger `validar_porcentaje_rm`: el % del RM se admite en el bloque de halterofilia **o** en ejercicios con `tipo_ejercicio = 'halterofilia'`. `reiniciar_bloques_sin_hibrido` conserva % y RM en los ejercicios de tipo halterofilia al desactivar el híbrido. Sin borrado de datos. **Aplicar después de la 29 y antes del código.**
- **feat:** el editor muestra el trabajo de halterofilia (reps fijas, series, % del RM, RM) en cualquier ejercicio de tipo halterofilia, aunque la rutina no sea híbrida. `porcentajeDe` ya no depende del bloque.

## 2026-11-29 · Paso 44 — Halterofilia con repeticiones fijas y % del RM, fuerza simple sin «Series», datos del perfil en «Definir plan»
- **db:** `migracion_29_halterofilia_porcentajes.sql` — `routine_exercises.porcentaje_rm` y `rm_referencia_kg`, con CHECK (solo bloque halterofilia; RM solo con porcentaje). Actualiza `reiniciar_bloques_sin_hibrido` (limpia ambos al desactivar el híbrido), `duplicate_routine` (copia el % pero no el RM, que es del atleta) y `foto_rutina` (historial). Sin sentencias destructivas. **Aplicar SQL primero.**
- **feat (halterofilia):** el editor muestra, en el bloque de halterofilia, repeticiones **fijas** (1–6 o cualquier cantidad), series/rondas, % del RM y RM de referencia con resumen en vivo (`lib/porcentajeRm.js`, puro). El atleta ve «al 75 % del RM (90 kg)» y el peso se precarga con esos kilos; el historial de periodos y la descarga lo contemplan. La progresión automática queda plegada en halterofilia y no se combina con el %.
- **fix (fuerza simple):** el formulario ya no muestra ni exige «Series» cuando la progresión es fuerza simple; se guarda el máximo de la secuencia (mismo tope del trigger `limitar_series_por_ejercicio`).
- **fix (Definir plan):** sexo y estatura se precargan del perfil, indicando su origen; la estatura sigue a la editada en la cabecera de la ficha (antes quedaba la del primer montaje) y avisa si está fuera de 100–250 cm.

## 2026-11-28 · Paso 43 — Nombres de día con sugerencia automática y editores compactos
- **feat (rutinas):** El día de la rutina tiene un desplegable de **nombres predefinidos** (por zona, patrón o enfoque; también al agregar un día) y un **título sugerido automático** según sus ejercicios (`lib/nombresDia.js`, puro): halterofilia (Snatch / Clean & Jerk), fuerza (sentadilla, press banca, peso muerto, press militar) e hipertrofia (grupo muscular dominante), p. ej. «Día 1 · Snatch + Sentadilla + Hipertrofia espalda y bíceps». Mientras el nombre sea genérico («Día 2») se actualiza solo al cambiar los ejercicios; si el entrenador escribe o elige un nombre, ya no se toca. Botón «Usar sugerencia» y aviso de cambios sin guardar. Nada se guarda hasta «Guardar día».
- **feat (menos scroll):** Nuevo `components/Plegable.jsx`. En el editor de rutinas los **días y ejercicios** y en el creador de dieta las **comidas y alimentos** se ven compactos (título + resumen: series×reps/RPE/descanso, o kcal y macros) y se expanden para editar. Lo recién agregado nace abierto; lo guardado, plegado. El contenido no se desmonta al plegar (no se pierde lo escrito). En las comidas, subir/bajar y «Quitar» del alimento quedan visibles sin abrir.
- **fix/chore:** la consulta del editor ahora pide `exercises.tipo_ejercicio` (necesario para el título). Sin SQL ni dependencias nuevas.

## 2026-11-28 · Paso 42 — Rangos de reps, fuerza simple por semana, estatura/lesiones y alimentos en el check-in
- **feat (rutinas):** El editor ofrece una lista de **rangos de repeticiones de referencia** (halterofilia/potencia, fuerza en compuestos, musculación, resistencia; `lib/rangosReps.js`, criterio basado en ACSM 2009) que rellena reps mín./máx. (siguen editables). **Fuerza simple:** en vez de marcar casillas, se eligen series mín./máx. y reps mín./máx. y la secuencia se arma sola (`escaleraDeRango`): cada semana sube una serie, luego una repetición y al terminar el peso; el editor muestra cuántas semanas dura. El atleta ve **solo las series y reps de su semana** (`textoPrescripcion(fila, meta)`, «Paso 3 de 9»), no la escalera completa; el entrenador ve un resumen («2–4 series × 1–3 reps · 9 pasos»). Se guarda en la misma columna `escalera` (sin cambio de formato).
- **feat (perfil):** Ficha del atleta con edad (calculada de la fecha de nacimiento) y **estatura** editable (`PerfilFisicoAtleta`, RPC `set_estatura_atleta`) e **historial de lesiones** (`LesionesAtleta`, tabla `athlete_injuries`: zona, gravedad, fechas, restricciones; el atleta solo lee las suyas).
- **feat (check-in):** Si ayer consumió **más o menos** calorías, el atleta puede anotar los alimentos del catálogo que lo explican, en gramos o en **porciones genéricas** («2 huevos»; `AjusteCaloriasCheckIn`). Las kcal las calcula un trigger en la base de datos. Nueva vista **Calorías de la semana** (`CaloriasSemana`, `lib/caloriasSemana.js`): calorías por día, total semanal y déficit/superávit semanal frente al plan, en Nutrición del atleta y en la ficha del entrenador. El catálogo guarda la porción de cada alimento (editable en `FormAlimento`).
- **db:** `migracion_28_checkin_alimentos_lesiones.sql` — `foods.porcion_g/porcion_nombre`, `daily_check_ins.alimentos_ajuste/calorias_ajuste` + trigger `calcular_ajuste_checkin`, RPC `buscar_alimentos_checkin` y `set_estatura_atleta`, tabla `athlete_injuries`. **Aplicar SQL primero.**

## 2026-11-28 · Paso 41 — Biblioteca base de ejercicios y alimentos (migración 27)
- **data:** `migracion_27_biblioteca_base.sql` agrega 256 ejercicios (43 de halterofilia, 40 variantes de fuerza, el resto de musculación por grupo muscular y funcionales) con tipo, descripción corta y músculos (850 filas en `exercise_muscles`), y 205 alimentos al catálogo `foods` (básicos de nutrición deportiva y comida colombiana, por 100 g). `on conflict do nothing`: no pisa nada y se puede repetir. Sin cambios de código ni de esquema; sin sentencias destructivas. Valores nutricionales aproximados (editables desde `/admin/alimentos`).

## 2026-11-28 · Paso 40 — Admin compacto (solo presentación)
- **style:** En escritorio (`lg:`), `Alimentos`, `Ejercicios` y `Usuarios` pasan a dos columnas: formulario de «Nuevo …» fijo a la izquierda (en Alimentos y Ejercicios siempre visible y se vacía tras guardar o cancelar) y lista compacta a la derecha (filas de una línea, filtros en una sola fila, botones más bajos). En celular se conserva el botón que abre el formulario. `FormEjercicio` usa ids únicos por formulario; `EditarAtleta` en 2 columnas; check-ins de la ficha en 2 columnas. Sin SQL ni cambios de lógica.

## 2026-11-28 · Pasos 38 y 39 — Interior del atleta y gráficas (solo presentación)
- **style (paso 38):** `Entrenar` con tarjeta de rutina y barra de progreso semanal (mismos números), días en 2–3 columnas en escritorio; sesión (`EntrenarDia`) con ejercicios en 2 columnas en `lg:` y verde `exito` para lo completado; etiquetas/bloques con `halterofilia`/`musculacion`. `Mis datos`: gráficas de peso lado a lado, 4 tarjetas resumen e historial en rejilla. `Nutrición`: comidas a la izquierda y objetivo/7 días a la derecha. `CONTENIDO_ATLETA` llega a `max-w-5xl` en `lg:`.
- **style (paso 39):** `lib/estiloGrafico.js` (ejes, rejilla punteada, tooltip y cursor comunes) y `components/CajaGrafico.jsx` (alto propio y ~30 % más alto desde `md:`); las 5 gráficas lo usan. Mismos datos, cálculos y textos. Sin SQL.

## 2026-11-28 · Paso 37 — Rediseño visual y marco de escritorio
- **style:** Nuevos tokens en `@theme` (`elevada`, `borde-suave`, `borde-campo`, `primario-fuerte`, `exito`, `halterofilia`, `musculacion`); todos los hex sueltos migrados a tokens (las gráficas usan `var(--color-*)`). Foco visible global, hover en botones y `tabular-nums` en toda la app. Etiquetas de disciplina suaves en `EntrenarDia`.
- **feat (solo presentación):** Escritorio (`md:`/`lg:`): barra lateral (`MarcoApp`) con logo, usuario/rol, navegación y «Cerrar sesión» para atleta y entrenador; barra inferior del atleta `md:hidden`; contenido más ancho (`CONTENIDO_ATLETA`/`CONTENIDO_ADMIN`). El celular queda igual. Sin cambios de rutas, datos ni lógica.
- **style:** Marca nueva (`Logo`, `favicon.svg`, PNG de la PWA regenerados) y login rediseñado (tarjeta centrada, mostrar/ocultar contraseña, aviso de acceso privado); `PaginaCentrada` para recuperar/restablecer/estados.
- **docs:** `AGENTS.md` §4 actualizado (anchos). Sin SQL.

## 2026-11-28 · Paso 36 — Plan nutricional inteligente conectado a «Comidas del día»
- **feat:** «Plan nutricional» es ahora un configurador (`ConfiguradorPlan`): objetivo físico (déficit/recomposición/volumen), intensidad (conservadora/moderada/agresiva) y tipo de dieta; con edad (de la fecha de nacimiento), peso (precargado de la última medición/check-in), estatura, sexo y actividad calcula metabolismo basal (Mifflin-St Jeor), gasto, calorías y macros (`lib/planNutricional.js`, sin IA). Proteína/carbos/grasas en g y % editables; al editar uno los demás se reequilibran (con «Fijar»); gasto editable; estado calórico automático. Un plan manual sigue funcionando.
- **feat:** «Comidas del día» usa el plan vigente como ÚNICA referencia (`ObjetivoDieta`, `usePlanVigente`, `ajustarAlPlan` en `lib/dieta.js`): ajuste automático de gramos al agregar/quitar/cambiar alimentos y al cambiar el plan; escribir gramos fija ese alimento; «Reajustar al plan», «Soltar gramos fijados», reparto por comida (`peso_reparto`). Al abrir no se modifica el menú guardado.
- **refactor:** se elimina `CalculadoraDieta` (calculadora independiente). `PlanNutricionalCard`, `Nutricion` y `PanelAtleta` muestran objetivo/intensidad/dieta.
- **db:** `migracion_26_plan_configurador.sql` — columnas de datos físicos en `profiles`, configuración en `nutrition_plans`, ajustes de autocálculo en `meals`/`meal_foods`, `set_nutrition_plan` y `set_meal_plan` reemplazadas. **Aplicar SQL primero.**

## 2026-11-27 · Paso 35 — PWA sin internet (datos locales y cola de sincronización)
- **feat:** El atleta puede abrir la app, ver su rutina/metas/plan nutricional y registrar check-in, series, cierres y *Terminar rutina* sin señal. Los datos se guardan en IndexedDB por usuario y los registros pendientes suben solos en orden (id y hora generados en el celular, subida idempotente y sin duplicados). `IndicadorConexion` muestra el estado y los pendientes; `NotaDatosGuardados` avisa cuando se ve una copia. Acciones del entrenador/IA sin internet muestran aviso claro (`AvisoSoloConConexion`, `exigirConexion`).
- **fix:** Con el token vencido y sin red ya no se cae al login: sesión local con perfil recordado (`AuthProvider`, `identidadLocal.js`).
- **refactor:** `lib/almacenLocal.js`, `cacheOffline.js`, `colaOffline.js`, `vistaOffline.js`, `useCola.js`, `conexion.js`; `cargarComidas`/`cargarDescarga` devuelven también `errorBD`. `vite.config.js` deja explícito `navigateFallback`. Sin cambios de SQL.

## 2026-11-27 · Paso 34 — Catálogo de alimentos y autocálculo de gramos
- **feat:** Catálogo propio de alimentos (`/admin/alimentos`, `Alimentos`, `FormAlimento`) con crudo/cocido, macros por 100 g y búsqueda ligera (`lib/buscarAlimentos.js`, `useBusquedaAlimentos`). Creador de dieta (`PlanComidas`) con `BuscadorAlimentos` y `CalculadoraDieta`: calcula gramos con `lib/dieta.js` (JS puro, sin IA), edición manual, intercambio de alimentos y totales por comida/día en vivo. `ListaComidas` y `Nutricion` muestran estado crudo/cocido, gramos exactos y macros.
- **db:** `migracion_25_catalogo_alimentos.sql` — tabla `foods` (RLS solo admin) + seed, snapshot en `meal_foods` y `set_meal_plan` actualizada. **Aplicar SQL primero** (independiente de la 24).
- **refactor:** `lib/comidas.js` (snapshot, intercambio), `lib/cargarComidas.js`, `lib/alimentos.js`.

## 2026-11-27 · Paso 33 — Peso del check-in en tendencia y peso actual
- **feat:** El peso del check-in diario se suma, solo en la vista del atleta (`MisMediciones`), a la tendencia/proyección, la oscilación y "Peso actual". La gráfica marca con punto hueco los pesos de check-in y con relleno los oficiales; si el mismo día hay medición oficial, manda esa.
- **refactor:** `lib/pesoCombinado.js` (`combinarPesos`). No copia nada a `metrics` (invariante 2) ni requiere SQL.

## 2026-11-27 · Paso 32 — Semana de descarga
- **feat:** El entrenador activa/cancela una semana de descarga (7 días desde hoy) en la pestaña Entrenamiento (`DescargaAtleta.jsx`). El atleta ve aviso (`AvisoDescarga.jsx`) y una meta liviana por ejercicio (series −40 %, carga −10 % / −20 % en halterofilia, RPE ≤ 7, progresión en pausa) sin tocar su rutina; al terminar vuelve solo a lo anterior.
- **db:** `migracion_24_semana_descarga.sql` — tabla `deload_weeks` (RLS, solo lectura directa), `routine_logs.en_descarga` + trigger, RPC `activar_descarga` / `cancelar_descarga` y `ultimas_series_por_ejercicio` ignora series de descarga. **Aplicar SQL primero.**
- **refactor:** `lib/descarga.js`, `lib/cargarDescarga.js`; `seriesObjetivoDe` (`lib/cierres.js`) acepta la descarga.

## 2026-11-27 · Paso 31 — Nutrición principal y comidas del día
- **feat:** Pestaña principal **Nutrición** (`/atleta/nutricion`, redirige desde `/atleta/datos/nutricion`) con tarjetas plegables de comidas del día, objetivo diario y promedio 7d. Editor de menú en ficha admin (`PlanComidas.jsx`) con borrador, reordenamiento y alerta sin guardar.
- **db:** `migracion_23_comidas_del_dia.sql` — tablas `meals`, `meal_foods`, RLS y RPC atómica `set_meal_plan` (desacoplada de `nutrition_plans`). **Aplicar SQL primero.**
- **refactor:** `lib/comidas.js`, `lib/cargarComidas.js`, `ListaComidas.jsx`.

## 2026-11-26 · Paso 30 — Buscador en récords y 1RM por fecha
- **feat:** Buscador de ejercicios sin tildes/mayúsculas en `RecordsAtleta` (carga perezosa al seleccionar) y gráfica principal de 1RM estimado por fecha con lista de últimas 8 marcas en `GraficosRecord`.
- **refactor:** `normalizarBusqueda` y `filtrarEjercicios` en `lib/records.js`.

## 2026-11-26 · Paso 29 — Periodos de la rutina (snapshots)
- **feat:** Vista `HistorialRutina` en ficha admin con comparativa de cambios entre versiones de rutina y actividad real del atleta por periodo.
- **db:** `migracion_22_historial_rutina.sql` — tabla `routine_versions`, funciones `foto_rutina`, `congelar_version_rutina`, `resumen_periodo_rutina` y triggers `before`. **Aplicar SQL primero.**
- **refactor:** `lib/versionesRutina.js`.

## 2026-11-26 · Paso 28 — Descansos rápidos en editor
- **feat/refactor:** Botones de 30 s, 1, 2 y 3 min (`DESCANSOS_RAPIDOS` en `lib/rutinas.js`) en `EditorRutina`.

## 2026-11-26 · Paso 27 — Panel general en ficha del atleta
- **feat/refactor:** Pestaña *Resumen* convertida en `PanelAtleta` (`lib/panelAtleta.js`) con bloque "Atención", tarjetas KPI clicables hacia cada sección e índice de navegación en pestañas.

## 2026-11-26 · Paso 26 — Historial continuo por ejercicio (rutinas largas)
- **fix/db:** `migracion_21_ultima_vez_por_ejercicio.sql` — RPC `ultimas_series_por_ejercicio` (`lateral join`) para evitar que ejercicios poco frecuentes pierdan su progresión por límites globales de filas. **Aplicar SQL primero.**

## 2026-11-26 · Paso 25 — Vista solo lectura de días realizados
- **feat/refactor:** `ResumenDiaRealizado.jsx` y `resumenDiaRealizado` en `lib/cierres.js` para consultar series y cierres de días ya completados en la semana.

## 2026-11-26 · Paso 24 — Gestión de usuarios admin
- **feat:** Pantalla `/admin/usuarios` (`GestionUsuarios`, `FormNuevoAtleta`, `EditarAtleta`) y Edge Function `admin-usuarios` (alta, cambio de contraseña y bloqueo de acceso).
- **db:** `migracion_20_gestion_usuarios.sql` — `profiles.activo` y RPC `set_perfil_atleta`. **Aplicar SQL y desplegar función antes del código.**

## 2026-11-26 · Paso 23 — Cumpleaños y fecha de nacimiento
- **feat/db:** `migracion_19_fecha_nacimiento.sql` (`profiles.fecha_nacimiento`, trigger y RPC `set_fecha_nacimiento`), `CumpleanosAtletas.jsx`, `FechaNacimientoAtleta.jsx` y `lib/cumpleanos.js`.

## 2026-11-26 · Paso 22 — Peso opcional en check-in
- **feat/db:** `migracion_18_peso_en_checkin.sql` (`daily_check_ins.peso_corporal_kg` 20–400 kg) visible en check-ins del entrenador.

## 2026-11-26 · Paso 21 — Cumplimiento calórico en 3 estados
- **feat/db:** `migracion_17_cumplimiento_calorias.sql` (`cumplio`/`menos`/`mas` + trigger de compatibilidad con booleano legado).

## 2026-11-26 · Paso 20 — Check-in diario obligatorio
- **feat:** `PantallaAtleta` bloquea rutas hijas y oculta barra inferior hasta completar el check-in del día local.

## 2026-11-26 · Pasos 18 y 19 — Gráficas de tendencia, oscilación y progreso por ejercicio
- **feat:** `GraficoTendenciaPeso` (`lib/tendenciaPeso.js`, proyección 14d), `GraficoOscilacionPeso` (`lib/oscilacionPeso.js`) y evolución de peso/reps por sesión en `GraficosRecord` (`LineaTemporal.jsx`).

## 2026-11-26 · Pasos 15, 16 y 17 — Tipos de ejercicio, rutina híbrida y cargas
- **feat/db:** `migracion_15` (`tipo_ejercicio`, excluye `aislado` de 1RM en `v_athlete_prs`), `migracion_16` (`modo_hibrido` y `bloque` halterofilia/musculación con triggers) y pantalla `CargasAtleta` (`lib/bloques.js`).

## 2026-11-26 · Pasos 13 y 14 — Cierre de ejercicio con nota y días realizados
- **feat/db:** `migracion_13` (`exercise_closures` con nota obligatoria) y `migracion_14` (`routine_day_completions` + trigger `bloquear_dia_realizado` semanal lunes–domingo).

## 2026-11-25 · Pasos 11B y 12 — Progresión automática, tope de series, RPE opcional y PWA prompt
- **feat/db:** `migracion_11` (`progresion_tipo` doble/escalera + `set_progresion`), `migracion_12` (`pide_rpe` + trigger `limitar_series_por_ejercicio`), `AvisoActualizacion` (`registerType: 'prompt'`), flujo `/recuperar` + `/restablecer` y marca **MyProgress**.

## 2026-11-21 a 2026-11-22 · Pasos 0 a 10 — Base del proyecto
- **feat/db:** Auth/RLS, check-ins, mediciones (`migracion_03`), rutinas (`migracion_04`), check-in único (`migracion_05`), volumen muscular (`migracion_06`), récords/1RM (`migracion_07`), plan nutricional versionado (`migracion_08`), ciclos/lista negra/ejercicios (`migracion_09` + pestañas en ficha admin) y Edge Function IA en pausa (`migracion_02`).