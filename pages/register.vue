<script setup lang="ts">
definePageMeta({ layout: 'blank' })
useHead({ title: 'Acesso por convite' })
</script>

<template>
  <main
    class="d-flex align-center justify-center pa-4"
    style="min-block-size: 100vh;"
    aria-labelledby="invite-title"
  >
    <VCard
      max-width="520"
      width="100%"
      class="public-access-card pa-6"
    >
      <VCardTitle
        id="invite-title"
        tag="h1"
        class="text-h4 text-wrap"
      >
        Acesso por convite
      </VCardTitle>
      <VCardText class="pt-4">
        <VAlert
          type="info"
          variant="tonal"
          :icon="false"
          class="public-info-alert mb-6"
          text="Para proteger os dados financeiros das empresas, novos usuários são cadastrados somente por um administrador."
        />
        Solicite ao administrador da sua empresa um convite para o seu e-mail. O link recebido permitirá definir sua senha e ativará apenas o perfil autorizado.
      </VCardText>
      <VCardActions>
        <VBtn
          to="/login"
          block
          color="primary"
        >
          Voltar para o login
        </VBtn>
      </VCardActions>
    </VCard>
  </main>
</template>

<style lang="scss" scoped>
@media (max-width: 359.98px) {
  .public-access-card {
    padding: 1.25rem !important;
  }

  .public-access-card :deep(.v-card-title) {
    font-size: 1.5rem !important;
    line-height: 1.75rem !important;
    overflow-wrap: normal;
    word-break: normal;
  }

  .public-info-alert {
    padding: 1rem !important;
  }
}
</style>
