import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'
import { claveCuenta } from '@/modules/comparacion/services/capturaService'
import { guardarBorradores, leerBorradores } from '../utils/almacenBorradores'
import type { BorradorCaptura, BorradorGrupo, CuentaSeleccionada } from '../utils/almacenBorradores'
import type { Grupo } from '../services/seguimientoService'

const huella = (b: Pick<BorradorGrupo, 'nombre' | 'cuentas'>) =>
  JSON.stringify([b.nombre.trim(), b.cuentas.map(claveCuenta).sort()])

/** Lo que se está armando y todavía no se guardó: sobrevive a cambiar de pantalla y a recargar. */
export const useBorradoresStore = defineStore('borradores-seguimiento', () => {
  const auth = useAuthStore()
  const grupo = ref<BorradorGrupo | null>(null)
  const captura = ref<BorradorCaptura | null>(null)

  // Al cambiar de usuario se cargan sus borradores; nunca se mezclan con los de otro
  let usuarioCargado: number | undefined
  watch(
    () => auth.user?.id,
    (id) => {
      usuarioCargado = undefined
      const guardados = id === undefined ? { grupo: null, captura: null } : leerBorradores(id)
      grupo.value = guardados.grupo
      captura.value = guardados.captura
      usuarioCargado = id
    },
    { immediate: true, flush: 'sync' },
  )
  watch(
    [grupo, captura],
    () => {
      if (usuarioCargado !== undefined)
        guardarBorradores(usuarioCargado, { grupo: grupo.value, captura: captura.value })
    },
    { deep: true, flush: 'sync' },
  )

  const grupoModificado = computed(
    () => !!grupo.value && huella(grupo.value) !== grupo.value.original,
  )

  function nuevoGrupo() {
    const vacio = { nombre: '', cuentas: [] }
    grupo.value = {
      ...vacio,
      grupoId: null,
      version: 0,
      capturaBaseId: null,
      original: huella(vacio),
    }
  }
  function editarGrupo({ id, nombre, version }: Grupo, cuentas: CuentaSeleccionada[]) {
    const actual = { nombre, cuentas: [...cuentas] }
    grupo.value = {
      ...actual,
      grupoId: id,
      version,
      capturaBaseId: null,
      original: huella(actual),
    }
  }

  return { grupo, captura, grupoModificado, nuevoGrupo, editarGrupo }
})
