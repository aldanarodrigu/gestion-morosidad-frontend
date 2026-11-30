/**
 * Borradores de seguimiento en sessionStorage: duran lo que la pestaña y se separan por usuario.
 * Solo guardan el nombre escrito y los pares origen–CM, nunca datos de los contribuyentes.
 */
import type { CuentaCaptura } from '@/modules/comparacion/services/capturaService'

/** `nombre` de la persona: solo para mostrar mientras la aplicación sigue abierta. */
export interface CuentaSeleccionada extends CuentaCaptura {
  nombre?: string | null
}
export interface BorradorGrupo {
  /** null: grupo nuevo */
  grupoId: number | null
  version: number
  capturaBaseId: number | null
  nombre: string
  cuentas: CuentaSeleccionada[]
  /** Contenido al abrir el formulario, para saber si hay cambios sin guardar. */
  original: string
}
export interface BorradorCaptura {
  nombre: string
  cuentas: CuentaSeleccionada[]
}
export interface Borradores {
  grupo: BorradorGrupo | null
  captura: BorradorCaptura | null
}

export const MAXIMO_CUENTAS = 100
const PREFIJO = 'seguimiento:borradores:'

function esBorrador(valor: unknown): valor is BorradorCaptura {
  const b = valor as BorradorCaptura | null
  return (
    !!b &&
    typeof b.nombre === 'string' &&
    Array.isArray(b.cuentas) &&
    b.cuentas.length <= MAXIMO_CUENTAS &&
    b.cuentas.every(
      (c) => typeof c?.cm === 'string' && (c.origen === 'INTENDENCIA' || c.origen === 'SUCIVE'),
    )
  )
}
function esBorradorGrupo(valor: unknown): valor is BorradorGrupo {
  if (!esBorrador(valor)) return false
  const b = valor as BorradorGrupo
  return (
    (b.grupoId === null || Number.isSafeInteger(b.grupoId)) &&
    (b.capturaBaseId === null || Number.isSafeInteger(b.capturaBaseId)) &&
    Number.isSafeInteger(b.version) &&
    typeof b.original === 'string'
  )
}

export function leerBorradores(usuarioId: number): Borradores {
  try {
    const datos = JSON.parse(sessionStorage.getItem(PREFIJO + usuarioId) ?? '{}')
    return {
      grupo: esBorradorGrupo(datos?.grupo) ? datos.grupo : null,
      captura: esBorrador(datos?.captura) ? datos.captura : null,
    }
  } catch {
    // Dato dañado o almacenamiento bloqueado: se empieza sin borradores
    return { grupo: null, captura: null }
  }
}

export function guardarBorradores(usuarioId: number, { grupo, captura }: Borradores) {
  const soloCodigos = (cuentas: CuentaSeleccionada[]) =>
    cuentas.map(({ cm, origen }) => ({ cm, origen }))
  try {
    if (!grupo && !captura) return sessionStorage.removeItem(PREFIJO + usuarioId)
    sessionStorage.setItem(
      PREFIJO + usuarioId,
      JSON.stringify({
        grupo: grupo && { ...grupo, cuentas: soloCodigos(grupo.cuentas) },
        captura: captura && { ...captura, cuentas: soloCodigos(captura.cuentas) },
      }),
    )
  } catch {
    // Sin almacenamiento, el borrador sigue en memoria mientras la aplicación esté abierta
  }
}

/** Borra los borradores de la pestaña; `excepto` conserva los de quien vuelve a ingresar. */
export function borrarBorradores(excepto?: number) {
  try {
    for (const clave of Object.keys(sessionStorage)) {
      if (clave.startsWith(PREFIJO) && clave !== PREFIJO + excepto) sessionStorage.removeItem(clave)
    }
  } catch {
    // Almacenamiento bloqueado: no hay nada guardado
  }
}
