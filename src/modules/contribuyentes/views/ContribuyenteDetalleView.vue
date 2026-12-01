<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  obtenerDeudasPorContribuyenteId,
  obtenerResumenDesdeDeudas,
} from '../services/contribuyenteService'
import type { DeudaApi } from '@/modules/cartera/types/cartera'
import type { ContribuyenteResumenResponse } from '../services/contribuyenteService'

import { obtenerContactos } from '../services/contactoService'
import type { Contacto } from '../services/contactoService'
import { rutaCarteraGuardada } from '@/modules/cartera/rutaCartera'
import ContribuyenteResumen from '../components/ContribuyenteResumen.vue'
import DeudasTab from '../components/DeudasTab.vue'
import GestionesTab from '../components/GestionesTab.vue'
import DatosContactoTab from '../components/DatosContactoTab.vue'
import EnlaceVolver from '@/shared/components/EnlaceVolver.vue'
import PaginaLayout from '@/shared/layouts/PaginaLayout.vue'
import PestanasPagina from '@/shared/components/PestanasPagina.vue'
import AvisoCarga from '@/shared/components/esqueleto/AvisoCarga.vue'
import SkeletonBloque from '@/shared/components/esqueleto/SkeletonBloque.vue'
import { mensajeDeError, useConsulta } from '@/shared/composables/useConsulta'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'

const route = useRoute()
const router = useRouter()

// «← Cartera» lleva a la Cartera tal como se dejó: búsqueda, filtros, tamaño y página.
const rutaVolver = rutaCarteraGuardada()

const deudaSolicitadaId = computed(() => {
  const valor = route.query.deuda ?? route.query.deudaId
  const id = Number(Array.isArray(valor) ? valor[0] : valor)
  return Number.isSafeInteger(id) && id > 0 ? id : undefined
})

const deudas = ref<DeudaApi[]>([])
const padronContacto = computed(
  () => (deudas.value.find((d) => d.id === deudaSeleccionadaId.value) ?? deudas.value[0])?.padron,
)
const { cargando, error, ejecutar, detener } = useConsulta<DeudaApi[]>()
/** La última consulta terminó bien: recién ahí se puede afirmar que no hay deudas. */
const consultada = ref(false)
const {
  datos: contactos,
  error: errorContactos,
  ejecutar: consultarContactos,
  detener: detenerContactos,
} = useConsulta<Contacto[]>()
const pestanaActiva = ref('gestiones')
const esqueleto = useEsqueleto(() => cargando.value)

const pestanas = computed(() => [
  {
    id: 'gestiones',
    etiqueta:
      cantidadGestiones.value !== null ? `Gestiones (${cantidadGestiones.value})` : 'Gestiones',
  },
  { id: 'deudas', etiqueta: `Padrones (${deudas.value.length})` },
  { id: 'contacto', etiqueta: 'Contacto' },
])

// Cabecera e historial comparten la misma deuda, independientemente del orden recibido.
const deudaSeleccionadaId = computed(() => {
  const seleccionada = deudas.value.find((deuda) => deuda.id === deudaSolicitadaId.value)
  return seleccionada?.id ?? (deudas.value.length === 1 ? deudas.value[0]!.id : undefined)
})

const contribuyenteId = computed(() => Number(route.params.contribuyenteId))

const contribuyente = computed<ContribuyenteResumenResponse | null>(() =>
  obtenerResumenDesdeDeudas(deudas.value, deudaSeleccionadaId.value),
)

async function abrirPadron(deudaId: number) {
  if (!deudas.value.some((d) => d.id === deudaId)) return
  const { deudaId: _anterior, ...query } = route.query
  await router.push({ query: { ...query, deuda: String(deudaId) } })
  cantidadGestiones.value = null
  pestanaActiva.value = 'gestiones'
}

function gestionRegistrada(deudaId: number) {
  const deuda = deudas.value.find((d) => d.id === deudaId)
  if (deuda) deuda.cantidadGestiones = (deuda.cantidadGestiones ?? 0) + 1
}
const cantidadGestiones = ref<number | null>(null)

// Los contactos se comparten entre las cuentas: alcanza con pedirlos una vez por persona.
// Si fallan, el resto de la ficha se muestra igual.
function cargarContactos() {
  const padron = padronContacto.value
  if (!padron?.cm) return
  return consultarContactos(
    (signal) =>
      padron.origen === 'SUCIVE'
        ? obtenerContactos(padron.cm, signal, padron.origen)
        : obtenerContactos(padron.cm, signal),
    (e) => mensajeDeError(e, 'No se pudieron cargar los contactos.'),
    { limpiar: true },
  )
}
function actualizarContactos(lista: Contacto[]) {
  detenerContactos()
  contactos.value = lista
}
async function verContactos() {
  pestanaActiva.value = 'contacto'
  await nextTick()
  document.getElementById('contribuyente-tab-contacto')?.focus()
}

async function cargarDatos() {
  deudas.value = []
  consultada.value = false
  detenerContactos()
  contactos.value = undefined
  cantidadGestiones.value = null
  const id = contribuyenteId.value
  if (!Number.isSafeInteger(id) || id <= 0) {
    detener()
    error.value = 'No se especificó un ID válido del contribuyente.'
    return
  }

  const respuesta = await ejecutar(
    (signal) => obtenerDeudasPorContribuyenteId(id, signal),
    'No se pudieron cargar los datos. Intentá nuevamente.',
  )
  if (!respuesta) return
  deudas.value = respuesta
  consultada.value = true
  void cargarContactos()
}

watch(contribuyenteId, cargarDatos, { immediate: true })
</script>

<template>
  <PaginaLayout a-ras class="ficha">
    <template #volver><EnlaceVolver :a="rutaVolver">Cartera</EnlaceVolver></template>
    <template #barra>
      <h1 v-if="esqueleto || !contribuyente" class="sr-only">Ficha del contribuyente</h1>
      <template v-if="esqueleto">
        <ContribuyenteResumen :contribuyente="null" />
        <div class="pestanas-esqueleto" aria-hidden="true">
          <span class="activa">Gestiones</span><span>Padrones</span><span>Contacto</span>
        </div>
      </template>
      <template v-else-if="contribuyente">
        <ContribuyenteResumen
          :contribuyente="contribuyente"
          :contactos="contactos"
          :error-contactos="errorContactos"
          @ver-contactos="verContactos"
          @reintentar-contactos="cargarContactos"
        />
        <PestanasPagina
          v-model="pestanaActiva"
          :pestanas="pestanas"
          id-base="contribuyente"
          etiqueta="Información del contribuyente"
        />
      </template>
    </template>

    <AvisoCarga :activo="cargando" texto="Cargando datos del contribuyente" />

    <div v-if="esqueleto" class="contenido-pestana esqueleto-pestana" aria-hidden="true">
      <SkeletonBloque ancho="22em" />
      <SkeletonBloque forma="rect" alto="44px" />
      <SkeletonBloque forma="rect" alto="44px" />
    </div>

    <div v-else-if="error && !cargando" class="mensaje-pagina error" role="alert">
      <p>{{ error }}</p>
      <button type="button" class="boton" @click="cargarDatos">Reintentar</button>
    </div>

    <div
      v-else-if="contribuyente"
      :id="`contribuyente-panel-${pestanaActiva}`"
      class="contenido-pestana"
      role="tabpanel"
      :aria-labelledby="`contribuyente-tab-${pestanaActiva}`"
    >
      <GestionesTab
        v-if="pestanaActiva === 'gestiones'"
        :deudas="deudas"
        :deuda-inicial-id="deudaSeleccionadaId"
        @registrada="gestionRegistrada"
        @seleccionar="abrirPadron"
        @cantidad="cantidadGestiones = $event"
      />

      <DeudasTab
        v-else-if="pestanaActiva === 'deudas'"
        :deudas="deudas"
        :deuda-seleccionada-id="deudaSeleccionadaId"
        @seleccionar="abrirPadron"
      />

      <DatosContactoTab
        v-else
        :cm="padronContacto?.cm ?? ''"
        :origen="padronContacto?.origen"
        @actualizados="actualizarContactos"
      />
    </div>

    <p v-else-if="consultada" class="mensaje-pagina">
      No encontramos deudas vigentes para este contribuyente.
    </p>
  </PaginaLayout>
</template>

<style scoped>
.ficha :deep(.pagina-barra) {
  gap: var(--espacio-8);
  padding-top: var(--espacio-8);
}
.contenido-pestana {
  min-width: 0;
  padding: var(--espacio-16) var(--pagina-margen) var(--espacio-32);
}
/* Pestañas de muestra mientras carga (no interactivas) */
.pestanas-esqueleto {
  display: flex;
  gap: var(--espacio-32);
  margin-bottom: calc(-1 * var(--espacio-16));
  padding-block: var(--espacio-12);
  color: var(--color-text-secondary);
  font-weight: 500;
}
.pestanas-esqueleto .activa {
  color: var(--color-primary);
  font-weight: 600;
}
.esqueleto-pestana {
  display: grid;
  gap: var(--espacio-12);
}
</style>
