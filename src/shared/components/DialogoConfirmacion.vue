<script setup lang="ts">
/**
 * Diálogo modal de confirmación (usa <dialog> nativo: foco atrapado, Escape y fondo).
 * Se abre y se cierra con la prop `abierto`; Escape y «Cancelar» emiten `cancelar`,
 * salvo mientras `procesando`, para no cortar una acción en curso.
 */
import { nextTick, onMounted, ref, useId, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    abierto: boolean
    titulo: string
    textoConfirmar: string
    textoProcesando?: string
    textoCancelar?: string
    procesando?: boolean
    error?: string
    /** Clase extra para el botón de confirmar (por ejemplo, para identificarlo en pruebas). */
    claseConfirmar?: string
    /** Elimina o descarta algo: el botón de confirmar va en rojo. */
    peligro?: boolean
  }>(),
  {
    textoProcesando: 'Procesando...',
    textoCancelar: 'Cancelar',
    procesando: false,
    error: '',
    claseConfirmar: '',
    peligro: false,
  },
)
const emit = defineEmits<{ confirmar: []; cancelar: [] }>()

const dialogo = ref<HTMLDialogElement | null>(null)
const id = useId()

async function sincronizar(abierto: boolean) {
  await nextTick()
  const el = dialogo.value
  if (!el) return
  if (abierto && !el.open) el.showModal()
  else if (!abierto && el.open) el.close()
}

watch(() => props.abierto, sincronizar)
onMounted(() => sincronizar(props.abierto))

function cancelar() {
  if (!props.procesando) emit('cancelar')
}

// Si el navegador cierra el diálogo por su cuenta, se avisa como una cancelación.
function alCerrar() {
  if (props.abierto) emit('cancelar')
}
</script>

<template>
  <dialog
    ref="dialogo"
    class="dialogo"
    :aria-labelledby="`${id}-titulo`"
    :aria-describedby="`${id}-cuerpo`"
    @cancel.prevent="cancelar"
    @close="alCerrar"
  >
    <template v-if="abierto">
      <h2 :id="`${id}-titulo`">{{ titulo }}</h2>
      <div :id="`${id}-cuerpo`" class="cuerpo"><slot /></div>
      <p v-if="error" role="alert" class="error">{{ error }}</p>
      <div class="botones">
        <button class="boton" type="button" autofocus :disabled="procesando" @click="cancelar">
          {{ textoCancelar }}
        </button>
        <button
          class="boton boton-primario"
          :class="[claseConfirmar, { 'boton-peligro': peligro }]"
          type="button"
          :disabled="procesando"
          @click="emit('confirmar')"
        >
          {{ procesando ? textoProcesando : textoConfirmar }}
        </button>
      </div>
    </template>
  </dialog>
</template>

<style scoped>
.cuerpo {
  display: grid;
  gap: var(--espacio-8);
  margin-block: var(--espacio-12) var(--espacio-24);
  overflow-wrap: anywhere;
}
.error {
  margin-bottom: var(--espacio-16);
}
</style>
