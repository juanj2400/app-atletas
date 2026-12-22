// =====================================================================
// DietaBase — crear o editar una DIETA BASE desde el Dashboard (`/admin/dietas/nueva` y `/admin/dietas/:id`).
// Reutiliza el editor de comidas (PlanComidas en modo base): sin atleta, con un objetivo de REFERENCIA (proteína,
// carbohidratos y grasas) con el que se calculan los gramos. Al asignarla, cada atleta la recibe como borrador y los
// gramos se recalculan con SU Plan nutricional. Se guarda en `meal_templates` (migración 75).
// =====================================================================
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import Encabezado from '../components/Encabezado'
import { MarcoAdmin } from '../components/MarcoApp'
import { CAMPO, CONTENIDO_ADMIN, TARJETA } from '../lib/estilos'
import { aNumero } from '../lib/numeros'
import PlanComidas from './PlanComidas'

const leer = (t) => { const n = aNumero(t); return n === null || Number.isNaN(n) || n < 0 ? null : n }

export default function DietaBase() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [base, setBase] = useState(null)
  const [cargando, setCargando] = useState(Boolean(id))
  const [error, setError] = useState('')
  const [f, setF] = useState({ nombre: '', proteina: '150', carbohidratos: '250', grasas: '60' })

  useEffect(() => {
    if (!id) return
    let cancelado = false
    supabase.from('meal_templates').select('id, nombre, comidas, referencia').eq('id', id).maybeSingle().then(({ data, error: e }) => {
      if (cancelado) return
      if (e || !data) setError('No se encontró la dieta base.')
      else {
        setBase(data)
        setF({ nombre: data.nombre, proteina: String(data.referencia.proteina_g).replace('.', ','), carbohidratos: String(data.referencia.carbohidratos_g).replace('.', ','), grasas: String(data.referencia.grasas_g).replace('.', ',') })
      }
      setCargando(false)
    })
    return () => { cancelado = true }
  }, [id])

  const p = leer(f.proteina), c = leer(f.carbohidratos), g = leer(f.grasas)
  const referenciaValida = p !== null && c !== null && g !== null && p + c + g > 0 && p <= 1000 && c <= 2000 && g <= 1000
  const planReferencia = useMemo(() => (referenciaValida
    ? { calorias_objetivo: Math.round(p * 4 + c * 4 + g * 9), proteina_g: p, carbohidratos_g: c, grasas_g: g } : null), [referenciaValida, p, c, g])
  const poner = (campo, valor) => setF((x) => ({ ...x, [campo]: valor }))

  async function guardarBase(borrador) {
    const nombre = f.nombre.trim()
    if (nombre.length < 2) return { error: 'Ponle un nombre de al menos 2 letras.' }
    if (!planReferencia) return { error: 'Revisa el objetivo de referencia (números de 0 en adelante).' }
    const campos = { nombre, comidas: borrador, referencia: { proteina_g: p, carbohidratos_g: c, grasas_g: g }, updated_at: new Date().toISOString() }
    const r = id
      ? await supabase.from('meal_templates').update(campos).eq('id', id).select('id')
      : await supabase.from('meal_templates').insert(campos).select('id')
    if (r.error || !r.data?.length) return { error: r.error?.code === '23505' ? 'Ya tienes una dieta base con ese nombre.' : 'No se pudo guardar la dieta base. ¿Aplicaste la migración 75?' }
    if (!id) navigate(`/admin/dietas/${r.data[0].id}`, { replace: true })
    return {}
  }

  return (
    <MarcoAdmin>
      <Encabezado titulo={id ? 'Dieta base' : 'Nueva dieta base'} volverA="/admin/dietas" textoVolver="Dietas base" />
      <main className={`${CONTENIDO_ADMIN} flex flex-col gap-4`}>
        {cargando && <p role="status" className="text-suave">Cargando...</p>}
        {error && <p role="alert" className="text-alerta">{error}</p>}
        {!cargando && !error && (
          <>
            <section className={`${TARJETA} flex flex-col gap-3`}>
              <div>
                <label htmlFor="db-nombre" className="text-sm text-suave">Nombre de la dieta base</label>
                <input id="db-nombre" value={f.nombre} maxLength={80} onChange={(e) => poner('nombre', e.target.value)} placeholder="Ej: Déficit 3 comidas" className={CAMPO} />
              </div>
              <p className="text-sm text-suave">Objetivo de referencia del día (con él se calculan los gramos). Al asignarla, cada atleta usa su propio Plan nutricional.</p>
              <div className="grid grid-cols-3 gap-2">
                {[['proteina', 'Proteína (g)'], ['carbohidratos', 'Carbohidratos (g)'], ['grasas', 'Grasas (g)']].map(([k, et]) => (
                  <div key={k}>
                    <label htmlFor={`db-${k}`} className="text-xs text-suave">{et}</label>
                    <input id={`db-${k}`} inputMode="decimal" value={f[k]} onChange={(e) => poner(k, e.target.value)} className={CAMPO} />
                  </div>
                ))}
              </div>
              <p role="status" className="text-sm">{planReferencia ? `Referencia: ${planReferencia.calorias_objetivo} kcal al día` : <span className="text-alerta">Escribe los tres números para poder armar la dieta.</span>}</p>
            </section>
            {planReferencia && <PlanComidas key={id ?? 'nueva'} modoBase base={base} planReferencia={planReferencia} onGuardarBase={guardarBase} />}
          </>
        )}
      </main>
    </MarcoAdmin>
  )
}
