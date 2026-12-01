<script setup lang="ts">
import { vEnfocar } from '@/shared/directives/enfocar'
import { computed, onMounted, ref, reactive } from 'vue'
import { mensajeDeError, useConsulta } from '@/shared/composables/useConsulta'
import { isAxiosError } from 'axios'
import AvisoCarga from '@/shared/components/esqueleto/AvisoCarga.vue'
import SkeletonFilas from '@/shared/components/esqueleto/SkeletonFilas.vue'
import { useEsqueleto } from '@/shared/composables/useEsqueleto'
import RestablecerPasswordPanel from './RestablecerPasswordPanel.vue'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'
import {
  PASSWORD_MIN_CARACTERES,
  validarLongitudPassword,
} from '@/modules/autenticacion/utils/password'
import {
  actualizarUsuario,
  crearUsuario,
  obtenerUsuarios,
  rolesDisponibles,
} from '../services/usuarioService'
import type { Usuario, Rol } from '../services/usuarioService'

const auth = useAuthStore()
const puedeAdministrar = computed(() => auth.tieneRol('ADMINISTRADOR'))
const usuarios = ref<Usuario[]>([])
const { cargando, error: errorCarga, ejecutar, vigente } = useConsulta<Usuario[]>()
const esqueleto = useEsqueleto(() => cargando.value)
const guardando = ref(false)
const errorFormulario = ref('')
const errorPassword = ref('')
const errores = reactive<{ username?: string; roles?: string }>({})
const mensaje = ref('')
const usuarioParaReset = ref<Usuario | null>(null)
const formulario = ref<{
  id?: number
  username: string
  password: string
  roles: Rol[]
  activo: boolean
} | null>(null)
const errorApi = mensajeDeError
async function cargar() {
  if (!puedeAdministrar.value) return
  const datos = await ejecutar(
    (signal) => obtenerUsuarios(signal),
    (e) => errorApi(e, 'No se pudieron cargar los usuarios.'),
  )
  if (datos) usuarios.value = datos
}
onMounted(cargar)
function abrir(usuario?: Usuario) {
  errores.username = errores.roles = undefined
  formulario.value = usuario
    ? { ...usuario, roles: [...usuario.roles], password: '' }
    : { username: '', password: '', roles: [], activo: true }
  errorFormulario.value = ''
  errorPassword.value = ''
  mensaje.value = ''
}
function cancelar() {
  formulario.value = null
  errorFormulario.value = ''
  errorPassword.value = ''
}
async function guardar() {
  if (guardando.value || !formulario.value || !puedeAdministrar.value) return
  const datos = formulario.value
  const username = datos.username.trim()
  errorFormulario.value = ''
  errorPassword.value = ''
  errores.username = username ? undefined : 'Ingresá el nombre de usuario.'
  errores.roles = datos.roles.length ? undefined : 'Seleccioná al menos un rol.'
  if (errores.username || errores.roles) return
  if (!datos.id) {
    const errorLongitud = validarLongitudPassword(datos.password)
    if (errorLongitud) {
      errorPassword.value = errorLongitud
      return
    }
  }
  // Si mientras se guarda se recarga la lista o se sale de la pantalla, se descarta el resultado.
  const contexto = vigente()
  guardando.value = true
  try {
    const usuario = datos.id
      ? await actualizarUsuario(datos.id, { username, roles: datos.roles, activo: datos.activo })
      : await crearUsuario({ username, password: datos.password, roles: datos.roles })
    if (contexto.aborted) return
    const indice = usuarios.value.findIndex((u) => u.id === usuario.id)
    if (indice < 0) usuarios.value.push(usuario)
    else usuarios.value[indice] = usuario
    cancelar()
    mensaje.value = 'Usuario guardado correctamente.'
    if (auth.user?.id === usuario.id) {
      auth.user = { id: usuario.id, username: usuario.username, roles: usuario.roles }
      localStorage.setItem('user', JSON.stringify(auth.user))
      if (!usuario.activo) {
        auth.logout()
        window.location.href = '/login'
      }
    }
  } catch (e) {
    if (!contexto.aborted) {
      const errorCampo = isAxiosError<{ errores?: Record<string, string> }>(e)
        ? e.response?.data?.errores?.password
        : undefined
      if (errorCampo) errorPassword.value = errorCampo
      else errorFormulario.value = errorApi(e, 'No se pudo guardar el usuario.')
    }
  } finally {
    guardando.value = false
  }
}
function nombresRoles(roles: Rol[]) {
  return rolesDisponibles
    .filter((r) => roles.includes(r.value))
    .map((r) => r.label)
    .join(' · ')
}
</script>

<template>
  <section class="usuarios" aria-label="Administración de usuarios">
    <p v-if="!puedeAdministrar" class="ayuda">
      Solo los administradores pueden administrar usuarios.
    </p>
    <template v-else>
      <header class="cabecera">
        <p class="ayuda">
          Usuarios del sistema y sus roles. Cada cuenta puede tener uno o varios roles.
        </p>
        <button
          v-if="!formulario && !usuarioParaReset"
          type="button"
          class="boton boton-primario"
          @click="abrir()"
        >
          Crear usuario
        </button>
      </header>
      <AvisoCarga :activo="cargando" texto="Cargando usuarios" />
      <div v-if="esqueleto" class="tabla-contenedor-datos" aria-hidden="true">
        <table role="table" class="tabla-datos tabla-apilable">
          <thead role="rowgroup">
            <tr role="row">
              <th role="columnheader" scope="col">Usuario</th>
              <th role="columnheader" scope="col">Roles</th>
              <th role="columnheader" scope="col">Estado</th>
              <th role="columnheader" scope="col"><span class="sr-only">Opciones</span></th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            <SkeletonFilas :columnas="4" :filas="5" :anchos="['7em', '10em', '4em', '12em']" />
          </tbody>
        </table>
      </div>
      <template v-else-if="cargando" />
      <div v-else-if="errorCarga" role="alert" class="alerta">
        <p>{{ errorCarga }}</p>
        <button class="boton" type="button" @click="cargar">Reintentar</button>
      </div>
      <template v-else>
        <p v-if="mensaje" role="status" class="confirmacion">{{ mensaje }}</p>
        <form v-enfocar v-if="formulario" class="formulario" @submit.prevent="guardar">
          <h2>{{ formulario.id ? 'Editar usuario' : 'Crear usuario' }}</h2>
          <fieldset :disabled="guardando">
            <div class="campos">
              <div>
                <label for="usuario-nombre" class="requerido">Nombre de usuario</label
                ><input
                  id="usuario-nombre"
                  v-model="formulario.username"
                  :readonly="!!formulario.id"
                  autocomplete="off"
                  required
                  maxlength="255"
                  :aria-invalid="!!errores.username"
                  :aria-describedby="errores.username ? 'usuario-nombre-error' : undefined"
                />
                <p
                  v-if="errores.username"
                  id="usuario-nombre-error"
                  role="alert"
                  class="error-campo"
                >
                  {{ errores.username }}
                </p>
              </div>
              <div v-if="!formulario.id">
                <label for="usuario-password" class="requerido">Contraseña temporal</label
                ><input
                  id="usuario-password"
                  v-model="formulario.password"
                  type="password"
                  autocomplete="new-password"
                  required
                  :minlength="PASSWORD_MIN_CARACTERES"
                  maxlength="72"
                  aria-describedby="usuario-password-ayuda"
                  :aria-invalid="!!errorPassword"
                />
                <p id="usuario-password-ayuda" class="ayuda-campo">
                  Al menos {{ PASSWORD_MIN_CARACTERES }} caracteres. Es temporal: el usuario la
                  cambia en su primer ingreso y vence en 24 h.
                </p>
                <p v-if="errorPassword" role="alert" class="error ayuda-campo">
                  {{ errorPassword }}
                </p>
              </div>
            </div>
            <fieldset
              class="roles"
              :aria-invalid="!!errores.roles"
              :aria-describedby="errores.roles ? 'usuario-roles-error' : undefined"
            >
              <legend class="requerido">Roles (al menos uno)</legend>
              <label v-for="rol in rolesDisponibles" :key="rol.value" class="opcion"
                ><input
                  v-model="formulario.roles"
                  type="checkbox"
                  :value="rol.value"
                  :data-rol="rol.value"
                />{{ rol.label }}</label
              >
              <p v-if="errores.roles" id="usuario-roles-error" role="alert" class="error-campo">
                {{ errores.roles }}
              </p>
            </fieldset>
            <p class="aviso-obligatorios">Los campos con * son obligatorios.</p>
            <label v-if="formulario.id" class="opcion"
              ><input id="usuario-activo" v-model="formulario.activo" type="checkbox" />Usuario
              activo</label
            >
          </fieldset>
          <p v-if="errorFormulario" role="alert" class="alerta">{{ errorFormulario }}</p>
          <div class="botones">
            <button class="boton" type="button" :disabled="guardando" @click="cancelar">
              Cancelar</button
            ><button class="boton boton-primario" type="submit" :disabled="guardando">
              {{ guardando ? 'Guardando...' : 'Guardar usuario' }}
            </button>
          </div>
        </form>
        <RestablecerPasswordPanel
          v-if="usuarioParaReset"
          :usuario="usuarioParaReset"
          @cerrar="usuarioParaReset = null"
        />
        <div
          v-if="usuarios.length"
          class="tabla-contenedor-datos"
          role="group"
          aria-label="Usuarios"
          tabindex="0"
        >
          <table role="table" class="tabla-datos tabla-apilable">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">Usuario</th>
                <th role="columnheader" scope="col">Roles</th>
                <th role="columnheader" scope="col">Estado</th>
                <th role="columnheader" scope="col"><span class="sr-only">Opciones</span></th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              <tr role="row" v-for="usuario in usuarios" :key="usuario.id">
                <td data-etiqueta="Usuario" role="cell" class="nombre">{{ usuario.username }}</td>
                <td data-etiqueta="Roles" role="cell">{{ nombresRoles(usuario.roles) }}</td>
                <td data-etiqueta="Estado" role="cell">
                  <span class="estado" :class="{ inactivo: !usuario.activo }">{{
                    usuario.activo ? 'Activo' : 'Inactivo'
                  }}</span>
                </td>
                <td role="cell" class="opciones">
                  <button
                    type="button"
                    class="enlace editar"
                    :disabled="guardando || !!usuarioParaReset"
                    :aria-label="`Editar ${usuario.username}`"
                    @click="abrir(usuario)"
                  >
                    Editar
                  </button>
                  <template v-if="usuario.id !== auth.user?.id">
                    <button
                      type="button"
                      class="enlace reset-password"
                      :disabled="guardando || !!formulario || !!usuarioParaReset"
                      :aria-label="`Restablecer contraseña de ${usuario.username}`"
                      @click="usuarioParaReset = usuario"
                    >
                      Restablecer contraseña
                    </button>
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else class="ayuda">No hay usuarios registrados.</p>
      </template>
    </template>
  </section>
</template>

<style scoped>
.usuarios {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-16);
}
.cabecera {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--espacio-8) var(--espacio-16);
}
.nombre {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.formulario > fieldset {
  display: grid;
  gap: var(--espacio-16);
}
.roles {
  display: flex;
  flex-wrap: wrap;
  gap: var(--espacio-8) var(--espacio-16);
}
.roles legend {
  margin-bottom: var(--espacio-8);
}
.formulario .opcion {
  display: flex;
  align-items: center;
  gap: var(--espacio-8);
  min-height: 28px;
  margin: 0;
  color: var(--color-text);
  font-size: var(--texto-base);
  font-weight: 400;
}
input[readonly] {
  background: var(--color-background);
}
.ayuda-campo {
  margin-top: var(--espacio-4);
  color: var(--color-text-secondary);
  font-size: var(--texto-sm);
}
.error.ayuda-campo {
  color: var(--color-error);
}
.enlace + .enlace {
  margin-left: var(--espacio-16);
}
</style>
