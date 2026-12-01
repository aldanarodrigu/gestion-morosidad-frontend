<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import FiltrosPlegables from '@/shared/components/FiltrosPlegables.vue'
import { useConsulta } from '@/shared/composables/useConsulta'
import { numero, porcentaje } from '@/shared/utils/formato'
import { etiquetaResultado } from '@/modules/contribuyentes/utils/gestion'
import { obtenerReporteGestiones } from '../services/reporteService'
import type { ConteoGestion, FiltrosReporteGestiones } from '../services/reporteService'

type Accion = Pick<ConteoGestion, 'accionId' | 'accionNombre'>

const filtros = reactive<FiltrosReporteGestiones>({ desde: '', hasta: '', origen: '' })
const accion = ref<Accion | null>(null)
const { datos, cargando, error, ejecutar, detener } = useConsulta<ConteoGestion[]>()
const fechasInvalidas = computed(() =>
  Boolean(filtros.desde && filtros.hasta && filtros.hasta < filtros.desde),
)

function cargar() {
  if (fechasInvalidas.value) {
    detener()
    return
  }
  return ejecutar(
    (signal) => obtenerReporteGestiones({ ...filtros }, signal),
    'No se pudieron cargar las estadísticas de gestiones.',
    { limpiar: true },
  )
}

watch(() => [filtros.desde, filtros.hasta, filtros.origen], cargar, { immediate: true })

const acciones = computed(() => {
  const catalogo = new Map<number, Accion>()
  if (accion.value) catalogo.set(accion.value.accionId, accion.value)
  for (const { accionId, accionNombre } of datos.value ?? []) {
    catalogo.set(accionId, { accionId, accionNombre })
  }
  return [...catalogo.values()].sort((a, b) =>
    a.accionNombre.localeCompare(b.accionNombre, 'es-UY'),
  )
})

const estadisticas = computed(() => {
  const porAccion = new Map<number, { nombre: string; total: number; filas: ConteoGestion[] }>()
  const porRespuesta = new Map<string, number>()
  let total = 0
  for (const fila of datos.value ?? []) {
    if (accion.value && fila.accionId !== accion.value.accionId) continue
    const grupo = porAccion.get(fila.accionId) ?? { nombre: fila.accionNombre, total: 0, filas: [] }
    grupo.total += fila.cantidad
    grupo.filas.push(fila)
    porAccion.set(fila.accionId, grupo)
    porRespuesta.set(fila.respuesta, (porRespuesta.get(fila.respuesta) ?? 0) + fila.cantidad)
    total += fila.cantidad
  }
  const grupos = [...porAccion.entries()].sort(
    ([, a], [, b]) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es-UY'),
  )
  const respuestas = [...porRespuesta.entries()].sort(([, a], [, b]) => b - a)
  return { total, grupos, respuestas }
})

function limpiar() {
  Object.assign(filtros, { desde: '', hasta: '', origen: '' })
  accion.value = null
}
</script>

<template>
  <section class="gestiones" aria-labelledby="reporte-gestiones-titulo">
    <header class="encabezado">
      <h2 id="reporte-gestiones-titulo" class="sr-only">Gestiones registradas</h2>
      <p>Actividad de cobranza por fecha de registro, acción y respuesta del contribuyente.</p>
    </header>

    <FiltrosPlegables
      :activos="[filtros.desde, filtros.hasta, filtros.origen, accion].filter(Boolean).length"
    >
      <div
        class="filtros-gestiones grilla-formulario"
        role="group"
        aria-label="Filtros de gestiones"
      >
        <label class="campo-form">
          Desde
          <input v-model="filtros.desde" type="date" />
        </label>
        <label class="campo-form">
          Hasta
          <input
            v-model="filtros.hasta"
            type="date"
            :aria-invalid="fechasInvalidas || undefined"
            :aria-describedby="fechasInvalidas ? 'gestiones-error-fecha' : undefined"
          />
        </label>
        <label class="campo-form">
          Origen
          <select v-model="filtros.origen">
            <option value="">Todos los orígenes</option>
            <option value="INTENDENCIA">Intendencia</option>
            <option value="SUCIVE">SUCIVE</option>
          </select>
        </label>
        <label class="campo-form">
          Acción
          <select v-model="accion" :disabled="cargando || (!acciones.length && !accion)">
            <option :value="null">Todas las acciones</option>
            <option v-for="opcion in acciones" :key="opcion.accionId" :value="opcion">
              {{ opcion.accionNombre }}
            </option>
          </select>
        </label>
        <button
          v-if="filtros.desde || filtros.hasta || filtros.origen || accion"
          type="button"
          class="boton limpiar-gestiones"
          @click="limpiar"
        >
          Limpiar filtros
        </button>
      </div>
    </FiltrosPlegables>

    <p v-if="fechasInvalidas" id="gestiones-error-fecha" class="alerta" role="alert">
      La fecha hasta debe ser igual o posterior a la fecha desde.
    </p>
    <p v-else-if="cargando" class="mensaje" role="status">Consultando gestiones…</p>
    <div v-else-if="error" class="alerta" role="alert">
      {{ error }}
      <button type="button" class="boton" @click="cargar">Reintentar</button>
    </div>
    <p v-else-if="!estadisticas.total" class="mensaje" role="status">
      No hay gestiones registradas para estos filtros.
    </p>
    <div v-else class="resultados">
      <div class="resumen">
        <div class="total">
          <strong class="indicador-valor">{{ numero(estadisticas.total) }}</strong>
          <span>{{
            estadisticas.total === 1 ? 'gestión registrada' : 'gestiones registradas'
          }}</span>
        </div>
        <div>
          <h3>Respuestas registradas</h3>
          <ul class="respuestas">
            <li v-for="[respuesta, cantidad] in estadisticas.respuestas" :key="respuesta">
              <span>{{ etiquetaResultado(respuesta) }}</span>
              <strong>{{ numero(cantidad) }}</strong>
              <span class="participacion">{{
                porcentaje((100 * cantidad) / estadisticas.total)
              }}</span>
            </li>
          </ul>
        </div>
      </div>

      <div class="detalle">
        <h3 id="reporte-gestiones-acciones">Gestiones por acción</h3>
        <div
          class="tabla-contenedor-datos"
          role="group"
          aria-label="Gestiones por acción"
          tabindex="0"
        >
          <table
            role="table"
            class="tabla-datos tabla-apilable"
            aria-labelledby="reporte-gestiones-acciones"
          >
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">Acción</th>
                <th role="columnheader" scope="col" class="numero">Gestiones</th>
                <th role="columnheader" scope="col">Respuestas registradas</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              <tr role="row" v-for="[id, grupo] in estadisticas.grupos" :key="id">
                <td data-etiqueta="Acción" role="cell">{{ grupo.nombre }}</td>
                <td data-etiqueta="Gestiones" role="cell" class="numero">
                  {{ numero(grupo.total) }}
                </td>
                <td data-etiqueta="Respuestas" role="cell">
                  <ul class="respuestas-accion">
                    <li v-for="fila in grupo.filas" :key="fila.respuesta">
                      {{ etiquetaResultado(fila.respuesta) }} ({{ numero(fila.cantidad) }})
                    </li>
                  </ul>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.gestiones {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-16);
}
.encabezado p,
.mensaje,
.participacion,
.respuestas-accion {
  color: var(--color-text-secondary);
}
.limpiar-gestiones {
  justify-self: start;
}
.resultados {
  display: grid;
  grid-template-columns: minmax(210px, 1fr) minmax(0, 2.5fr);
  align-items: start;
  gap: var(--espacio-24);
  padding-top: var(--espacio-16);
  border-top: 1px solid var(--color-border);
}
.resumen {
  display: grid;
  gap: var(--espacio-16);
}
h3 {
  margin-bottom: var(--espacio-8);
}
.respuestas,
.respuestas-accion {
  margin: 0;
  padding: 0;
  list-style: none;
}
.respuestas li {
  display: grid;
  grid-template-columns: 1fr auto minmax(4em, auto);
  gap: var(--espacio-8);
  padding-block: var(--espacio-4);
  border-bottom: 1px solid var(--color-border);
  font-variant-numeric: tabular-nums;
}
.participacion {
  text-align: right;
}
.detalle {
  min-width: 0;
}
.respuestas-accion {
  display: flex;
  flex-wrap: wrap;
  gap: var(--espacio-4) var(--espacio-12);
}
@media (max-width: 1023px) {
  .resultados {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
