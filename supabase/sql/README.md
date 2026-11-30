# Scripts SQL de la base de datos

Estos archivos son la **fuente de verdad del esquema** de Supabase. Se ejecutan **a mano**, una sola vez cada uno y **en orden**, en el SQL Editor (*New snippet* → pegar → *Run*). Guardarlos aquí no los ejecuta: son el registro de lo que ya se aplicó.

## Orden de aplicación

| Orden | Archivo del repositorio | Nombre del snippet en el SQL Editor | Qué hace | Estado |
|---|---|---|---|---|
| 0 | `schema_supabase.sql` | `Gestion_Atletas_Inicial` | Tablas base (`profiles`, `exercises`, `metrics`, `routine_logs`, `ai_load_suggestions`, `daily_check_ins`), trigger que crea el perfil, RLS y 14 ejercicios iniciales | Aplicado |
| 2 | `migracion_02_nutricion_dashboard.sql` | `migracion_02` | Plan nutricional, buzón nutricional de la IA, ciclos de entrenamiento, lista negra por atleta, vistas del dashboard, triggers de seguridad de la IA, `resolve_nutrition_suggestion` | Aplicado |
| 3 | `migracion_03_metricas_admin.sql` | `migracion_03_metricas_admin.sql` | Mediciones solo del admin (el atleta solo lee) e índice único `(user_id, fecha)` | Aplicado |
| 4 | `migracion_04_rutinas.sql` | `migracion_04_Rutinas` | `routines`, `routine_days`, `routine_exercises`, enlace desde `routine_logs`, `activate_routine`, `duplicate_routine` | Aplicado |
| 5 | `migracion_05_checkin_una_vez.sql` | `migracion_05_checkin_una_sola_vez` | El atleta solo crea su check-in (sin modificar ni borrar) | Aplicado |
| 6 | `migracion_06_volumen_muscular.sql` | `migracion_06_volumen_por_musculo` | `muscle_groups`, `exercise_muscles`, `set_exercise_muscles` y músculos de los 14 ejercicios iniciales | Aplicado |
| 7 | `migracion_07_records_por_peso.sql` | `migracion_07_records_por_peso` (nombre sugerido) | Vista `v_best_reps_by_weight`: mejor cantidad de repeticiones con cada peso (récords) | Aplicado con el paso 8 |
| 8 | `migracion_08_plan_nutricional.sql` | `migracion_08_plan_nutricional` (nombre sugerido) | Función `set_nutrition_plan`: el entrenador define o cambia el plan nutricional (cierra el vigente y crea el nuevo) | Aplicado con el paso 9 |
| 9 | `migracion_09_ejercicios_video_seguro.sql` | `migracion_09_ejercicios_video_seguro` (nombre sugerido) | Regla CHECK: el `video_url` de un ejercicio solo puede ser http/https | Aplicado con el paso 10 |
| 11 | `migracion_11_progresion.sql` | `migracion_11_progresion` (nombre sugerido) | Progresión automática: columnas `progresion_tipo`, `escalera`, `incremento_kg` y `peso_inicial_kg` en `routine_exercises` (con CHECK), función `set_progresion` y `duplicate_routine` actualizada | Aplicado (el archivo es el mismo texto que se ejecutó) |
| 12 | `migracion_12_series_y_rpe.sql` | `migracion_12` (nombre sugerido) | Columna `pide_rpe`, trigger `limitar_series_por_ejercicio` y `duplicate_routine` actualizada | Aplicado |
| 13 | `migracion_13_cierre_ejercicio.sql` | `migracion_13_cierre_ejercicio` (nombre sugerido) | Tabla `exercise_closures`: ejercicio finalizado con nota obligatoria, con RLS | Aplicado |
| 14 | `migracion_14_dias_realizados.sql` | `migracion_14_dias_realizados` (nombre sugerido) | Tabla `routine_day_completions` (día realizado por semana, con RLS) y trigger `bloquear_dia_realizado` | Aplicado |
| 15 | `migracion_15_tipo_ejercicio_1rm.sql` | `migracion_15_tipo_ejercicio_1rm` (nombre sugerido) | Columna `exercises.tipo_ejercicio` (compuesto/fuerza/halterofilia/aislado) y vista `v_athlete_prs` sin 1RM para aislados | Aplicado |
| 18 | `migracion_18_peso_en_checkin.sql` | `migracion_18_peso_en_checkin` (nombre sugerido) | Columna `daily_check_ins.peso_corporal_kg` (opcional, CHECK 20–400) | Aplicado |
| 19 | `migracion_19_fecha_nacimiento.sql` | `migracion_19_fecha_nacimiento` (nombre sugerido) | Columna `profiles.fecha_nacimiento` (opcional, CHECK ≥ 1900), trigger `validar_fecha_nacimiento` (no futura) y RPC `set_fecha_nacimiento` (solo admin) | Aplicado |
| 20 | `migracion_20_gestion_usuarios.sql` | `migracion_20_gestion_usuarios` (nombre sugerido) | Columna `profiles.activo` (estado del atleta) y RPC `set_perfil_atleta` (solo admin: nombre y fecha de nacimiento) | **Pendiente de aplicar** |
| 23 | `migracion_23_comidas_del_dia.sql` | `migracion_23` | Tablas `meals` y `meal_foods` (comidas del día con alimentos y cantidades exactas, con RLS: el atleta lee, solo el admin escribe) y RPC `set_meal_plan` (reemplaza el menú completo de un atleta, todo o nada). Contiene un `delete` dentro de la función (solo actúa al guardar desde la app) | **Pendiente de aplicar** |
| 26 | `migracion_26_plan_configurador.sql` | `migracion_26` | Configurador del plan nutricional: `profiles.sexo`, `estatura_cm`, `nivel_actividad` (solo admin los edita); `nutrition_plans.objetivo_fisico`, `intensidad`, `tipo_dieta`, `tmb_kcal`, `gasto_kcal`, `peso_base_kg` (todo o nada por CHECK); `set_nutrition_plan` reemplazada (firma ampliada, la llamada antigua de 7 parámetros sigue funcionando); `meals.peso_reparto`, `meal_foods.rol_macro`, `gramos_fijos` y `set_meal_plan` reemplazada (acepta esos campos). Contiene un `drop function` y el `delete` de `set_meal_plan` | **Pendiente de aplicar** |
| 39 | `migracion_39_dias_entreno_trabajo.sql` | `migracion_39` | `nutrition_plans.dias_entrena`, `dias_trabaja` (`smallint[]`, días ISO 1–7) y `reduccion_dias_libres_pct` (1–50, NULL = sin reducción) con CHECK; reemplaza `set_nutrition_plan` (3 parámetros nuevos con valor por defecto). **Contiene `drop function` (aviso esperable) y se puede repetir.** | Pendiente de aplicar |
| 38 | `migracion_38_reemplazar_ejercicio_rutina.sql` | `migracion_38` | RPC `reemplazar_ejercicio_rutina(uuid, uuid)` (solo admin): cambia el ejercicio de una fila de `routine_exercises` conservando su contexto (orden, bloque, series, reps, RPE, descanso, notas, progresión), reinicia peso inicial, RM de referencia y % del RM (salvo halterofilia) y desenlaza (`routine_exercise_id = null`) las series y cierres del ejercicio anterior. `create or replace`, repetible; sin cambios de tablas ni `drop`/`delete`. Requiere 04, 13, 15, 22 y 30. **Aplicar ANTES de subir el código** | **Pendiente de aplicar** |
| 37 | `migracion_37_aductores_y_biblioteca_ampliada.sql` | `migracion_37` | Carga de datos (sin cambios de esquema): músculo `aductores` en `muscle_groups` (orden 13; pantorrillas y core pasan a 14 y 15), 71 ejercicios nuevos con tipo, descripción y músculos (accesorios y aislados con `calcula_1rm = false`), aductores secundarios (0,5) en peso muerto sumo, sentadilla sumo con mancuerna y zancada lateral, y 50 alimentos elaborados en `foods` con porción. Usa `on conflict do nothing` y se puede repetir. Requiere 06, 15, 25, 28 y 35 (la 27 es recomendable). No requiere subir código. Sin `drop` ni `delete` (solo 2 `update` de `orden`) | **Pendiente de aplicar** |
| 36 | `migracion_36_cardio.sql` | `migracion_36` | Tabla `routine_cardio` (cardio por día de rutina: modalidad, minutos, pulsaciones, inclinación y velocidad en caminadora; RLS como `routine_exercises`; versiona el historial) y actualiza `duplicate_routine`, `duplicate_routine_day` y `foto_rutina` para copiar/incluir el cardio. Requiere 04, 22 y 35. **Aplícala antes del código.** |
| 35 | `migracion_35_pausa_y_calcula_1rm.sql` | `migracion_35` | `pausa_estiramiento` (rutina), `con_pausa` (series), `exercises.calcula_1rm`; vistas de récords por variante; hiperextensiones sin 1RM; `duplicate_routine`, `duplicate_routine_day` y `foto_rutina` actualizadas. Requiere 04, 07, 15, 22, 27, 29, 33 y 34. **Aplícala antes del código.** |
| 34 | `migracion_34_duplicar_dia.sql` | `migracion_34` | RPC `duplicate_routine_day(p_day_id, p_nombre)`: copia un día con todos sus ejercicios (y TODA su configuración, incluidos peso inicial y RM de referencia) al final de la misma rutina, de forma atómica. No elimina nada | **Pendiente de aplicar** (después de la 33) |
| 33 | `migracion_33_objetivos_volumen.sql` | `migracion_33` | Tabla `routine_muscle_targets` (grupos prioritarios y series semanales objetivo por rutina; RLS: solo admin lee, se escribe solo con la RPC `set_routine_muscle_targets`) y `duplicate_routine` reemplazada para copiar también los objetivos. Contiene un `delete` interno en la RPC (el SQL Editor puede avisar «Potential issue detected») | **Pendiente de aplicar** (después de la 32) |
| 32 | `migracion_32_elecciones_comidas.sql` | `migracion_32` | Tabla `meal_choices`: la opción (1–3) que el atleta elige en cada comida, solo inserción (la vigente es la más reciente por día y comida), con RLS: el atleta inserta y lee las suyas, el admin todo. Se guarda el nombre de la comida (no un enlace) porque `set_meal_plan` recrea las comidas. No elimina nada | **Pendiente de aplicar** (después de la 31) |
| 31 | `migracion_31_comidas_alternativas.sql` | `migracion_31` | Comidas con 3 opciones: `meal_foods.opcion` (1–3; lo existente queda en la opción 1), unicidad de orden por opción `(meal_id, opcion, orden)` y `set_meal_plan` reemplazada (misma firma; acepta `alternativas`). Contiene un `drop constraint` de la unicidad vieja y el `delete` interno de `set_meal_plan`. Repetible | **Pendiente de aplicar** |
| 30 | `migracion_30_porcentaje_tipo_halterofilia.sql` | `migracion_30` | Reemplaza el CHECK de la 29 por el trigger `validar_porcentaje_rm` (% del RM en bloque o ejercicio de tipo halterofilia) y ajusta `reiniciar_bloques_sin_hibrido`. Requiere 15 y 29. Solo un `drop constraint` de la regla antigua | **Pendiente de aplicar** |
| 29 | `migracion_29_halterofilia_porcentajes.sql` | `migracion_29` | Halterofilia: `routine_exercises.porcentaje_rm` y `rm_referencia_kg` con CHECK (solo bloque halterofilia; RM solo con porcentaje) y reemplaza `reiniciar_bloques_sin_hibrido`, `duplicate_routine` y `foto_rutina`. Requiere 04, 11, 12, 16 y 22. No elimina nada | **Pendiente de aplicar** |
| 28 | `migracion_28_checkin_alimentos_lesiones.sql` | `migracion_28` | Porción genérica en `foods` (`porcion_g`, `porcion_nombre`, con seed aproximado), `daily_check_ins.alimentos_ajuste` y `calorias_ajuste` con el trigger `calcular_ajuste_checkin` (las kcal las calcula la base), RPC `buscar_alimentos_checkin` (búsqueda del atleta sin abrir `foods`) y `set_estatura_atleta`, y tabla `athlete_injuries` (historial de lesiones, RLS: admin escribe, atleta lee las suyas). No elimina nada | **Pendiente de aplicar** |
| 27 | `migracion_27_biblioteca_base.sql` | `migracion_27` | Carga de datos (sin cambios de esquema): 256 ejercicios nuevos con tipo, descripción y músculos (`exercise_muscles`) y 205 alimentos nuevos en `foods`. Usa `on conflict do nothing`: no pisa lo existente y se puede repetir. Requiere migraciones 06, 15 y 25. No elimina nada | **Pendiente de aplicar** |
| 25 | `migracion_25_catalogo_alimentos.sql` | `migracion_25` | Tabla `foods` (catálogo de alimentos por 100 g, estado crudo/cocido/n/a, macro dominante generada, RLS solo admin) con seed de ~92 alimentos, columnas de snapshot en `meal_foods` (`food_id`, `estado`, macros base y asignados) y `set_meal_plan` reemplazada (misma firma; calcula y valida el snapshot). Contiene el `delete` de `set_meal_plan` | **Pendiente de aplicar** |
| 24 | `migracion_24_semana_descarga.sql` | `migracion_24` | Tabla `deload_weeks` (semana de descarga de 7 días, RLS solo lectura), columna `routine_logs.en_descarga` con trigger, RPC `activar_descarga` y `cancelar_descarga`, y `ultimas_series_por_ejercicio` ignorando series de descarga (`create or replace`). No elimina nada | **Pendiente de aplicar** |
| 22 | `migracion_22_historial_rutina.sql` | `migracion_22` | Tabla `routine_versions` (periodos de la rutina con foto de la prescripción), funciones `foto_rutina`, `congelar_version_rutina` y `resumen_periodo_rutina` y triggers que guardan la foto antes de ajustar una rutina con series registradas. No elimina nada | **Pendiente de aplicar** |
| 21 | `migracion_21_ultima_vez_por_ejercicio.sql` | `migracion_21` | Función `ultimas_series_por_ejercicio`: las series más recientes de cada ejercicio por separado, para que la progresión no pierda el historial en rutinas de larga duración. No elimina nada | **Pendiente de aplicar** |
| 17 | `migracion_17_cumplimiento_calorias.sql` | `migracion_17_cumplimiento_calorias` (nombre sugerido) | Columna `daily_check_ins.cumplimiento_calorias` (cumplio/menos/mas, con CHECK), copia de los "sí" antiguos y trigger que mantiene sincronizado el sí/no antiguo | Aplicado |
| 16 | `migracion_16_rutina_hibrida.sql` | `migracion_16_rutina_hibrida` (nombre sugerido) | `routines.modo_hibrido`, `routine_exercises.bloque`, dos triggers y `duplicate_routine` actualizada | Aplicado |

La migración 10 (IA, paso 11A) no está en este repositorio.

No existe una "migración 01": el esquema inicial hace de base. La numeración sigue la de las migraciones.

## Dependencias

- La 37 requiere la 06 (`muscle_groups`, `exercise_muscles`), la 15 (`tipo_ejercicio`), la 25 (`foods`), la 28 (`porcion_g`, `porcion_nombre`) y la 35 (`calcula_1rm`). La 27 es recomendable: sin ella, los aductores no se suman a los 3 ejercicios existentes (peso muerto sumo, sentadilla sumo con mancuerna y zancada lateral). No necesita código nuevo.
- La 33 requiere la 04 (`routines`), la 06 (`muscle_groups`) y la 29 (base de `duplicate_routine`). **Aplícala antes de desplegar el código del paso 47.**
- La 34 requiere la 04, la 11, la 12, la 16 y la 29 (columnas de `routine_exercises`). **Aplícala antes de desplegar el código del paso 48.** Orden: 33 y luego 34.
- La 02 requiere el esquema inicial.
- La 03 y la 05 modifican políticas de tablas creadas antes.
- La 04 requiere la 02 (usa `training_cycles`).
- La 06 requiere el esquema inicial (usa `exercises`).
- La 09 requiere el esquema inicial (usa `exercises`).
- La 08 requiere la 02 (usa `nutrition_plans`).
- La 07 requiere el esquema inicial y la 02 (usa `routine_logs`; complementa la vista `v_athlete_prs`).
- La 11 requiere la 04 (usa `routine_exercises` y `duplicate_routine`).
- La 16 requiere la 04, la 11 y la 12 (usa `pide_rpe` y reemplaza `duplicate_routine`).
- La 19 requiere el esquema inicial (usa `profiles` e `is_admin()`).
- La 20 requiere la 19 (usa `profiles.fecha_nacimiento` y su trigger). Además, la app nueva necesita desplegar la Edge Function `supabase/functions/admin-usuarios` (ver `docs/ARQUITECTURA.md`, sección 9).
- La 39 requiere la 26 (reemplaza `set_nutrition_plan`). **Aplícala antes de desplegar el código**: los selects del plan leen las columnas nuevas.
- La 27 requiere la 06 (`exercise_muscles`), la 15 (`exercises.tipo_ejercicio`) y la 25 (`foods`). Es solo carga de datos.
- La 21 requiere el esquema inicial (usa `routine_logs` y sus políticas RLS).
- La 25 requiere la 23 (altera `meal_foods` y reemplaza `set_meal_plan`) y el esquema inicial (`is_admin()`); es independiente de la 24.
- Orden recomendado: aplica la 27 (biblioteca) ANTES que la 28: la 28 rellena la porción genérica de TODOS los alimentos que aún no la tengan, incluidos los 205 que agrega la 27. Si la aplicas al revés, los alimentos de la 27 quedan sin porción (el entrenador la puede escribir en el catálogo).
- La 28 requiere la 05 (check-ins), la 17 (`cumplimiento_calorias`), la 25 (`foods`) y la 26 (`profiles.estatura_cm`). **Aplícala antes de desplegar el código del paso 42**: el check-in y la ficha leen las columnas nuevas.
- La 26 requiere la 25 (reemplaza `set_meal_plan` y altera `meal_foods`), la 08 (`set_nutrition_plan`) y la 19 (`profiles.fecha_nacimiento`, que usa el cliente para la edad). **Aplícala antes de desplegar el código del paso 36**: la app lee las columnas nuevas.
- La 24 requiere el esquema inicial (usa `profiles`, `routine_logs` e `is_admin()`); vuelve a definir la función de la 21, así que no exige tenerla aplicada antes.
- La 23 requiere el esquema inicial (usa `profiles` e `is_admin()`); no depende de la 22.
- La 22 requiere la 04, la 11, la 12 y la 16 (la foto lee `routine_exercises` con `bloque`, `pide_rpe` y la progresión) y el esquema inicial (`is_admin()`).
- La 17 y la 18 requieren el esquema inicial y la 05 (modifican `daily_check_ins`).
- La 15 requiere el esquema inicial y la 02 (modifica `v_athlete_prs` y `exercises`).
- La 13 y la 14 requieren el esquema inicial y la 04 (usan `routines`, `routine_days`, `routine_exercises`).

## Reglas

1. **Nunca edites un script ya aplicado.** Un cambio nuevo es un archivo nuevo: `migracion_07_descripcion.sql`, luego `08`, etc.
2. Cada migración nueva debe: explicar en comentarios qué hace y por qué, activar RLS con políticas si crea tablas, y validar su sintaxis antes de entregarse.
3. **Primero la base de datos, después el código** que depende de ella.
4. **No vuelvas a ejecutar** un script ya aplicado: fallaría con "already exists" o duplicaría datos.
5. Al agregar una migración: súbela aquí, añade su fila a la tabla de arriba y actualiza `docs/ARQUITECTURA.md` y `docs/CHANGELOG.md`.

## Avisos esperables del SQL Editor

Supabase muestra "Potential issue detected" cuando un script contiene `drop` o `delete`. Es normal en estos casos: la 02, la 03 y la 05 eliminan políticas o índices antiguos para reemplazarlos, y la 06 contiene un `delete` dentro de una función que solo se ejecuta cuando guardas los músculos de un ejercicio desde la app. Ninguna borra tablas ni datos de los usuarios. La 23 contiene un `delete` dentro de la función `set_meal_plan` (borra las comidas anteriores del atleta para reemplazarlas, solo cuando el entrenador pulsa "Guardar comidas"), por eso puede mostrar el aviso; no borra tablas ni datos de otros atletas. La 25 conserva ese mismo `delete` (reemplaza `set_meal_plan`), por eso también puede mostrar el aviso; la 28 no elimina nada (solo columnas, funciones, una tabla y un `update` con `where` que rellena porciones), así que no debería mostrar el aviso; la 26 también lo conserva y además contiene un `drop function` (reemplaza la firma antigua de `set_nutrition_plan`), por lo que puede mostrar el aviso; su seed usa `on conflict do nothing`. La 07, la 08, la 09, la 11, la 17, la 18, la 19, la 20, la 21 y la 22 no eliminan nada (vistas, funciones, columnas y reglas de validación nuevas), así que no deberían mostrar el aviso.
