<script setup lang="ts">
/**
 * Buscador de cuentas con selección múltiple (patrón combobox): sugiere mientras se escribe, se
 * maneja con flechas, Enter y Escape, y muestra las elegidas como etiquetas. También permite
 * agregar un CM exacto, que se valida en la base local.
 */
import { computed, nextTick, onScopeDispose, ref, useId, watch } from 'vue'
import { isAxiosError } from 'axios'
import { XMarkIcon } from '@heroicons/vue/20/solid'
import { mensajeDeError, useConsulta } from '@/shared/composables/useConsulta'
import { origen as nombreOrigen } from '@/shared/utils/formato'
import { claveCuenta, validarCuenta } from '@/modules/comparacion/services/capturaService'
import type { OrigenCaptura } from '@/modules/comparacion/services/capturaService'
import { buscarCuentas } from '../services/seguimientoService'
import type { CuentaEncontrada } from '../services/seguimientoService'
import { MAXIMO_CUENTAS } from '../utils/almacenBorradores'
import type { CuentaSeleccionada } from '../utils/almacenBorradores'

const MINIMO = 3
const DEMORA_MS = 300

const props = withDefaults(
  defineProps<{ origenInicial?: OrigenCaptura | ''; textoInicial?: string }>(),
  { origenInicial: '', textoInicial: '' },
)
const seleccion = defineModel<CuentaSeleccionada[]>({ required: true })
/** true mientras se valida un CM exacto: conviene no guardar hasta que termine. */
const validando = defineModel<boolean>('validando', { default: false })

const id = useId()
const texto = ref(props.textoInicial)
const origen = ref<OrigenCaptura | ''>(props.origenInicial)
const abierta = ref(false)
const activa = ref(-1)
const raiz = ref<HTMLElement | null>(null)
const campo = ref<HTMLInputElement | null>(null)

const { datos, cargando, error, ejecutar, detener } = useConsulta<CuentaEncontrada[]>()
const {
  cargando: validandoCm,
  error: errorCm,
  ejecutar: validar,
  detener: detenerValidacion,
} = useConsulta<true>()
watch(validandoCm, (v) => (validando.value = v), { flush: 'sync' })

const buscado = computed(() => texto.value.trim())
const completa = computed(() => seleccion.value.length >= MAXIMO_CUENTAS)
const elegidas = computed(() => new Set(seleccion.value.map(claveCuenta)))
const resultados = computed(() => datos.value ?? [])
const mostrarLista = computed(() => abierta.value && buscado.value.length >= MINIMO)

let timer: ReturnType<typeof setTimeout> | undefined
onScopeDispose(() => {
  clearTimeout(timer)
  validando.value = false
})

function buscar() {
  clearTimeout(timer)
  return ejecutar(
    (signal) => buscarCuentas(buscado.value, origen.value, signal),
    (e) => mensajeDeError(e, 'No se pudieron buscar las cuentas.'),
    { limpiar: true },
  )
}

watch([texto, origen], () => {
  // Lo anterior deja de importar: búsqueda pendiente, resultados y validación en curso
  clearTimeout(timer)
  detener()
  detenerValidacion()
  datos.value = undefined
  activa.value = -1
  if (buscado.value.length < MINIMO) return
  abierta.value = true
  cargando.value = true
  timer = setTimeout(buscar, DEMORA_MS)
})

function alternar(cuenta: CuentaEncontrada) {
  errorCm.value = ''
  const clave = claveCuenta(cuenta)
  if (elegidas.value.has(clave)) {
    seleccion.value = seleccion.value.filter((c) => claveCuenta(c) !== clave)
  } else if (!completa.value) {
    const { cm, origen: origenCuenta, nombre } = cuenta
    seleccion.value = [...seleccion.value, { cm, origen: origenCuenta, nombre }]
  }
}

async function agregarExacto() {
  if (validandoCm.value || !buscado.value || completa.value) return
  errorCm.value = ''
  const cm = buscado.value
  const exactas = resultados.value.filter((r) => r.cm === cm)
  if (!origen.value && exactas.length !== 1) {
    errorCm.value = 'Elegí el origen para agregar el CM exacto.'
    return
  }
  const cuenta: CuentaSeleccionada = { cm, origen: origen.value || exactas[0]!.origen }
  if (elegidas.value.has(claveCuenta(cuenta))) {
    errorCm.value = 'Ese CM ya está agregado para el origen seleccionado.'
    return
  }
  const valida = await validar(
    async (signal) => {
      await validarCuenta(cuenta, signal)
      return true as const
    },
    (e) =>
      isAxiosError(e) && e.response?.status === 404
        ? `No existe el CM ${cm} en ${nombreOrigen(cuenta.origen)}.`
        : mensajeDeError(e, 'No se pudo validar el CM. Intentá nuevamente.'),
  )
  if (!valida || completa.value || elegidas.value.has(claveCuenta(cuenta))) return
  seleccion.value = [...seleccion.value, cuenta]
  texto.value = ''
}

async function mover(paso: number) {
  abierta.value = true
  const total = resultados.value.length
  if (!total) return
  activa.value =
    activa.value < 0 ? (paso > 0 ? 0 : total - 1) : (activa.value + paso + total) % total
  await nextTick()
  document.getElementById(`${id}-opcion-${activa.value}`)?.scrollIntoView?.({ block: 'nearest' })
}

function alPresionar(evento: KeyboardEvent) {
  if (evento.isComposing) return
  if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
    evento.preventDefault()
    void mover(evento.key === 'ArrowDown' ? 1 : -1)
  } else if (evento.key === 'Escape' && mostrarLista.value) {
    evento.preventDefault()
    evento.stopPropagation()
    abierta.value = false
    activa.value = -1
  } else if (evento.key === 'Enter') {
    // Enter nunca envía el formulario desde el buscador
    evento.preventDefault()
    const opcion = mostrarLista.value ? resultados.value[activa.value] : undefined
    if (opcion) alternar(opcion)
    // Sin sugerencia marcada, solo se intenta si puede ser un CM (no un nombre)
    else if (/^\S*\d\S*$/.test(buscado.value)) void agregarExacto()
  }
}

function alSalir(evento: FocusEvent) {
  if (!raiz.value?.contains(evento.relatedTarget as Node | null)) abierta.value = false
}

async function quitar(cuenta: CuentaSeleccionada, indice: number) {
  const clave = claveCuenta(cuenta)
  seleccion.value = seleccion.value.filter((c) => claveCuenta(c) !== clave)
  await nextTick()
  // El foco pasa a la etiqueta siguiente, a la última o al buscador: nunca se pierde
  const botones = raiz.value?.querySelectorAll<HTMLButtonElement>('.quitar')
  const destino = botones?.[Math.min(indice, botones.length - 1)] ?? campo.value
  destino?.focus()
}

const estadoBusqueda = computed(() => {
  if (!mostrarLista.value || error.value) return ''
  if (cargando.value) return 'Buscando cuentas…'
  const total = resultados.value.length
  if (!total) return 'No encontramos cuentas con esos datos.'
  return total === 1 ? '1 cuenta encontrada.' : `${total} cuentas encontradas.`
})
</script>

<template>
  <div ref="raiz" class="selector">
    <div class="buscador" @focusout="alSalir">
      <div class="controles">
        <label class="campo-form"
          >Origen
          <select v-model="origen">
            <option value="">Todos</option>
            <option value="INTENDENCIA">Intendencia</option>
            <option value="SUCIVE">SUCIVE</option>
          </select>
        </label>
        <div class="campo-form">
          <label :for="`${id}-campo`">Buscar cuentas</label>
          <input
            :id="`${id}-campo`"
            ref="campo"
            v-model="texto"
            type="text"
            class="campo-cuenta"
            role="combobox"
            aria-autocomplete="list"
            autocomplete="off"
            spellcheck="false"
            maxlength="100"
            placeholder="CM, nombre, documento, matrícula o padrón"
            :aria-expanded="mostrarLista"
            :aria-controls="`${id}-lista`"
            :aria-activedescendant="
              mostrarLista && activa >= 0 ? `${id}-opcion-${activa}` : undefined
            "
            :aria-invalid="!!errorCm || undefined"
            :aria-describedby="errorCm ? `error-cuenta ${id}-ayuda` : `${id}-ayuda`"
            @focus="abierta = true"
            @click="abierta = true"
            @keydown="alPresionar"
          />
        </div>
        <button
          type="button"
          class="boton boton-control"
          :disabled="validandoCm || !buscado || completa"
          @click="agregarExacto"
        >
          {{ validandoCm ? 'Validando...' : 'Agregar CM' }}
        </button>
      </div>

      <div v-show="mostrarLista" class="desplegable">
        <div v-if="error" class="mensaje" role="alert">
          <p>{{ error }}</p>
          <button type="button" class="boton" @click="buscar">Reintentar</button>
        </div>
        <p v-else-if="cargando || !resultados.length" class="mensaje" aria-hidden="true">
          {{ estadoBusqueda }}
        </p>
        <ul
          v-show="!error && !cargando && resultados.length"
          :id="`${id}-lista`"
          role="listbox"
          aria-multiselectable="true"
          aria-label="Cuentas encontradas"
        >
          <!-- mousedown.prevent mantiene el foco en el campo para seguir eligiendo -->
          <li
            v-for="(r, i) in resultados"
            :id="`${id}-opcion-${i}`"
            :key="claveCuenta(r)"
            role="option"
            class="opcion"
            :class="{ activa: i === activa }"
            :aria-selected="elegidas.has(claveCuenta(r))"
            :aria-disabled="(completa && !elegidas.has(claveCuenta(r))) || undefined"
            @mousedown.prevent
            @click="alternar(r)"
          >
            <span class="datos">
              <strong>{{ r.nombre || 'Sin nombre informado' }}</strong>
              <span
                >CM {{ r.cm }} · {{ nombreOrigen(r.origen) }} · Padrón {{ r.numeroPadron || '—'
                }}<template v-if="r.matricula"> · {{ r.matricula }}</template></span
              >
              <span>{{ r.documento ? `Documento: ${r.documento}` : 'Sin documento' }}</span>
            </span>
            <span v-if="elegidas.has(claveCuenta(r))" class="agregada" aria-hidden="true"
              >✓ Agregada</span
            >
          </li>
        </ul>
      </div>
      <p class="sr-only" role="status">{{ estadoBusqueda }}</p>
    </div>

    <p v-if="errorCm" id="error-cuenta" role="alert" class="error error-campo">{{ errorCm }}</p>
    <p :id="`${id}-ayuda`" class="ayuda-texto">
      Escribí al menos {{ MINIMO }} caracteres y elegí una o varias. Si sabés el CM exacto, elegí el
      origen y tocá «Agregar CM».
    </p>

    <p class="cantidad" role="status">
      {{ seleccion.length }} de {{ MAXIMO_CUENTAS }} cuentas seleccionadas.<template
        v-if="completa"
      >
        Llegaste al máximo: quitá alguna para agregar otra.</template
      >
    </p>
    <ul v-if="seleccion.length" class="seleccion" aria-label="Cuentas seleccionadas">
      <li v-for="(c, i) in seleccion" :key="claveCuenta(c)">
        <span
          >{{ nombreOrigen(c.origen) }} · CM {{ c.cm
          }}<small v-if="c.nombre">{{ c.nombre }}</small></span
        >
        <button
          type="button"
          class="quitar"
          :aria-label="`Quitar CM ${c.cm} de ${nombreOrigen(c.origen)}`"
          @click="quitar(c, i)"
        >
          <XMarkIcon aria-hidden="true" />
        </button>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.selector {
  display: grid;
  gap: var(--spacing-sm);
  min-width: 0;
}
.buscador {
  position: relative;
}
.controles {
  display: grid;
  grid-template-columns: minmax(120px, 1fr) minmax(0, 3fr) auto;
  align-items: end;
  gap: var(--spacing-sm) var(--spacing-md);
}
.desplegable {
  position: absolute;
  z-index: 20;
  inset-inline: 0;
  top: calc(100% + 4px);
  overflow: hidden;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  box-shadow: var(--shadow-md);
}
.desplegable ul,
.seleccion {
  margin: 0;
  padding: 0;
  list-style: none;
}
.desplegable ul {
  max-height: min(360px, 50dvh);
  overflow-y: auto;
}
.mensaje {
  display: grid;
  justify-items: start;
  gap: var(--spacing-sm);
  padding: var(--spacing-md);
  color: var(--color-text-secondary);
  font-size: var(--texto-base);
}
.opcion {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-md);
  min-height: 44px;
  padding: 8px var(--spacing-md);
  cursor: pointer;
}
.opcion + .opcion {
  border-top: 1px solid var(--color-border);
}
.opcion:hover {
  background: var(--color-background);
}
.opcion.activa {
  background: var(--color-primary-light);
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
.opcion[aria-disabled='true'] {
  opacity: 0.6;
  cursor: not-allowed;
}
.datos {
  display: grid;
  min-width: 0;
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
  overflow-wrap: anywhere;
}
.activa .datos {
  color: var(--color-text-fuerte);
}
.datos strong {
  color: var(--color-text);
  font-size: var(--texto-base);
}
.agregada {
  flex-shrink: 0;
  color: var(--color-primary);
  font-size: var(--texto-sm);
  font-weight: 600;
}
.cantidad {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
.seleccion {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  max-height: 260px;
  overflow-y: auto;
}
.seleccion li {
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 4px 4px 4px 10px;
  border-radius: var(--radius-sm);
  background: var(--color-primary-light);
  font-size: var(--texto-sm);
  overflow-wrap: anywhere;
}
.seleccion small {
  display: block;
  color: var(--color-text-fuerte);
  font-size: var(--texto-xs);
}
.quitar {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-primary);
}
.quitar:hover {
  background: var(--color-surface);
}
.quitar:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
.quitar svg {
  width: 16px;
  height: 16px;
}
/* Con error el borde no cambia al enfocar: el contorno deja ver el foco */
.campo-cuenta:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 1px;
}
@media (pointer: coarse), (max-width: 599px) {
  .quitar {
    width: 44px;
    height: 44px;
  }
}
@media (max-width: 599px) {
  .controles {
    grid-template-columns: minmax(0, 1fr);
  }
  .controles .boton {
    min-height: 44px;
  }
  /* En celular la lista empuja el contenido: no queda tapada por el teclado ni por otros campos */
  .desplegable {
    position: static;
    margin-top: 4px;
  }
}
</style>
