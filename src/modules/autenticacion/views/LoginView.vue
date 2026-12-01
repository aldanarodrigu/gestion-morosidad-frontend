<script setup lang="ts">
import { computed, onScopeDispose, reactive, ref, watch } from 'vue'
import { isAxiosError } from 'axios'
import { useRoute, useRouter } from 'vue-router'
import { EyeIcon, EyeSlashIcon } from '@heroicons/vue/24/outline'
import AccesoLayout from '../components/AccesoLayout.vue'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const username = ref('')
const password = ref('')
const error = ref('')
const cargando = ref(false)

const bloqueos = reactive(new Map<string, number>())
const ahora = ref(Date.now())
let reloj: ReturnType<typeof setInterval> | undefined
const normalizar = (nombre: string) => nombre.trim().toLowerCase()

const segundosRestantes = computed(() => {
  const vence = bloqueos.get(normalizar(username.value)) ?? 0
  return Math.max(0, Math.ceil((vence - ahora.value) / 1000))
})

const esperaFormateada = computed(() => {
  const minutos = Math.floor(segundosRestantes.value / 60)
  const segundos = segundosRestantes.value % 60
  if (minutos === 0) return segundos + ' s'
  return minutos + ' min ' + String(segundos).padStart(2, '0') + ' s'
})

function detenerReloj() {
  clearInterval(reloj)
  reloj = undefined
}

function actualizarReloj() {
  ahora.value = Date.now()
  for (const [cuenta, vence] of bloqueos) {
    if (vence <= ahora.value) bloqueos.delete(cuenta)
  }
  if (!bloqueos.size) detenerReloj()
}

watch(username, () => {
  error.value = ''
})

// Ayudas de la contraseña: verla mientras se escribe y avisar si Bloq Mayús está activado
const verPassword = ref(false)
const mayusculas = ref(false)
function revisarMayusculas(evento: KeyboardEvent) {
  mayusculas.value = evento.getModifierState?.('CapsLock') ?? false
}
onScopeDispose(detenerReloj)

async function onSubmit() {
  actualizarReloj()
  if (cargando.value || segundosRestantes.value > 0) return
  const cuenta = normalizar(username.value)
  error.value = ''
  cargando.value = true
  try {
    await auth.login({ username: username.value, password: password.value })
    router.push(auth.inicio)
  } catch (e) {
    const respuesta = isAxiosError<{ mensaje?: string }>(e) ? e.response : undefined
    if (respuesta?.status === 429) {
      const espera = Number(respuesta.headers?.['retry-after'])
      if (Number.isFinite(espera) && espera > 0) {
        ahora.value = Date.now()
        bloqueos.set(cuenta, ahora.value + espera * 1000)
        reloj ??= setInterval(actualizarReloj, 250)
        return
      }
    }
    if (cuenta === normalizar(username.value)) {
      // En un 401 no se distingue usuario inexistente, clave incorrecta o clave temporal vencida.
      error.value =
        respuesta?.status === 401
          ? 'Usuario o contraseña incorrectos.'
          : (respuesta?.data?.mensaje ?? 'No se pudo iniciar sesión')
    }
  } finally {
    cargando.value = false
  }
}
</script>

<template>
  <AccesoLayout>
    <form class="panel ingreso" aria-labelledby="login-titulo" @submit.prevent="onSubmit">
      <h1 id="login-titulo">Iniciar sesión</h1>
      <p v-if="route.query.password === 'actualizada'" class="confirmacion" role="status">
        Contraseña actualizada. Ingresá con la nueva contraseña.
      </p>

      <label class="campo-form">
        <span>Usuario</span>
        <input
          v-model="username"
          autocomplete="username"
          autocapitalize="none"
          spellcheck="false"
          required
        />
      </label>

      <div class="campo-form">
        <label for="login-password">Contraseña</label>
        <div class="login__password">
          <input
            id="login-password"
            v-model="password"
            :type="verPassword ? 'text' : 'password'"
            autocomplete="current-password"
            required
            :aria-describedby="mayusculas ? 'login-mayusculas' : undefined"
            @keyup="revisarMayusculas"
            @keydown="revisarMayusculas"
          />
          <button
            type="button"
            class="login__ver"
            :aria-label="verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'"
            :aria-pressed="verPassword"
            @click="verPassword = !verPassword"
          >
            <EyeSlashIcon v-if="verPassword" aria-hidden="true" />
            <EyeIcon v-else aria-hidden="true" />
          </button>
        </div>
        <span v-if="mayusculas" id="login-mayusculas" class="mayusculas">
          Bloq Mayús está activado.
        </span>
      </div>

      <p v-if="segundosRestantes > 0" class="alerta">
        Demasiados intentos de inicio de sesión. Volvé a intentarlo en
        <span role="timer">{{ esperaFormateada }}</span
        >.
      </p>
      <p v-else-if="error" class="alerta" role="alert">{{ error }}</p>

      <button
        class="boton boton-primario"
        type="submit"
        :disabled="cargando || segundosRestantes > 0"
      >
        {{ cargando ? 'Ingresando...' : 'Ingresar' }}
      </button>
    </form>
  </AccesoLayout>
</template>

<style scoped>
.ingreso {
  display: grid;
  gap: var(--espacio-16);
  padding: var(--espacio-24);
}
.login__password {
  position: relative;
}
.login__password input {
  width: 100%;
  padding-right: 48px;
}
/* Ver u ocultar la contraseña, dentro del campo */
.login__ver {
  position: absolute;
  inset-block: 0;
  right: 0;
  display: grid;
  width: 44px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
}
.login__ver:hover {
  color: var(--color-primary);
}
.login__ver svg {
  width: 20px;
  height: 20px;
}
.mayusculas {
  color: var(--color-advertencia);
}
</style>
