<script setup lang="ts">
defineProps<{ visible: boolean }>()
</script>

<template>
  <VOverlay
    :model-value="visible"
    persistent
    class="app-data-loading align-center justify-center"
    scrim="rgba(255, 255, 255, 0.72)"
  >
    <VCard
      width="min(30rem, calc(100vw - 2rem))"
      class="pa-5"
      role="status"
      aria-live="polite"
      aria-label="Carregando dados da empresa"
    >
      <div class="d-flex align-center gap-3 mb-4">
        <VProgressCircular
          indeterminate
          size="28"
          width="3"
        />
        <div>
          <div class="text-subtitle-1 font-weight-medium">
            Preparando sua visão financeira
          </div>
          <div class="text-body-2 text-medium-emphasis">
            Carregando os dados da empresa selecionada.
          </div>
        </div>
      </div>
      <VSkeletonLoader type="heading, list-item-two-line, list-item-two-line" />
    </VCard>
  </VOverlay>
</template>

<style lang="scss" scoped>
.app-data-loading :deep(.v-overlay__content) {
  max-inline-size: calc(100vw - 2rem);
}
</style>
