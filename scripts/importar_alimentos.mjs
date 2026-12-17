// =====================================================================
// scripts/importar_alimentos.mjs — productos de D1 y Ara desde Open Food Facts (datos abiertos, licencia ODbL).
//
// Open Food Facts lo llena la gente y puede tener errores, así que NADA entra solo:
//   1) node scripts/importar_alimentos.mjs descargar     -> crea alimentos_revision.csv
//   2) Abre el CSV, compara cada fila con la etiqueta (columna `ficha` trae la foto) y escribe «si» en `revisado`.
//   3) node scripts/importar_alimentos.mjs sql           -> crea supabase/sql/migracion_NN_alimentos_tiendas.sql
// Sin dependencias. Los valores son por 100 g (o por 100 ml en líquidos).
// =====================================================================
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const TIENDAS = ['d1', 'ara']
const CSV = 'alimentos_revision.csv'
const CARPETA_SQL = 'supabase/sql'

// Siguiente número de migración libre, mirando los archivos que ya existen.
export const siguienteMigracion = (nombres) => Math.max(0, ...nombres.map((n) => Number(/^migracion_(\d+)/.exec(n)?.[1] ?? 0))) + 1
const CATEGORIAS = ['proteina', 'carbohidrato', 'grasa', 'lacteo', 'fruta', 'verdura', 'legumbre', 'otro']
const COLUMNAS = ['revisado', 'nombre', 'categoria', 'calorias', 'proteina_g', 'carbohidratos_g', 'grasas_g', 'avisos', 'tienda', 'codigo', 'ficha']

const sinTildes = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const claveNombre = (s) => sinTildes(s).replace(/[^a-z0-9]+/g, ' ').trim()
const uno = (n) => Math.round(n * 10) / 10
const numero = (v) => (v === undefined || v === null || String(v).trim() === '' ? NaN : Number(String(v).replace(',', '.')))

function categoriaDe(etiquetas = []) {
  const t = etiquetas.join(' ')
  const reglas = [['lacteo', /dair|milk|yogurt|cheese/], ['legumbre', /legume|bean|lentil/], ['fruta', /en:fruits\b/], ['verdura', /vegetables-based|en:vegetables\b/],
    ['proteina', /meats|fishes|seafood|eggs|tuna/], ['grasa', /fats|oils|nuts/], ['carbohidrato', /cereal|bread|pasta|rice|biscuit|potato/]]
  return reglas.find(([, r]) => r.test(t))?.[0] ?? 'otro'
}

// Revisa una fila. Devuelve { datos, errores, avisos }: con errores no entra.
export function revisarValores(fila) {
  const errores = []
  const avisos = []
  const nombre = String(fila.nombre ?? '').trim()
  if (nombre.length < 2 || nombre.length > 80) errores.push('nombre de 2 a 80 letras')
  if (!CATEGORIAS.includes(fila.categoria)) errores.push('categoría no válida')
  const [k, p, c, g] = ['calorias', 'proteina_g', 'carbohidratos_g', 'grasas_g'].map((x) => uno(numero(fila[x])))
  if (![k, p, c, g].every((n) => Number.isFinite(n) && n >= 0)) errores.push('faltan valores nutricionales')
  else {
    if (k > 1000 || p > 100 || c > 100 || g > 100 || p + c + g > 100.5) errores.push('valores imposibles por 100 g')
    const estimadas = 4 * p + 4 * c + 9 * g
    if (Math.abs(k - estimadas) > 20 && Math.abs(k - estimadas) > 0.2 * Math.max(k, 1)) avisos.push(`calorías no cuadran con los macros (saldrían ${Math.round(estimadas)})`)
  }
  return { datos: { nombre, categoria: fila.categoria, calorias: k, proteina_g: p, carbohidratos_g: c, grasas_g: g }, errores, avisos }
}

// Producto de la API -> fila del CSV (o null si no sirve).
export function filaDeProducto(prod, tienda) {
  const n = prod.nutriments ?? {}
  const marca = String(prod.brands ?? '').split(',')[0].trim()
  const base = String(prod.product_name_es || prod.product_name || '').trim()
  if (!base || !prod.code) return null
  const conMarca = marca && !claveNombre(base).includes(claveNombre(marca)) ? `${base} (${marca})` : base
  const fila = {
    revisado: '', nombre: conMarca.slice(0, 80), categoria: categoriaDe(prod.categories_tags),
    calorias: n['energy-kcal_100g'], proteina_g: n.proteins_100g, carbohidratos_g: n.carbohydrates_100g, grasas_g: n.fat_100g,
    tienda, codigo: prod.code, ficha: `https://world.openfoodfacts.org/product/${prod.code}`,
  }
  const r = revisarValores(fila)
  if (r.errores.length) return null
  return { ...fila, ...r.datos, avisos: r.avisos.join('; ') }
}

// Un solo registro por producto (mismo código o mismo nombre). Si los valores difieren, lo avisa.
export function sinDuplicados(filas) {
  const porCodigo = new Map()
  const porNombre = new Map()
  const salida = []
  for (const f of filas) {
    if (porCodigo.has(f.codigo)) continue
    porCodigo.set(f.codigo, f)
    const previa = porNombre.get(claveNombre(f.nombre))
    if (previa) {
      const distinto = ['calorias', 'proteina_g', 'carbohidratos_g', 'grasas_g'].some((x) => previa[x] !== f[x])
      if (distinto && !previa.avisos.includes('otro código')) previa.avisos = [previa.avisos, `hay otro código (${f.codigo}) con el mismo nombre y otros valores`].filter(Boolean).join('; ')
      continue
    }
    porNombre.set(claveNombre(f.nombre), f)
    salida.push(f)
  }
  return salida
}

const celda = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
export const aCSV = (filas) => `\ufeff${[COLUMNAS, ...filas.map((f) => COLUMNAS.map((c) => f[c]))].map((l) => l.map(celda).join(';')).join('\r\n')}\r\n`

// Lee CSV con «;» o «,» (Excel cambia el separador según la región).
export function deCSV(texto) {
  const t = texto.replace(/^\ufeff/, '')
  const sep = t.split('\n')[0].includes(';') ? ';' : ','
  const lineas = [[]]
  let campo = ''
  let comillas = false
  for (let i = 0; i < t.length; i++) {
    const ch = t[i]
    if (comillas) {
      if (ch !== '"') campo += ch
      else if (t[i + 1] === '"') { campo += '"'; i++ } else comillas = false
    } else if (ch === '"') comillas = true
    else if (ch === sep) { lineas.at(-1).push(campo); campo = '' }
    else if (ch === '\n') { lineas.at(-1).push(campo); campo = ''; lineas.push([]) }
    else if (ch !== '\r') campo += ch
  }
  if (campo || lineas.at(-1).length) lineas.at(-1).push(campo)
  const [cab, ...resto] = lineas.filter((l) => l.length > 1)
  return resto.map((l) => Object.fromEntries(cab.map((c, i) => [c, l[i] ?? ''])))
}

export function aSQL(filas) {
  const validas = []
  const rechazadas = []
  const vistos = new Set()
  for (const f of filas.filter((x) => sinTildes(x.revisado).trim() === 'si')) {
    const r = revisarValores(f)
    const clave = claveNombre(r.datos.nombre)
    if (r.errores.length) rechazadas.push(`${f.nombre}: ${r.errores.join(', ')}`)
    else if (!vistos.has(clave)) { vistos.add(clave); validas.push(r.datos) }
  }
  const t = (s) => `'${s.replace(/'/g, "''")}'`
  const valores = validas.map((d) => `  (${t(d.nombre)}, ${t(d.categoria)}, ${d.calorias}, ${d.proteina_g}, ${d.carbohidratos_g}, ${d.grasas_g})`).join(',\n')
  const sql = validas.length === 0 ? '' : `-- Productos de tiendas (D1, Ara) revisados contra la etiqueta.
-- Contiene datos de Open Food Facts, disponibles bajo la Open Database License (ODbL).
-- Requiere la migración 25. No borra ni modifica nada: si el nombre ya existe (sin importar
-- mayúsculas ni tildes), se salta.
with nuevos (nombre, categoria, calorias, proteina_g, carbohidratos_g, grasas_g) as (values
${valores}
)
insert into public.foods (nombre, categoria, estado, calorias, proteina_g, carbohidratos_g, grasas_g)
select n.nombre, n.categoria, 'n/a', n.calorias, n.proteina_g, n.carbohidratos_g, n.grasas_g
from nuevos n
where not exists (
  select 1 from public.foods f
  where f.nombre_busqueda = lower(translate(n.nombre, 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunAEIOUUN'))
)
on conflict do nothing;
`
  return { sql, total: validas.length, rechazadas }
}

async function descargar() {
  if (existsSync(CSV)) throw new Error(`${CSV} ya existe: muévelo o bórralo para no perder tu revisión.`)
  const filas = []
  for (const tienda of TIENDAS) {
    for (let pagina = 1; ; pagina++) {
      const url = `https://world.openfoodfacts.org/api/v2/search?countries_tags_en=colombia&stores_tags=${tienda}&page_size=100&page=${pagina}&fields=code,product_name,product_name_es,brands,categories_tags,nutriments`
      const res = await fetch(url, { headers: { 'User-Agent': 'MyProgress/1.0 (importador de alimentos)' } })
      if (!res.ok) throw new Error(`Open Food Facts respondió ${res.status}. Espera un minuto y vuelve a intentar.`)
      const { products = [] } = await res.json()
      filas.push(...products.map((p) => filaDeProducto(p, tienda)).filter(Boolean))
      console.log(`${tienda}: página ${pagina}, ${products.length} productos`)
      if (products.length < 100) break
      await new Promise((r) => setTimeout(r, 7000)) // la búsqueda permite pocas consultas por minuto
    }
  }
  const unicas = sinDuplicados(filas)
  writeFileSync(CSV, aCSV(unicas))
  console.log(`${unicas.length} productos en ${CSV}.`)
}

function generarSQL() {
  const archivos = readdirSync(CARPETA_SQL)
  const previo = archivos.find((n) => n.endsWith('_alimentos_tiendas.sql'))
  if (previo) throw new Error(`Ya existe ${previo}. Muévelo si quieres generar otro.`)
  const SQL = `${CARPETA_SQL}/migracion_${siguienteMigracion(archivos)}_alimentos_tiendas.sql`
  const { sql, total, rechazadas } = aSQL(deCSV(readFileSync(CSV, 'utf8')))
  rechazadas.forEach((r) => console.log(`Rechazado -> ${r}`))
  if (!total) return console.log('No hay filas con «si» válidas: no se creó el SQL.')
  writeFileSync(SQL, sql)
  console.log(`${total} alimentos en ${SQL}.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const accion = { descargar, sql: generarSQL }[process.argv[2]]
  if (!accion) console.log('Uso: node scripts/importar_alimentos.mjs descargar | sql')
  else Promise.resolve().then(accion).catch((e) => { console.error(e.message); process.exitCode = 1 })
}
