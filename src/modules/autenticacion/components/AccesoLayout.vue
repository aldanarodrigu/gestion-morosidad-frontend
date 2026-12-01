<script setup lang="ts">
/** Pantallas fuera del sistema (ingreso y cambio de contraseña): identidad y un formulario. */
</script>

<template>
  <main class="acceso">
    <div class="contenedor">
      <header class="marca">
        <img
          src="@/assets/images/logo-intendencia.png"
          alt="Escudo de la Intendencia de San José"
        />
        <div>
          <p class="sistema">Gestión de Morosidad</p>
          <p class="institucion">Intendencia de San José</p>
        </div>
      </header>
      <slot />
      <p class="pie ayuda">Acceso exclusivo para personal autorizado</p>
    </div>
  </main>
</template>

<style scoped>
.acceso {
  display: grid;
  min-height: 100vh;
  min-height: 100dvh;
  place-items: center;
  padding: var(--espacio-24) var(--espacio-16);
  border-top: 4px solid var(--color-primary);
  background: var(--color-background);
}
.contenedor {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--espacio-16);
  width: min(100%, 400px);
}
.marca {
  display: flex;
  align-items: center;
  gap: var(--espacio-12);
}
.marca img {
  width: auto;
  height: 64px;
}
.sistema {
  font-size: var(--texto-titulo);
  font-weight: 600;
  line-height: 1.3;
}
.institucion {
  color: var(--color-text-secondary);
}
.pie {
  text-align: center;
}
</style>
