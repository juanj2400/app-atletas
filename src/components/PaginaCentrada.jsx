// Marco de las pantallas SIN sesión (login, recuperar, restablecer, avisos).
// Celular: marca arriba y barras de progreso tenues al fondo. Computador (lg): bloque amarillo a la izquierda.
import Logo, { Marca } from './Logo'

const ALTURAS = ['h-1/4', 'h-2/5', 'h-1/3', 'h-1/2', 'h-2/3', 'h-4/5', 'h-full']

function Barras({ className, color }) {
  return (
    <div aria-hidden="true" className={`flex items-end gap-2.5 ${className}`}>
      {ALTURAS.map((alto) => <div key={alto} className={`flex-1 rounded-t-lg ${alto} ${color}`} />)}
    </div>
  )
}

export default function PaginaCentrada({ children, separacion = 'gap-6' }) {
  return (
    <main className="flex min-h-dvh">
      <div className="hidden w-1/2 flex-col gap-5 bg-primario p-14 text-sobre-primario lg:flex">
        <Marca tamano={64} invertida />
        <p className="text-6xl font-bold leading-none">Cada serie cuenta.</p>
        <p className="text-xl">Ve tu plan y registra tu entrenamiento.</p>
        <Barras className="mt-auto h-60" color="bg-sobre-primario" />
      </div>
      <div className="relative flex flex-1 items-center justify-center overflow-hidden p-6 pb-28 lg:pb-6">
        <Barras className="pointer-events-none absolute inset-x-6 bottom-0 h-24 opacity-15 lg:hidden" color="bg-primario" />
        <div className={`relative flex w-full max-w-sm flex-col ${separacion}`}>
          <div className="flex justify-center"><Logo grande /></div>
          {children}
        </div>
      </div>
    </main>
  )
}
