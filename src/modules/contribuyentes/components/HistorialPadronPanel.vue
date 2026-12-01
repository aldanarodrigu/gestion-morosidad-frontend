<script setup lang="ts">
import { origen as nombreOrigen } from '@/shared/utils/formato'
import { computed, ref, watch } from 'vue'
import { mensajeDeError, useConsulta } from '@/shared/composables/useConsulta'
import {
  obtenerHistorial,
  type HistorialPadron,
  type RelacionPadron,
} from '../services/historialService'
import EstadoConsulta from '@/shared/components/EstadoConsulta.vue'
import SkeletonBloque from '@/shared/components/esqueleto/SkeletonBloque.vue'
import SkeletonFilas from '@/shared/components/esqueleto/SkeletonFilas.vue'
const props = defineProps<{ deudaId: number; cm: string; origen?: string }>()
const filas = ref<RelacionPadron[]>([])
const { cargando, error, ejecutar } = useConsulta<HistorialPadron>()
async function cargar() {
  filas.value = []
  const resultado = await ejecutar(
    (signal) => obtenerHistorial(props.deudaId, signal),
    (e) => mensajeDeError(e, 'No se pudo consultar el historial. Intentá nuevamente.'),
  )
  if (resultado) filas.value = resultado.data
}
watch(() => props.deudaId, cargar, { immediate: true })
const grupos = computed(() =>
  [
    {
      nombre: 'Relaciones actuales',
      filas: filas.value.filter((f) => f.SITUACION_REGISTRO === 'ACTIVO'),
    },
    {
      nombre: 'Relaciones históricas',
      filas: filas.value.filter((f) => f.SITUACION_REGISTRO === 'NO ACTIVO - SOLO HISTORICO'),
    },
    {
      nombre: 'Situación sin clasificar',
      filas: filas.value.filter(
        (f) => !['ACTIVO', 'NO ACTIVO - SOLO HISTORICO'].includes(f.SITUACION_REGISTRO || ''),
      ),
    },
  ].filter((g) => g.filas.length),
)
</script>
<template>
  <section class="historial-panel" aria-live="polite" :aria-busy="cargando">
    <header>
      <h3>Personas vinculadas al padrón</h3>
      <p>{{ nombreOrigen(origen) }} · CM {{ cm }}</p>
    </header>
    <EstadoConsulta
      :cargando="cargando"
      :error="error"
      :vacio="!filas.length"
      texto-carga="Consultando historial"
      texto-vacio="No hay relaciones registradas para este padrón."
      @reintentar="cargar"
    >
      <template #esqueleto>
        <section class="grupo" aria-hidden="true">
          <h4><SkeletonBloque ancho="9em" /></h4>
          <div class="tabla">
            <table class="tabla-datos">
              <thead>
                <tr>
                  <th scope="col">Padrón / CM</th>
                  <th scope="col">Persona</th>
                  <th scope="col">Relación</th>
                  <th scope="col">Situación</th>
                  <th scope="col">Contactos disponibles</th>
                </tr>
              </thead>
              <tbody>
                <SkeletonFilas
                  :columnas="5"
                  :filas="3"
                  :con-detalle="[0, 1, 4]"
                  :anchos="['6em', '11em', '7em', '6em', '9em']"
                />
              </tbody>
            </table>
          </div>
        </section>
      </template>
      <section v-for="grupo in grupos" :key="grupo.nombre" class="grupo">
        <h4>{{ grupo.nombre }} ({{ grupo.filas.length }})</h4>
        <div class="tabla" role="group" :aria-label="grupo.nombre" tabindex="0">
          <table class="tabla-datos tabla-apilable" role="table" :aria-label="grupo.nombre">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Padrón / CM</th>
                <th scope="col" role="columnheader">Persona</th>
                <th scope="col" role="columnheader">Relación</th>
                <th scope="col" role="columnheader">Situación</th>
                <th scope="col" role="columnheader">Contactos disponibles</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              <tr role="row" v-for="(r, i) in grupo.filas" :key="i">
                <td role="cell" data-etiqueta="Padrón / CM">
                  <div>
                    {{ r.NRO_PADRON || '—'
                    }}<small>CM {{ r.CM_PADRON }} · {{ r.TIPO_PADRON || 'Sin tipo' }}</small>
                  </div>
                </td>
                <td role="cell" data-etiqueta="Persona">
                  <div>
                    {{ r.NOMBRE || 'Sin nombre informado'
                    }}<small>Documento: {{ r.DOCUMENTO || 'Sin informar' }}</small
                    ><small v-if="r.COD_CONTRIBUYENTE != null"
                      >Código: {{ r.COD_CONTRIBUYENTE }}</small
                    >
                  </div>
                </td>
                <td role="cell" data-etiqueta="Relación">
                  <div>{{ r.DESCRIPCION_RELACION || 'Sin informar' }}</div>
                </td>
                <td role="cell" data-etiqueta="Situación">
                  <div>{{ r.SITUACION_REGISTRO || 'Sin informar' }}</div>
                </td>
                <td role="cell" data-etiqueta="Contactos">
                  <div>
                    <span>{{ r.TELEFONO || 'Teléfono sin informar' }}</span
                    ><small>{{ r.EMAIL || 'Correo sin informar' }}</small>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </EstadoConsulta>
    <p class="ayuda">
      Los contactos son los disponibles actualmente en la fuente. Las relaciones registradas no
      acreditan por sí solas titularidad ni obligación de pago.
    </p>
  </section>
</template>

<style scoped>
.historial-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-12);
}
header p {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
.tabla {
  overflow-x: auto;
}
h4 {
  margin-bottom: var(--espacio-8);
}
</style>
