import { http } from '@/shared/api/http'
export interface FiltrosReporte {
  origen: '' | 'INTENDENCIA' | 'SUCIVE'
  tipoPadron: string
  segmento: number | ''
}
export interface EvolucionMensualCartera {
  mes: string
  origen: 'INTENDENCIA' | 'SUCIVE'
  enCurso: boolean
  corte: string | null
  anioMinimo: number | null
  saldoPendiente: number | null
  cantidadPagos: number
  importePagos: number | null
}

export interface ReporteCartera {
  generado: string
  evolucionMensual: EvolucionMensualCartera[]
  totales: { importe: number; contribuyentes: number; padrones: number; deudas: number }
  porSegmento: {
    id: number | null
    nombre: string | null
    orden: number | null
    cantidad: number
    importe: number
  }[]
  porTipo: { tipo: string | null; cantidad: number; importe: number }[]
  resumen: {
    origen: string
    tipo: string | null
    personas: number
    cantidad: number
    importe: number
  }[]
}
export interface SegmentoReporte {
  id: number
  nombre: string
  orden: number
}
const parametros = (f: FiltrosReporte) => ({
  origen: f.origen || undefined,
  tipoPadron: f.tipoPadron || undefined,
  segmento: f.segmento === '' ? undefined : f.segmento,
})
export async function obtenerReporte(filtros: FiltrosReporte, signal?: AbortSignal) {
  return (
    await http.get<ReporteCartera>('/reportes/cartera', { params: parametros(filtros), signal })
  ).data
}
export async function obtenerCatalogosReporte(signal?: AbortSignal) {
  const [tipos, segmentos] = await Promise.all([
    http.get<string[]>('/deudas/tipos-padron', { signal }),
    http.get<SegmentoReporte[]>('/segmentos-mora', { signal }),
  ])
  return { tipos: tipos.data, segmentos: segmentos.data }
}
export async function exportarReporte(filtros: FiltrosReporte, signal?: AbortSignal) {
  return (
    await http.get<Blob>('/reportes/cartera/exportar', {
      params: parametros(filtros),
      responseType: 'blob',
      signal,
    })
  ).data
}

export interface FiltrosReporteGestiones {
  origen: FiltrosReporte['origen']
  desde: string
  hasta: string
}

export interface ConteoGestion {
  accionId: number
  accionNombre: string
  respuesta: string
  cantidad: number
}

export async function obtenerReporteGestiones(
  filtros: FiltrosReporteGestiones,
  signal?: AbortSignal,
) {
  const { origen, desde, hasta } = filtros
  return (
    await http.get<ConteoGestion[]>('/reportes/gestiones', {
      params: { origen: origen || undefined, desde: desde || undefined, hasta: hasta || undefined },
      signal,
    })
  ).data
}
