/** Textos comunes a la comparación de capturas y al avance de los grupos. */
export function textoCambio(antes: number, despues: number) {
  if (antes === 0 && despues > 0) return 'Deuda pendiente nueva'
  if (antes > 0 && despues === 0) return 'Sin deuda pendiente'
  if (despues < antes) return 'Saldo disminuyó'
  if (despues > antes) return 'Saldo aumentó'
  return 'Saldo sin cambios'
}

const ESTADOS: Record<string, string> = {
  PENDIENTE: 'Pendiente',
  CANCELADA: 'Cancelada',
  EN_CONVENIO: 'En convenio',
  FUERA_PERIODO: 'Fuera del período de gestión',
  SIN_DEUDA_PENDIENTE: 'Sin deuda pendiente',
}
export const textoEstado = (valor: string) => ESTADOS[valor] ?? valor
