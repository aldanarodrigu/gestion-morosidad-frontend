import { createRouter, createWebHistory } from 'vue-router'
import CarteraView from '@/modules/cartera/views/CarteraView.vue'
import { useAuthStore } from '@/modules/autenticacion/stores/auth.store'
import { recordarRutaCartera } from '@/modules/cartera/rutaCartera'

const SeccionLayout = () => import('@/shared/layouts/SeccionLayout.vue')
const AdministracionView = () => import('@/modules/configuracion/views/AdministracionView.vue')

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),

  routes: [
    {
      path: '/login',
      name: 'login',
      meta: { titulo: 'Ingresar' },
      component: () => import('@/modules/autenticacion/views/LoginView.vue'),
    },
    {
      path: '/cambiar-contrasena',
      name: 'cambiar-contrasena',
      meta: { titulo: 'Cambiar contraseña', requiresAuth: true },
      component: () => import('@/modules/autenticacion/views/CambiarPasswordView.vue'),
    },
    {
      path: '/',
      redirect: '/cartera',
    },
    {
      path: '/',
      component: () => import('@/shared/layouts/MainLayout.vue'),
      meta: { requiresAuth: true }, // los hijos heredan esto
      children: [
        {
          path: 'cancelaciones',
          name: 'cancelaciones',
          meta: { titulo: 'Cobros y cancelaciones', requiereCartera: true },
          component: () => import('@/modules/cancelaciones/views/CancelacionesView.vue'),
        },
        {
          path: 'convenios',
          name: 'convenios',
          meta: { titulo: 'Convenios', requiereCartera: true },
          component: () => import('@/modules/convenios/views/ConveniosView.vue'),
        },
        {
          path: 'reportes',
          name: 'reportes',
          meta: { requiereCartera: true },
          redirect: { name: 'reporte-deuda' },
          component: SeccionLayout,
          props: {
            etiqueta: 'Secciones de reportes',
            subsecciones: [
              { nombre: 'reporte-deuda', etiqueta: 'Deuda' },
              { nombre: 'reporte-gestiones', etiqueta: 'Gestiones' },
              { nombre: 'seguimiento-cuentas', etiqueta: 'Seguimiento de cuentas' },
            ],
          },
          children: [
            {
              path: 'deuda',
              name: 'reporte-deuda',
              meta: { titulo: 'Reporte de deuda' },
              component: () => import('@/modules/reportes/views/ReportesView.vue'),
            },
            {
              path: 'gestiones',
              name: 'reporte-gestiones',
              meta: { titulo: 'Reporte de gestiones' },
              component: () => import('@/modules/reportes/views/ReporteGestionesView.vue'),
            },
            {
              path: 'seguimiento',
              name: 'seguimiento-cuentas',
              meta: { titulo: 'Seguimiento de cuentas' },
              component: () => import('@/modules/comparacion/views/ComparacionCarteraView.vue'),
            },
          ],
        },
        {
          path: 'administracion',
          name: 'administracion',
          meta: { requiereAdministrador: true },
          redirect: { name: 'administracion-sincronizacion' },
          component: SeccionLayout,
          props: {
            etiqueta: 'Secciones de administración',
            subsecciones: [
              { nombre: 'administracion-sincronizacion', etiqueta: 'Sincronización' },
              { nombre: 'administracion-reglas', etiqueta: 'Reglas de cobranza' },
              { nombre: 'administracion-tributos', etiqueta: 'Tributos' },
              { nombre: 'administracion-usuarios', etiqueta: 'Usuarios' },
            ],
          },
          children: [
            {
              path: 'sincronizacion',
              name: 'administracion-sincronizacion',
              meta: { titulo: 'Sincronización' },
              component: AdministracionView,
              props: { seccion: 'sincronizacion' },
            },
            {
              path: 'reglas',
              name: 'administracion-reglas',
              meta: { titulo: 'Reglas de cobranza' },
              component: AdministracionView,
              props: { seccion: 'reglas' },
            },
            {
              path: 'tributos',
              name: 'administracion-tributos',
              meta: { titulo: 'Tributos' },
              component: AdministracionView,
              props: { seccion: 'tributos' },
            },
            {
              path: 'usuarios',
              name: 'administracion-usuarios',
              meta: { titulo: 'Usuarios' },
              component: AdministracionView,
              props: { seccion: 'usuarios' },
            },
          ],
        },
        // Direcciones anteriores: siguen funcionando y conservan los parámetros (?cm=…&origen=…)
        { path: 'comparar-cartera', redirect: { name: 'seguimiento-cuentas' } },
        { path: 'configuracion', redirect: { name: 'administracion' } },
        {
          path: 'cartera',
          meta: { titulo: 'Cartera', requiereCartera: true },
          component: CarteraView,
        },
        {
          path: 'contribuyentes/:contribuyenteId',
          name: 'contribuyente-detail',
          meta: { titulo: 'Ficha del contribuyente', requiereCartera: true },
          component: () => import('@/modules/contribuyentes/views/ContribuyenteDetalleView.vue'),
        },
        {
          // Cualquier dirección que no coincide con las anteriores (va al final a propósito)
          path: ':pathMatch(.*)*',
          name: 'no-encontrada',
          meta: { titulo: 'Página no encontrada' },
          component: () => import('@/shared/views/NoEncontradaView.vue'),
        },
      ],
    },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()

  if (to.meta.requiresAuth && auth.isAuthenticated) {
    try {
      await auth.actualizarSesion()
    } catch {
      // La API valida los permisos; un fallo de red no borra la sesion local.
      if (!localStorage.getItem('token')) auth.logout()
    }
  }
  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login' }
  }
  if (auth.isAuthenticated && auth.requiereCambioPassword && to.name !== 'cambiar-contrasena') {
    return { name: 'cambiar-contrasena' }
  }
  if (to.meta.requiereAdministrador && !auth.puedeConfigurar) {
    return { path: '/cartera' }
  }
  if (to.meta.requiereCartera && auth.isAuthenticated && !auth.puedeVerCartera) {
    auth.logout()
    return { name: 'login' }
  }
  if (to.name === 'login' && auth.isAuthenticated) {
    return { path: auth.inicio }
  }
})

// La Cartera sincroniza búsqueda, filtros y página en la URL (con replace, que también pasa
// por acá); se guarda la última para que «Volver» desde la ficha la restaure.
router.afterEach((to) => {
  if (to.path === '/cartera') recordarRutaCartera(to.fullPath)
  // Título de la pestaña del navegador: uno por pantalla
  const titulo = to.meta.titulo as string | undefined
  document.title = titulo
    ? `${titulo} · Gestión de Morosidad`
    : 'Gestión de Morosidad · Intendencia de San José'
})

export default router
