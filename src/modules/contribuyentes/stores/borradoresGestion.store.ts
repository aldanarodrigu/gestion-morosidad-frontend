import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'
import type { GestionResponse } from '../services/gestionService'
import type { ResultadoGestion } from '../utils/gestion'

export interface BorradorGestion {
  accionId: number | null
  resultado: ResultadoGestion | ''
  observacion: string
  error: string
  /** Va en el borrador para no poder enviarlo de nuevo al volver mientras se guarda. */
  guardando: boolean
}

export const tieneContenido = (b: BorradorGestion) =>
  b.accionId !== null || b.resultado !== '' || b.observacion.trim() !== ''

function avisarAntesDeSalir(evento: BeforeUnloadEvent) {
  evento.preventDefault()
  evento.returnValue = ''
}

/**
 * Gestiones sin guardar, una por deuda. Solo en memoria, porque las observaciones pueden tener
 * datos personales: se pierden al recargar (el navegador avisa antes) y al cerrar sesión.
 */
export const useBorradoresGestionStore = defineStore('borradores-gestion', () => {
  const auth = useAuthStore()
  const borradores = ref<Record<number, BorradorGestion>>({})
  /** Guardadas cuya confirmación todavía no se mostró (por ejemplo, si se cambió de pestaña). */
  const registradas = ref<Record<number, GestionResponse>>({})

  watch(
    () => auth.user?.id,
    () => {
      borradores.value = {}
      registradas.value = {}
    },
    { flush: 'sync' },
  )

  const hayPendientes = computed(() => Object.values(borradores.value).some(tieneContenido))
  watch(
    hayPendientes,
    (hay) => {
      if (hay) window.addEventListener('beforeunload', avisarAntesDeSalir)
      else window.removeEventListener('beforeunload', avisarAntesDeSalir)
    },
    { flush: 'sync' },
  )

  function abrir(deudaId: number) {
    borradores.value[deudaId] ??= {
      accionId: null,
      resultado: '',
      observacion: '',
      error: '',
      guardando: false,
    }
  }
  function descartar(deudaId: number) {
    delete borradores.value[deudaId]
  }
  function descartarSiEstaVacio(deudaId: number | null | undefined) {
    const borrador = deudaId ? borradores.value[deudaId] : undefined
    if (deudaId && borrador && !tieneContenido(borrador)) descartar(deudaId)
  }
  /** Si el borrador ya no es el mismo (cambió el usuario), no se muestra nada del anterior. */
  function confirmar(deudaId: number, borrador: BorradorGestion, creada: GestionResponse) {
    if (borradores.value[deudaId] !== borrador) return
    descartar(deudaId)
    registradas.value[deudaId] = creada
  }
  function tomarRegistrada(deudaId: number) {
    const creada = registradas.value[deudaId]
    delete registradas.value[deudaId]
    return creada
  }

  return {
    borradores,
    registradas,
    abrir,
    descartar,
    descartarSiEstaVacio,
    confirmar,
    tomarRegistrada,
  }
})
