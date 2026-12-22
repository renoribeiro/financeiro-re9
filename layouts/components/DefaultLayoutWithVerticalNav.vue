<script lang="ts" setup>
import NavItems from '@/layouts/components/NavItems.vue'
import logo from '@images/logo.svg?raw'
import VerticalNavLayout from '@layouts/components/VerticalNavLayout.vue'

// Components
import Footer from '@/layouts/components/Footer.vue'
import NavbarThemeSwitcher from '@/layouts/components/NavbarThemeSwitcher.vue'
import UserProfile from '@/layouts/components/UserProfile.vue'
import CompanySelector from '@/layouts/components/CompanySelector.vue'
import NavbarNotifications from '@/layouts/components/NavbarNotifications.vue'
import CashBalanceBadge from '@/layouts/components/CashBalanceBadge.vue'
import QuickAddMenu from '@/layouts/components/QuickAddMenu.vue'
import { useAppStore } from '@/stores/app'

const app = useAppStore()
</script>

<template>
  <VerticalNavLayout>
    <!-- 👉 navbar -->
    <template #navbar="{ toggleVerticalOverlayNavActive }">
      <!-- 👉 Faixa com a cor da empresa ativa (contexto multiempresa sempre visível) -->
      <div
        class="company-context-stripe"
        :class="`bg-${app.currentCompany.logoColor}`"
        aria-hidden="true"
      />
      <div class="mobile-navbar d-flex h-100 align-center">
        <!-- 👉 Vertical nav toggle in overlay mode -->
        <IconBtn
          class="ms-n3 d-lg-none"
          aria-label="Abrir menu de navegação"
          @click="toggleVerticalOverlayNavActive(true)"
        >
          <VIcon icon="ri-menu-line" />
        </IconBtn>

        <!-- 👉 Seletor de empresa (multi-tenant) -->
        <CompanySelector />

        <!-- 👉 Saldo em caixa — visível para a gestão (não para o corretor) -->
        <CashBalanceBadge
          v-if="!app.isBroker"
          class="ms-4 d-none d-sm-flex"
        />

        <!-- 👉 Botão global de adicionar (atalhos rápidos) -->
        <QuickAddMenu
          v-if="app.canManageFinance"
          class="mobile-navbar__quick-add ms-3"
        />

        <VSpacer />

        <NavbarNotifications class="me-1" />

        <NavbarThemeSwitcher class="mobile-navbar__theme d-none d-sm-flex me-2" />

        <UserProfile />
      </div>
    </template>

    <template #vertical-nav-header="{ toggleIsOverlayNavActive }">
      <NuxtLink
        to="/"
        class="app-logo app-title-wrapper"
      >
        <!-- eslint-disable vue/no-v-html -->
        <div
          class="d-flex"
          v-html="logo"
        />
        <!-- eslint-enable -->

        <span class="font-weight-medium leading-normal text-xl text-uppercase">
          RE9 Finanças
        </span>
      </NuxtLink>

      <IconBtn
        class="d-block d-lg-none"
        aria-label="Fechar menu de navegação"
        @click="toggleIsOverlayNavActive(false)"
      >
        <VIcon icon="ri-close-line" />
      </IconBtn>
    </template>

    <template #vertical-nav-content>
      <NavItems />
    </template>

    <!-- 👉 Pages -->
    <slot />

    <!-- 👉 Footer -->
    <template #footer>
      <Footer />
    </template>
  </VerticalNavLayout>
</template>

<style lang="scss" scoped>
.company-context-stripe {
  position: absolute;
  z-index: 1;
  block-size: 3px;
  inset-block-start: 0;
  inset-inline: 0;
  pointer-events: none;
}

.meta-key {
  border: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 6px;
  block-size: 1.5625rem;
  line-height: 1.3125rem;
  padding-block: 0.125rem;
  padding-inline: 0.25rem;
}

.app-logo {
  display: flex;
  align-items: center;
  column-gap: 0.75rem;

  .app-logo-title {
    font-size: 1.25rem;
    font-weight: 500;
    line-height: 1.75rem;
    text-transform: uppercase;
  }
}

@media (max-width: 599.98px) {
  .mobile-navbar {
    gap: 0.125rem;
    inline-size: 100%;
  }

  .mobile-navbar :deep(.v-btn--icon) {
    margin-inline: 0 !important;
  }

  .mobile-navbar__quick-add {
    margin-inline-start: 0 !important;
  }

  .mobile-navbar__theme {
    margin-inline-end: 0 !important;
  }
}

@media (max-width: 374.98px) {
  // Em telas extremamente estreitas, preservamos contexto de empresa,
  // notificações e perfil. A inclusão continua disponível nas próprias páginas.
  .mobile-navbar__quick-add {
    display: none;
  }
}
</style>
