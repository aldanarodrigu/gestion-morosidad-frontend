import { http } from '@/shared/api/http'
import type {
  CuentaCaptura,
  EstadoCuenta,
  OrigenCaptura,
} from '@/modules/comparacion/services/capturaService'

export interface CuentaEncontrada extends CuentaCaptura {
  numeroPadron: string | null
  tipoPadron: string | null
  matricula: string | null
  nombre: string | null
  documento: string | null
}
export interface Grupo {
  id: number
  nombre: string
  ultimoUso: string
  version: number
  cantidadCuentas: number
}
/** Solo las cuentas COMPARABLE entran en los totales. */
export type Situacion = 'COMPARABLE' | 'FUERA_PERIODO' | 'NO_DISPONIBLE' | 'SIN_INICIO'
export interface CuentaAvance extends CuentaCaptura {
  situacion: Situacion
  desde: string | null
  inicial: EstadoCuenta | null
  actual: EstadoCuenta | null
}
export interface Avance {
  grupo: Grupo
  cuentas: CuentaAvance[]
}
export interface CapturaGuardada {
  id: number
  nombre: string
  fecha: string
  cantidadCuentas: number
  omitidas: number
}

const RUTA = '/grupos-seguimiento'

export async function buscarCuentas(
  buscar: string,
  origen: OrigenCaptura | '',
  signal?: AbortSignal,
) {
  return (
    await http.get<CuentaEncontrada[]>('/cuentas', {
      params: { buscar, origen: origen || undefined },
      signal,
    })
  ).data
}
export async function listarGrupos(signal?: AbortSignal) {
  return (await http.get<Grupo[]>(RUTA, { signal })).data
}
export async function crearGrupo(
  nombre: string,
  cuentas: CuentaCaptura[],
  capturaBaseId: number | null,
) {
  return (await http.post<Grupo>(RUTA, { nombre, cuentas, capturaBaseId })).data
}
export async function actualizarGrupo(
  id: number,
  nombre: string,
  cuentas: CuentaCaptura[],
  version: number,
) {
  return (await http.put<Grupo>(`${RUTA}/${id}`, { nombre, cuentas, version })).data
}
export async function eliminarGrupo(id: number) {
  await http.delete(`${RUTA}/${id}`)
}
export async function obtenerAvance(id: number, signal?: AbortSignal) {
  return (await http.get<Avance>(`${RUTA}/${id}/avance`, { signal })).data
}
export async function registrarUso(id: number) {
  await http.put(`${RUTA}/${id}/ultimo-uso`)
}
export async function guardarCapturaGrupo(id: number) {
  return (await http.post<CapturaGuardada>(`${RUTA}/${id}/capturas`)).data
}
