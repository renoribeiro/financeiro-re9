<script setup lang="ts">
import { useFinanceStore } from '@/stores/finance'
import type { Development } from '@/types/finance'
import { createDevelopmentDraft } from '@/utils/developmentDefaults'

const props = defineProps<{
  development?: Development | null
}>()

const emit = defineEmits<{
  saved: [development: Development]
}>()

const open = defineModel<boolean>({ default: false })

const finance = useFinanceStore()
const formRef = ref()
const editing = ref<Partial<Development>>(createDevelopmentDraft())
const saving = ref(false)
const formError = ref('')
const guard = useDiscardGuard(() => editing.value)

const typeOptions = Object.entries(developmentTypeLabels).map(([value, title]) => ({ title, value }))

function brokerRateRule(value: unknown) {
  const brokerRate = Number(value)
  const commissionRate = Number(editing.value.commissionPercentage)

  if (!Number.isFinite(brokerRate) || !Number.isFinite(commissionRate))
    return true

  return brokerRate <= commissionRate
    || 'O repasse do corretor não pode exceder a comissão total sobre a venda.'
}

const commissionHint = computed(() => {
  if (editing.value.type === 'launch') {
    return 'Lançamento: a construtora paga a comissão integral à imobiliária, '
      + 'e o percentual do corretor é calculado diretamente sobre o valor da venda '
      + '(gera conta a receber da construtora + conta a pagar de repasse).'
  }

  return 'Avulso: a imobiliária recebe a comissão (do comprador ou consolidada) '
    + 'e o percentual do corretor é calculado diretamente sobre o valor da venda.'
})

function resetForm() {
  editing.value = createDevelopmentDraft(props.development)
  formError.value = ''
  guard.arm()
  nextTick(() => formRef.value?.resetValidation())
}

watch(open, value => {
  if (value)
    resetForm()
})

watch(() => props.development, () => {
  if (open.value)
    resetForm()
})

function close() {
  if (!saving.value)
    guard.requestClose(() => { open.value = false })
}

async function save() {
  if (saving.value)
    return
  const { valid } = await formRef.value.validate()
  if (!valid)
    return

  saving.value = true
  formError.value = ''
  try {
    const saved = await finance.saveDevelopment(editing.value)
    if (!saved)
      throw new Error('Seu perfil não permite cadastrar empreendimentos.')

    emit('saved', saved)
    open.value = false
  }
  catch (error) {
    formError.value = (error as Error).message
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <VDialog
    v-model="open"
    max-width="640"
    persistent
  >
    <VCard>
      <VCardItem>
        <VCardTitle>{{ editing.id ? 'Editar empreendimento' : 'Novo empreendimento' }}</VCardTitle>
      </VCardItem>

      <VCardText>
        <DialogCompanyContext class="mb-4" />
        <VForm
          ref="formRef"
          @submit.prevent="save"
        >
          <VAlert
            v-if="formError"
            type="error"
            variant="tonal"
            density="compact"
            class="mb-4"
            role="alert"
            :text="formError"
          />

          <VRow>
            <VCol
              cols="12"
              md="6"
            >
              <VTextField
                v-model="editing.name"
                label="Nome do empreendimento *"
                :rules="[requiredRule]"
              />
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VTextField
                v-model="editing.developer"
                label="Construtora / Incorporadora *"
                :rules="[requiredRule]"
              />
            </VCol>
            <VCol cols="12">
              <VTextField
                v-model="editing.address"
                label="Endereço"
              />
            </VCol>
            <VCol
              cols="12"
              md="6"
            >
              <VSelect
                v-model="editing.type"
                label="Tipo *"
                :items="typeOptions"
                :rules="[requiredRule]"
              />
            </VCol>
            <VCol
              cols="12"
              md="3"
            >
              <VTextField
                v-model.number="editing.commissionPercentage"
                label="% construtora paga *"
                type="number"
                min="0"
                max="100"
                suffix="%"
                :rules="[requiredRule, percentRule]"
                @wheel="blurOnWheel"
              />
            </VCol>
            <VCol
              cols="12"
              md="3"
            >
              <VTextField
                v-model.number="editing.brokerSplitPercentage"
                label="% corretor sobre a venda *"
                type="number"
                min="0"
                max="100"
                suffix="%"
                :rules="[requiredRule, percentRule, brokerRateRule]"
                @wheel="blurOnWheel"
              />
            </VCol>
            <VCol cols="12">
              <VAlert
                type="info"
                variant="tonal"
                density="compact"
              >
                {{ commissionHint }}
              </VAlert>
            </VCol>
            <VCol cols="12">
              <VTextarea
                v-model="editing.notes"
                label="Observações"
                rows="2"
              />
            </VCol>
          </VRow>
        </VForm>
      </VCardText>

      <VCardText class="d-flex justify-end gap-3 pt-0">
        <VBtn
          variant="tonal"
          color="secondary"
          :disabled="saving"
          @click="close"
        >
          Cancelar
        </VBtn>
        <VBtn
          :loading="saving"
          :disabled="saving"
          @click="save"
        >
          Salvar
        </VBtn>
      </VCardText>

      <ConfirmDialog
        v-model="guard.prompt.value"
        v-bind="guard.dialogProps"
        :action="guard.discard"
      />
    </VCard>
  </VDialog>
</template>
