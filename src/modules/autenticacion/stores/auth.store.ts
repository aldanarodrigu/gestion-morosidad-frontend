import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { authService } from '../services/auth.service'
import type { LoginRequest } from '../types'
import { http } from '@/shared/api/http'
import { borrarBorradores } from '@/modules/seguimiento/utils/almacenBorradores'

interface UsuarioSesion {
  id: number
  username: string
  roles: string[]
  requiereCambioPassword?: boolean
}

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(localStorage.getItem('token'))
  const almacenado = JSON.parse(localStorage.getItem('user') ?? 'null')
  const user = ref<UsuarioSesion | null>(
    almacenado
      ? {
          id: almacenado.id,
          username: almacenado.username,
          roles: almacenado.roles ?? (almacenado.rol ? [almacenado.rol] : []),
          requiereCambioPassword: almacenado.requiereCambioPassword === true,
        }
      : null,
  )
  const requiereCambioPassword = computed(() => user.value?.requiereCambioPassword === true)
  // El backend rechazó la sesión mientras se usaba el sistema: hay que volver a ingresar
  const sesionVencida = ref(false)

  function tieneRol(rol: string) {
    return !requiereCambioPassword.value && (user.value?.roles.includes(rol) ?? false)
  }
  async function actualizarSesion() {
    const { data } = await http.get<UsuarioSesion>('/auth/me')
    user.value = data
    localStorage.setItem('user', JSON.stringify(data))
  }

  const puedeVerCartera = computed(
    () => tieneRol('ADMINISTRADOR') || tieneRol('NOTIFICADOR') || tieneRol('ANALISTA'),
  )
  const puedeConfigurar = computed(() => tieneRol('ADMINISTRADOR'))
  const puedeExportar = computed(() => tieneRol('ANALISTA'))
  const inicio = computed(() => {
    if (requiereCambioPassword.value) return '/cambiar-contrasena'
    return puedeVerCartera.value ? '/cartera' : '/administracion'
  })
  const isAuthenticated = computed(() => !!token.value)

  async function login(credentials: LoginRequest) {
    const { token: t, ...datos } = await authService.login(credentials)
    borrarBorradores(datos.id)
    token.value = t
    user.value = datos
    localStorage.setItem('token', t)
    localStorage.setItem('user', JSON.stringify(datos))
    sesionVencida.value = false
  }

  function logout() {
    sesionVencida.value = false
    token.value = null
    user.value = null
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    borrarBorradores()
  }

  function cerrarSesion() {
    if (token.value) {
      // El cierre local funciona también si la conexión con la API se perdió.
      void authService.registrarCierreSesion(token.value).catch(() => {})
    }
    logout()
  }

  return {
    token,
    user,
    sesionVencida,
    isAuthenticated,
    login,
    logout,
    cerrarSesion,
    tieneRol,
    actualizarSesion,
    puedeVerCartera,
    puedeExportar,
    puedeConfigurar,
    requiereCambioPassword,
    inicio,
  }
})
