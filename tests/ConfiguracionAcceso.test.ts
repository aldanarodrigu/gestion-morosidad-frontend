import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from '../src/modules/autenticacion/stores/auth.store'
import { mount } from '@vue/test-utils'
import router from '../src/router'
import SeccionLayout from '../src/shared/layouts/SeccionLayout.vue'

beforeEach(async () => {
  localStorage.clear()
  setActivePinia(createPinia())
  await router.push('/login')
  vi.spyOn(useAuthStore(), 'actualizarSesion').mockResolvedValue()
})
afterEach(() => vi.restoreAllMocks())

function sesion(roles: string[]) {
  const auth = useAuthStore()
  auth.token = 'token-prueba'
  localStorage.setItem('token', auth.token)
  auth.user = { id: 1, username: 'usuario', roles }
  return auth
}

describe('acceso directo a Administración', () => {
  it.each([['ANALISTA'], ['NOTIFICADOR'], ['ANALISTA', 'NOTIFICADOR']])(
    'redirige a cartera sin Administrador: %s', async (...roles: string[]) => {
      sesion(roles)
      await router.push('/administracion')
      expect(router.currentRoute.value.path).toBe('/cartera')
    },
  )
  it.each([['ADMINISTRADOR'], ['ANALISTA', 'ADMINISTRADOR'], ['NOTIFICADOR', 'ANALISTA', 'ADMINISTRADOR']])(
    'permite Administración con Administrador: %s', async (...roles: string[]) => {
      sesion(roles)
      await router.push('/administracion')
      expect(router.currentRoute.value.name).toBe('administracion-sincronizacion')
    },
  )
  it('evita un bucle de redirecciones si la sesión ya no tiene roles válidos', async () => {
    const auth = sesion([])
    await router.push('/administracion')
    expect(router.currentRoute.value.name).toBe('login')
    expect(auth.isAuthenticated).toBe(false)
  })
  it('envía a login sin sesión', async () => {
    await router.push('/administracion')
    expect(router.currentRoute.value.name).toBe('login')
  })
  it('valida los roles actualizados por el servidor antes de permitir entrar', async () => {
    const auth = sesion(['ADMINISTRADOR'])
    vi.mocked(auth.actualizarSesion).mockImplementation(async () => {
      auth.user!.roles = ['ANALISTA']
    })
    await router.push('/administracion')
    expect(auth.actualizarSesion).toHaveBeenCalled()
    expect(router.currentRoute.value.path).toBe('/cartera')
  })
})

describe('subsecciones', () => {
  it.each(['sincronizacion', 'reglas', 'tributos', 'usuarios'])(
    'sin Administrador no se puede abrir /administracion/%s',
    async (subseccion) => {
      sesion(['ANALISTA', 'NOTIFICADOR'])
      await router.push(`/administracion/${subseccion}`)
      expect(router.currentRoute.value.path).toBe('/cartera')
    },
  )
  it('sin sesión, las subsecciones de reportes piden ingresar', async () => {
    await router.push('/reportes/gestiones')
    expect(router.currentRoute.value.name).toBe('login')
  })
  it('Reportes abre en Deuda', async () => {
    sesion(['NOTIFICADOR'])
    await router.push('/reportes')
    expect(router.currentRoute.value.path).toBe('/reportes/deuda')
  })
  it('muestra los enlaces de la sección y marca el actual', async () => {
    sesion(['ANALISTA'])
    await router.push('/reportes/gestiones')
    const w = mount(SeccionLayout, {
      props: {
        etiqueta: 'Secciones de reportes',
        subsecciones: [
          { nombre: 'reporte-deuda', etiqueta: 'Deuda' },
          { nombre: 'reporte-gestiones', etiqueta: 'Gestiones' },
        ],
      },
      global: { plugins: [router], stubs: { RouterView: true } },
    })
    const enlaces = w.get('nav[aria-label="Secciones de reportes"]').findAll('a')
    expect(enlaces.map((e) => e.attributes('href'))).toEqual(['/reportes/deuda', '/reportes/gestiones'])
    expect(enlaces.map((e) => e.attributes('aria-current'))).toEqual([undefined, 'page'])
    w.unmount()
  })
})

describe('direcciones anteriores', () => {
  it('Comparar cartera lleva a Seguimiento de cuentas y conserva el CM y el origen', async () => {
    sesion(['ANALISTA'])
    await router.push('/comparar-cartera?cm=001001&origen=SUCIVE')
    expect(router.currentRoute.value.path).toBe('/reportes/seguimiento')
    expect(router.currentRoute.value.query).toEqual({ cm: '001001', origen: 'SUCIVE' })
  })
  it('Configuración lleva a Administración y mantiene el control de permisos', async () => {
    sesion(['ADMINISTRADOR'])
    await router.push('/configuracion')
    expect(router.currentRoute.value.path).toBe('/administracion/sincronizacion')
    await router.push('/cartera')
    useAuthStore().user!.roles = ['ANALISTA']
    await router.push('/configuracion')
    expect(router.currentRoute.value.path).toBe('/cartera')
  })
})

describe('título de la pestaña del navegador', () => {
  it('cada pantalla tiene su propio título, con tilde', async () => {
    await router.push('/login')
    expect(document.title).toBe('Ingresar · Gestión de Morosidad')
    sesion(['ADMINISTRADOR'])
    await router.push('/administracion')
    expect(document.title).toBe('Sincronización · Gestión de Morosidad')
    await router.push('/reportes')
    expect(document.title).toBe('Reporte de deuda · Gestión de Morosidad')
  })
})

describe('dirección inexistente', () => {
  it('con sesión muestra «Página no encontrada» dentro del sistema', async () => {
    sesion(['ANALISTA'])
    await router.push('/esto-no-existe/123')
    expect(router.currentRoute.value.name).toBe('no-encontrada')
    expect(router.currentRoute.value.path).toBe('/esto-no-existe/123')
    expect(document.title).toBe('Página no encontrada · Gestión de Morosidad')
  })

  it('sin sesión pide ingresar', async () => {
    await router.push('/esto-no-existe')
    expect(router.currentRoute.value.name).toBe('login')
  })
})
