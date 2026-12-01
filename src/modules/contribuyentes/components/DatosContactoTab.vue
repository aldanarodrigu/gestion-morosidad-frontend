<script setup lang="ts">
import { vEnfocar } from '@/shared/directives/enfocar'
import { computed, ref, watch, reactive } from 'vue'
import { mensajeDeError, useConsulta } from '@/shared/composables/useConsulta'
import AvisoCarga from '@/shared/components/esqueleto/AvisoCarga.vue'
import SkeletonBloque from '@/shared/components/esqueleto/SkeletonBloque.vue'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'
import { guardarContacto, obtenerContactos } from '../services/contactoService'
import type { Contacto, ContactoRequest, TipoContacto } from '../services/contactoService'
import type { OrigenDatos } from '@/modules/cartera/types/cartera'
import { enlaceContacto } from '../utils/contacto'

const props = withDefaults(defineProps<{ cm: string; origen?: OrigenDatos }>(), {
  origen: 'INTENDENCIA',
})
/** Lista vigente, para que el encabezado de la ficha muestre lo mismo. */
const emit = defineEmits<{ actualizados: [contactos: Contacto[]] }>()
const auth = useAuthStore()
const puedeEditar = computed(
  () => auth.tieneRol('ADMINISTRADOR') || auth.tieneRol('NOTIFICADOR') || auth.tieneRol('ANALISTA'),
)
const contactos = ref<Contacto[]>([])
const { cargando, error: errorCarga, ejecutar, vigente, detener } = useConsulta<Contacto[]>()
const errores = reactive<{ valor?: string; origen?: string }>({})
const esqueleto = useEsqueleto(() => cargando.value)
const guardando = ref(false)
const errorFormulario = ref('')
const mensaje = ref('')
const formulario = ref<ContactoRequest | null>(null)
const tipos: { value: TipoContacto; label: string }[] = [
  { value: 'EMAIL', label: 'Correo electrónico' },
  { value: 'TELEFONO', label: 'Teléfono' },
  { value: 'DOMICILIO', label: 'Domicilio' },
]
const fuentes: Record<string, string> = {
  API_PERSONAS: 'Registro de personas',
  API_GEOPAGOS: 'GeoPagos',
  API_FACTURAS_PENDIENTES: 'Facturas pendientes',
  API_GEOPAT_PERSONAS: 'GeoPat · Personas',
  API_GEOPAT_PENDIENTES: 'GeoPat · Facturas pendientes',
  MANUAL: 'Carga manual',
}
const errorApi = mensajeDeError
async function cargar() {
  contactos.value = []
  formulario.value = null
  errorFormulario.value = ''
  mensaje.value = ''
  // Sin CM no hay nada que consultar: se cancela lo pendiente y queda sin carga
  if (!props.cm) return detener()
  const cm = props.cm
  const datos = await ejecutar(
    (signal) =>
      props.origen === 'SUCIVE'
        ? obtenerContactos(cm, signal, props.origen)
        : obtenerContactos(cm, signal),
    (e) => errorApi(e, 'No se pudieron cargar los contactos.'),
  )
  if (!datos) return
  contactos.value = datos
  emit('actualizados', [...datos])
}
watch(() => [props.cm, props.origen], cargar, { immediate: true })
function abrir(contacto?: Contacto) {
  errores.valor = errores.origen = undefined
  if (!puedeEditar.value) return
  formulario.value = contacto
    ? { ...contacto }
    : {
        tipoContacto: 'EMAIL',
        valor: '',
        origen: '',
        esDeContribuyente: true,
      }
  errorFormulario.value = ''
  mensaje.value = ''
}
function cancelar() {
  formulario.value = null
  errorFormulario.value = ''
}
async function guardar() {
  if (guardando.value || !formulario.value || !puedeEditar.value) return
  const request = {
    ...formulario.value,
    valor: formulario.value.valor.trim(),
    origen: formulario.value.origen.trim(),
  }
  errorFormulario.value = ''
  errores.valor = !request.valor
    ? 'Completá el dato de contacto.'
    : request.valor.length > 255
      ? 'Admite hasta 255 caracteres.'
      : request.tipoContacto === 'EMAIL' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.valor)
        ? 'Ingresá un correo electrónico válido.'
        : undefined
  errores.origen = !request.origen
    ? 'Completá de dónde se obtuvo la información.'
    : request.origen.length > 255
      ? 'Admite hasta 255 caracteres.'
      : undefined
  if (errores.valor || errores.origen) return
  const cm = props.cm
  // Si mientras tanto cambia el contribuyente o se sale de la pantalla, se descarta el resultado.
  const contexto = vigente()
  guardando.value = true
  try {
    const contacto =
      props.origen === 'SUCIVE'
        ? await guardarContacto(cm, request, props.origen)
        : await guardarContacto(cm, request)
    if (contexto.aborted) return
    const indice = contactos.value.findIndex((c) => c.id === contacto.id)
    if (indice < 0) contactos.value.push(contacto)
    else contactos.value[indice] = contacto
    emit('actualizados', [...contactos.value])
    cancelar()
    mensaje.value = 'Contacto guardado correctamente.'
  } catch (e) {
    if (!contexto.aborted)
      errorFormulario.value = errorApi(
        e,
        'No se pudo guardar el contacto. Revisá los datos antes de reintentar.',
      )
  } finally {
    guardando.value = false
  }
}
</script>

<template>
  <section class="contactos" aria-label="Datos de contacto" :aria-busy="cargando || undefined">
    <AvisoCarga :activo="cargando" texto="Cargando contactos" />
    <header class="cabecera">
      <h2>Contactos</h2>
      <button
        v-if="puedeEditar && !cargando && !errorCarga && cm && !formulario"
        class="enlace"
        type="button"
        @click="abrir()"
      >
        Agregar contacto
      </button>
    </header>
    <p v-if="!cm" class="ayuda">No se pudo identificar al contribuyente.</p>
    <template v-else-if="cargando">
      <div v-if="esqueleto" class="lista-esqueleto" aria-hidden="true">
        <SkeletonBloque v-for="n in 2" :key="n" forma="rect" alto="36px" />
      </div>
    </template>
    <div v-else-if="errorCarga" role="alert" class="error">
      <p>{{ errorCarga }}</p>
      <button type="button" class="boton" @click="cargar">Reintentar</button>
    </div>
    <template v-else>
      <p v-if="mensaje" role="status" class="confirmacion">{{ mensaje }}</p>
      <ul v-if="contactos.length" class="lista">
        <li v-for="contacto in contactos" :key="contacto.id" class="contacto">
          <span class="tipo">{{
            tipos.find((t) => t.value === contacto.tipoContacto)?.label ?? contacto.tipoContacto
          }}</span>
          <a v-if="enlaceContacto(contacto)" :href="enlaceContacto(contacto)" class="valor">{{
            contacto.valor
          }}</a>
          <span v-else class="valor">{{ contacto.valor }}</span>
          <span class="dato"
            ><span class="etiqueta-detalle">Pertenece a: </span
            >{{ contacto.esDeContribuyente ? 'Contribuyente' : 'Contacto de un tercero' }}</span
          >
          <span class="dato"
            ><span class="etiqueta-detalle">Fuente: </span
            >{{ fuentes[contacto.origen] ?? contacto.origen }}</span
          >
          <button
            v-if="puedeEditar"
            type="button"
            class="enlace editar"
            :disabled="guardando"
            :aria-label="`Editar contacto: ${contacto.valor}`"
            @click="abrir(contacto)"
          >
            Editar
          </button>
        </li>
      </ul>
      <p v-else class="ayuda">No hay contactos registrados para este contribuyente.</p>
      <form v-enfocar v-if="formulario && puedeEditar" class="formulario" @submit.prevent="guardar">
        <h2>{{ formulario.id ? 'Editar contacto' : 'Agregar contacto' }}</h2>
        <fieldset :disabled="guardando">
          <div class="campos">
            <div>
              <label for="contacto-tipo" class="requerido">Tipo de contacto</label>
              <select id="contacto-tipo" v-model="formulario.tipoContacto" required>
                <option v-for="tipo in tipos" :key="tipo.value" :value="tipo.value">
                  {{ tipo.label }}
                </option>
              </select>
            </div>
            <div>
              <label for="contacto-valor" class="requerido">{{
                tipos.find((t) => t.value === formulario?.tipoContacto)?.label
              }}</label>
              <input
                id="contacto-valor"
                v-model="formulario.valor"
                :type="
                  formulario.tipoContacto === 'EMAIL'
                    ? 'email'
                    : formulario.tipoContacto === 'TELEFONO'
                      ? 'tel'
                      : 'text'
                "
                required
                maxlength="255"
                :aria-invalid="!!errores.valor"
                :aria-describedby="errores.valor ? 'contacto-valor-error' : undefined"
              />
              <p v-if="errores.valor" id="contacto-valor-error" role="alert" class="error-campo">
                {{ errores.valor }}
              </p>
            </div>
            <div class="origen">
              <label for="contacto-origen" class="requerido">Origen de la información</label>
              <input
                id="contacto-origen"
                v-model="formulario.origen"
                list="contacto-fuentes"
                required
                maxlength="255"
                placeholder="Ej.: llamada telefónica, declaración jurada"
                :aria-invalid="!!errores.origen"
                :aria-describedby="errores.origen ? 'contacto-origen-error' : undefined"
              />
              <p v-if="errores.origen" id="contacto-origen-error" role="alert" class="error-campo">
                {{ errores.origen }}
              </p>
              <datalist id="contacto-fuentes">
                <option value="Llamada telefónica" />
                <option value="Declaración jurada" />
                <option value="Atención presencial" />
                <option value="Correo del contribuyente" />
              </datalist>
            </div>
          </div>
          <label class="propietario"
            ><input v-model="formulario.esDeContribuyente" type="checkbox" /> Este contacto
            pertenece al propietario</label
          >
          <p class="aviso-obligatorios">Los campos con * son obligatorios.</p>
        </fieldset>
        <p v-if="errorFormulario" role="alert" class="error">{{ errorFormulario }}</p>
        <div class="botones">
          <button type="button" class="boton" :disabled="guardando" @click="cancelar">
            Cancelar
          </button>
          <button type="submit" class="boton boton-primario" :disabled="guardando">
            {{ guardando ? 'Guardando...' : 'Guardar contacto' }}
          </button>
        </div>
      </form>
    </template>
  </section>
</template>

<style scoped>
.contactos {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-16);
  font-size: var(--texto-base);
}
.cabecera {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--espacio-4) var(--espacio-12);
}
h2 {
  font-size: var(--texto-seccion);
  font-weight: 600;
}
.lista {
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--color-border);
  list-style: none;
}
.lista-esqueleto {
  display: grid;
  gap: var(--espacio-8);
}
.contacto {
  display: grid;
  grid-template-columns: 150px minmax(0, 1.5fr) minmax(0, 1fr) minmax(0, 1fr) auto;
  align-items: baseline;
  gap: var(--espacio-4) var(--espacio-16);
  padding: var(--espacio-12) 0;
  border-bottom: 1px solid var(--color-border);
  overflow-wrap: anywhere;
}
.tipo,
.dato {
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
.valor {
  color: var(--color-text);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: pre-wrap;
}
a.valor {
  color: var(--color-primary);
}
a.valor:hover {
  text-decoration: underline;
}
.origen {
  grid-column: 1 / -1;
}
label {
  display: block;
  margin-bottom: var(--espacio-8);
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
input:not([type='checkbox']),
select {
  width: 100%;
}
.propietario {
  display: flex;
  align-items: center;
  gap: var(--espacio-8);
  margin: var(--espacio-16) 0 var(--espacio-8);
}
@media (max-width: 799px) {
  .contacto {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .contacto > :not(.editar) {
    grid-column: 1;
  }
  .editar {
    grid-row: 1 / 3;
    grid-column: 2;
  }
}
@media (max-width: 599px) {
  a.valor {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
  }
}
</style>
