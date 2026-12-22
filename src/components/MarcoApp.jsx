// =====================================================================
// MarcoApp — el MARCO de escritorio (solo presentación).
// En celular (< md) no dibuja nada extra: se ve igual que antes (la barra
// inferior del atleta sigue en PantallaAtleta). Desde md: barra lateral
// izquierda con logo, usuario/rol, navegación y "Cerrar sesión" al fondo;
// a la derecha, el contenido. La barra se puede PLEGAR (solo iconos) con el botón de arriba;
// la elección se recuerda en este dispositivo (localStorage, sin datos personales).
// `items`: [{ a: ruta, texto, icono, prefijos?: [rutas que también lo activan], fin? }]
// =====================================================================
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import Logo from './Logo'

// Iconos de línea simples (sin dependencias). Todos decorativos (aria-hidden).
const TRAZOS = {
  entrenar: 'M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10',
  nutricion: 'M12 4c-3 0-6 3-6 7s3 9 6 9 6-5 6-9-3-7-6-7zM12 4c0-1.5 1-2.5 2.5-2.5',
  datos: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  atletas: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 11a3 3 0 100-6M18 15c2 .5 3 2.2 3 5',
  usuarios: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 3.5-6 8-6s8 2 8 6',
  ejercicios: 'M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10',
  alimentos: 'M5 11h14a7 7 0 01-14 0zM8 7c0-2 2-2 2-4M13 7c0-2 2-2 2-4',
  salir: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
  plegar: 'M15 6l-6 6 6 6',
  desplegar: 'M9 6l6 6-6 6',
}

const CLAVE_BARRA = 'myprogress-barra-plegada'
const leerPlegada = () => { try { return localStorage.getItem(CLAVE_BARRA) === '1' } catch { return false } }
const guardarPlegada = (v) => { try { localStorage.setItem(CLAVE_BARRA, v ? '1' : '0') } catch { /* sin almacenamiento: solo dura esta sesión */ } }

function Icono({ nombre }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={TRAZOS[nombre]} />
    </svg>
  )
}

export default function MarcoApp({ items = [], children }) {
  const { perfil, cerrarSesion } = useAuth()
  const { pathname } = useLocation()
  const ruta = pathname.replace(/\/+$/, '') || '/'
  const etiquetaRol = perfil?.rol === 'admin' ? 'Entrenador' : 'Atleta'
  const [plegada, setPlegada] = useState(leerPlegada)
  const alternar = () => setPlegada((p) => { guardarPlegada(!p); return !p })

  function activo(i) {
    if (i.fin) return ruta === i.a
    return [i.a, ...(i.prefijos || [])].some((p) => ruta === p || ruta.startsWith(`${p}/`))
  }

  return (
    <div className="md:flex">
      <aside
        className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-borde bg-superficie transition-[width] duration-200 motion-reduce:transition-none md:flex ${
          plegada ? 'w-16 p-2' : 'w-60 p-4 lg:w-64'
        }`}
      >
        <div className={`flex items-center ${plegada ? 'justify-center' : 'justify-between gap-2 px-2 py-2'}`}>
          {!plegada && <Logo />}
          <button
            type="button"
            onClick={alternar}
            aria-expanded={!plegada}
            aria-label={plegada ? 'Desplegar barra lateral' : 'Plegar barra lateral'}
            title={plegada ? 'Desplegar barra lateral' : 'Plegar barra lateral'}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-suave transition-colors hover:bg-elevada hover:text-texto"
          >
            <Icono nombre={plegada ? 'desplegar' : 'plegar'} />
          </button>
        </div>

        {!plegada && (
          <div className="mt-6 rounded-xl border border-borde-suave bg-hundido p-3">
            <p className="truncate text-sm font-semibold">{perfil?.nombre_completo || perfil?.email}</p>
            <p className="text-xs text-suave">{etiquetaRol}</p>
          </div>
        )}

        <nav aria-label="Navegación principal" className="mt-6 flex flex-1 flex-col gap-1">
          {items.map((i) => {
            const on = activo(i)
            return (
              <Link
                key={i.a}
                to={i.a}
                aria-current={on ? 'page' : undefined}
                aria-label={plegada ? i.texto : undefined}
                title={plegada ? i.texto : undefined}
                className={`flex min-h-11 items-center gap-3 rounded-xl text-sm font-semibold transition-colors ${
                  plegada ? 'justify-center' : 'px-3'
                } ${on ? 'bg-elevada text-enlace' : 'text-suave hover:bg-elevada hover:text-texto'}`}
              >
                <Icono nombre={i.icono} />
                {!plegada && i.texto}
              </Link>
            )
          })}
        </nav>

        <button
          type="button"
          onClick={cerrarSesion}
          aria-label={plegada ? 'Cerrar sesión' : undefined}
          title={plegada ? 'Cerrar sesión' : undefined}
          className={`mt-4 flex min-h-11 items-center gap-3 rounded-xl border border-borde text-sm font-semibold text-suave transition-colors hover:bg-elevada hover:text-texto ${
            plegada ? 'justify-center' : 'px-3 text-left'
          }`}
        >
          <Icono nombre="salir" />
          {!plegada && 'Cerrar sesión'}
        </button>
      </aside>

      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

// Menú del entrenador (en celular se sigue entrando por los botones de la lista de atletas).
export const ITEMS_ADMIN = [
  { a: '/admin', texto: 'Atletas', icono: 'atletas', fin: true, prefijos: ['/admin/atletas', '/admin/rutinas'] },
  { a: '/admin/bases', texto: 'Rutinas base', icono: 'ejercicios' },
  { a: '/admin/dietas', texto: 'Dietas base', icono: 'alimentos' },
  { a: '/admin/notas', texto: 'Notas a atletas', icono: 'alimentos' },
  { a: '/admin/usuarios', texto: 'Usuarios', icono: 'usuarios' },
  { a: '/admin/ejercicios', texto: 'Ejercicios', icono: 'ejercicios' },
  { a: '/admin/alimentos', texto: 'Alimentos', icono: 'alimentos' },
]

// Envuelve una pantalla del entrenador con el marco.
export function MarcoAdmin({ children }) {
  return <MarcoApp items={ITEMS_ADMIN}>{children}</MarcoApp>
}
