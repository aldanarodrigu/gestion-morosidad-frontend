<script setup lang="ts">
import { ref } from 'vue'
import { isAxiosError } from 'axios'
import { useRouter } from 'vue-router'
import AccesoLayout from '../components/AccesoLayout.vue'
import EnlaceVolver from '@/shared/components/EnlaceVolver.vue'
import { authService } from '../services/auth.service'
import { useAuthStore } from '../stores/auth.store'
import { validarLongitudPassword } from '../utils/password'

const auth = useAuthStore()
const router = useRouter()
const actual = ref('')
const nueva = ref('')
const confirmar = ref('')
const guardando = ref(false)
const error = ref('')

async function guardar() {
  if (guardando.value) return
  error.value = ''
  const errorLongitud = validarLongitudPassword(nueva.value)
  if (errorLongitud) {
    error.value = errorLongitud
    return
  }
  if (nueva.value !== confirmar.value) {
    error.value = 'Las contraseñas nuevas no coinciden.'
    return
  }
  if (nueva.value === actual.value) {
    error.value = 'La nueva contraseña tiene que ser distinta de la actual.'
    return
  }
  guardando.value = true
  try {
    await authService.cambiarPassword(actual.value, nueva.value)
    actual.value = ''
    nueva.value = ''
    confirmar.value = ''
    auth.logout()
    await router.replace({ name: 'login', query: { password: 'actualizada' } })
  } catch (e) {
    error.value = isAxiosError<{ mensaje?: string }>(e)
      ? (e.response?.data?.mensaje ?? 'No se pudo cambiar la contraseña.')
      : 'No se pudo cambiar la contraseña.'
  } finally {
    guardando.value = false
  }
}

function cerrarSesion() {
  auth.cerrarSesion()
  void router.replace({ name: 'login' })
}
</script>

<template>
  <AccesoLayout>
    <EnlaceVolver v-if="!auth.requiereCambioPassword && !guardando" :a="auth.inicio">{{
      auth.puedeVerCartera ? 'Cartera' : 'Administración'
    }}</EnlaceVolver>
    <form class="panel" @submit.prevent="guardar">
      <h1>Cambiar contraseña</h1>
      <p v-if="auth.requiereCambioPassword">
        Ingresá la contraseña temporal y elegí una nueva para acceder al sistema.
      </p>
      <fieldset :disabled="guardando">
        <label class="campo-form">
          {{ auth.requiereCambioPassword ? 'Contraseña temporal' : 'Contraseña actual' }}
          <input
            v-model="actual"
            type="password"
            autocomplete="current-password"
            required
            maxlength="72"
          />
        </label>
        <label class="campo-form">
          Nueva contraseña
          <input
            v-model="nueva"
            type="password"
            autocomplete="new-password"
            required
            minlength="15"
            maxlength="72"
          />
        </label>
        <label class="campo-form">
          Confirmar nueva contraseña
          <input
            v-model="confirmar"
            type="password"
            autocomplete="new-password"
            required
            maxlength="72"
          />
        </label>
      </fieldset>
      <p v-if="error" class="alerta" role="alert">{{ error }}</p>
      <div class="botones">
        <button
          v-if="auth.requiereCambioPassword"
          type="button"
          class="boton"
          :disabled="guardando"
          @click="cerrarSesion"
        >
          Cerrar sesión
        </button>
        <button class="boton boton-primario" type="submit" :disabled="guardando">
          {{ guardando ? 'Guardando...' : 'Guardar contraseña' }}
        </button>
      </div>
    </form>
  </AccesoLayout>
</template>

<style scoped>
.panel,
fieldset {
  display: grid;
  gap: var(--espacio-16);
}
.panel {
  padding: var(--espacio-24);
}
</style>
