<script setup lang="ts">
import { useFinanceStore } from '@/stores/finance'
import { useAppStore } from '@/stores/app'
import { currentMonthKey, inMonth } from '@/utils/dateFilter'
import type { Payable } from '@/types/finance'
import { INSTALLMENT_MAX, INSTALLMENT_MIN, buildInstallmentPlan, installmentCountError } from '@/utils/installments'
import type { InstallmentValueMode } from '@/utils/installments'

const finance = useFinanceStore()
const app = useAppStore()

useHead({ title: 'Contas a Pagar' })

const search = ref('')
const statusFilter = ref<string>('all')
const costCenterFilter = ref<string | null>(null)
const monthFilter = ref(currentMonthKey())

const dueDates = computed(() => finance.companyPayables.map(p => p.dueDate))

const beneficiaryName = (payable: Payable) => payable.supplierId
  ? finance.supplierName(payable.supplierId)
  : finance.employeeName(payable.employeeId)

const filtered = computed(() => finance.companyPayables.filter(p => {
  const text = `${p.description} ${beneficiaryName(p)}`.toLowerCase()
  const okSearch = !search.value || text.includes(search.value.toLowerCase())

  const okStatus = statusFilter.value === 'all'
    || (statusFilter.value === 'overdue' ? isPayablePending(p) && daysUntil(p.dueDate) < 0 : p.status === statusFilter.value)

  const okCC = !costCenterFilter.value || p.costCenterId === costCenterFilter.value
  const okMonth = inMonth(p.dueDate, monthFilter.value)

  return okSearch && okStatus && okCC && okMonth
}).sort((a, b) => a.dueDate.localeCompare(b.dueDate)))

// O saldo principal representa toda obrigação ainda pendente. Contas vencidas
// também fazem parte desse total; o card "Vencidas" é apenas um recorte de alerta.
const outstandingPayables = computed(() => finance.companyPayables.filter(isPayablePending))
const overdue = computed(() => finance.companyPayables.filter(p => isPayablePending(p) && daysUntil(p.dueDate) < 0))

// "Total cadastrado" desconsidera cancelados (não representam obrigação real)
const registered = computed(() => finance.companyPayables.filter(p => p.status !== 'cancelled'))
const sum = (arr: Payable[]) => arr.reduce((s, p) => s + p.amount, 0)

const paidThisMonth = computed(() => {
  const ms = new Date()

  ms.setDate(1)
  ms.setHours(0, 0, 0, 0)

  return finance.companyTransactions.filter(t => t.type === 'expense' && new Date(t.date) >= ms)
})

const paidThisMonthTotal = computed(() => paidThisMonth.value.reduce((sumValue, transaction) => sumValue + transactionExpense(transaction), 0))

const headers = [
  { title: 'Descrição', key: 'description' },
  { title: 'Pago a', key: 'beneficiary', sortable: false },
  { title: 'Categoria', key: 'categoryId' },
  { title: 'Centro de custo', key: 'costCenterId' },
  { title: 'Vencimento', key: 'dueDate' },
  { title: 'Valor', key: 'amount', align: 'end' as const },
  { title: 'Status', key: 'status' },
  { title: '', key: 'actions', sortable: false, align: 'end' as const },
]

const statusItems = [
  { title: 'Todos', value: 'all' },
  { title: 'Em aberto', value: 'open' },
  { title: 'Parcial', value: 'partial' },
  { title: 'Vencido', value: 'overdue' },
  { title: 'Pago', value: 'paid' },
  { title: 'Cancelado', value: 'cancelled' },
]

const categoryOptions = computed(() => finance.companyChartAccounts.filter(a => a.type === 'expense' && a.parentId).map(a => ({ title: `${a.code} · ${a.name}`, value: a.id })))
const costCenterOptions = computed(() => finance.companyCostCenters.map(c => ({ title: c.name, value: c.id })))
const supplierOptions = computed(() => finance.companySuppliers.filter(s => s.isActive).map(s => ({ title: s.tradeName || s.legalName, value: s.id })))
const employeeOptions = computed(() => finance.companyEmployees.map(e => ({ title: e.fullName, value: e.id })))
const recurrenceOptions = Object.entries(recurrenceLabels).map(([value, title]) => ({ title, value }))

const attachmentHref = (value?: string) => {
  if (!value || value.startsWith('http') || value.startsWith('/'))
    return value

  return `/api/storage/legacy/download?companyId=${encodeURIComponent(app.currentCompanyId)}&path=${encodeURIComponent(value)}`
}

// 👉 Dialog form
const dialog = ref(false)
const formRef = ref()
const payableAttachment = ref<{ upload: (entityId: string) => Promise<string | undefined>; hasPendingFile: () => boolean }>()
const editing = ref<Partial<Payable>>({})
const proofLink = ref('')
const attachmentReference = ref('')
const originalPaidAmount = ref(0)
const paymentSituation = ref<'paid' | 'unpaid'>('unpaid')
const reopenReason = ref('')
const beneficiaryKind = ref<'supplier' | 'employee'>('supplier')
const installmentMode = ref(false)
const installmentCount = ref(3)

// O valor digitado é o total ou o de cada parcela? Sem opção pré-marcada:
// a pessoa precisa escolher (antes o sistema repetia o valor em cada parcela).
const installmentValueMode = ref<InstallmentValueMode | null>(null)
const installmentCountRule = (v: unknown) => installmentCountError(v) || true
const installmentModeRule = (v: unknown) => Boolean(v) || 'Escolha se o valor é o total ou o de cada parcela.'

const installmentPlan = computed(() => {
  if (!installmentMode.value || !installmentValueMode.value)
    return null
  try {
    return buildInstallmentPlan(Number(editing.value.amount), installmentValueMode.value, Number(installmentCount.value), editing.value.dueDate ?? '')
  }
  catch {
    return null
  }
})

const installmentPlanTotal = computed(() => (installmentPlan.value ?? []).reduce((acc, l) => acc + Math.round(l.amount * 100), 0) / 100)
const saving = ref(false)
const actionLoading = ref(false)
const snackbar = ref(false)
const snackbarText = ref('')
const snackbarColor = ref<'success' | 'error' | 'primary'>('success')

// Erros mostrados dentro dos diálogos abertos (além do aviso no canto da tela)
const formError = ref('')
const payError = ref('')

function showMessage(text: string, color: 'success' | 'error' | 'primary' = 'success') {
  snackbarText.value = text
  snackbarColor.value = color
  snackbar.value = true
}

function showFormError(text: string) {
  formError.value = text
  showMessage(text, 'error')
}

// Pergunta "Descartar alterações?" ao fechar o formulário com algo digitado
const guard = useDiscardGuard(() => ({
  editing: editing.value,
  proofLink: proofLink.value,
  attachmentReference: attachmentReference.value,
  paymentSituation: paymentSituation.value,
  reopenReason: reopenReason.value,
  beneficiaryKind: beneficiaryKind.value,
  installmentMode: installmentMode.value,
  installmentCount: installmentCount.value,
  installmentValueMode: installmentValueMode.value,
  pendingFile: payableAttachment.value?.hasPendingFile() ?? false,
}))

function closeForm() {
  if (saving.value)
    return
  guard.requestClose(() => {
    dialog.value = false
  })
}

function openNew() {
  editing.value = { recurrence: 'once', dueDate: todayISO(), status: 'open', amount: undefined }
  proofLink.value = ''
  attachmentReference.value = ''
  originalPaidAmount.value = 0
  paymentSituation.value = 'unpaid'
  reopenReason.value = ''
  beneficiaryKind.value = 'supplier'
  installmentMode.value = false
  installmentCount.value = 3
  installmentValueMode.value = null
  formError.value = ''
  guard.arm()
  dialog.value = true
}
function openEdit(p: Payable) {
  editing.value = structuredClone(toRaw(p))
  proofLink.value = p.proofUrl?.startsWith('http') ? p.proofUrl : ''
  attachmentReference.value = p.proofUrl?.startsWith('http') ? '' : (p.proofUrl || '')
  originalPaidAmount.value = p.paidAmount ?? 0
  paymentSituation.value = originalPaidAmount.value > 0 ? 'paid' : 'unpaid'
  reopenReason.value = ''

  // "overdue" é um status DERIVADO (nunca persistido) — não gravar de volta
  if (editing.value.status === 'overdue')
    editing.value.status = 'open'
  beneficiaryKind.value = p.employeeId ? 'employee' : 'supplier'
  installmentMode.value = false
  formError.value = ''
  guard.arm()
  dialog.value = true
}
async function save() {
  // Bloqueia o duplo clique (inclusive durante a validação do formulário)
  if (saving.value)
    return

  const shouldReopen = Boolean(editing.value.id)
    && originalPaidAmount.value > 0
    && paymentSituation.value === 'unpaid'

  formError.value = ''
  if (shouldReopen && !reopenReason.value.trim()) {
    showFormError('Informe o motivo para marcar a conta como não paga.')

    return
  }
  saving.value = true

  const { valid } = await formRef.value.validate()
  if (!valid) {
    saving.value = false

    return
  }
  const data = { ...editing.value }

  data.proofUrl = proofLink.value || attachmentReference.value || undefined
  if (beneficiaryKind.value === 'supplier')
    data.employeeId = undefined
  else
    data.supplierId = undefined

  let accountWasSaved = false
  try {
    if (!data.id && installmentMode.value) {
      if (payableAttachment.value?.hasPendingFile())
        throw new Error('Para anexar um arquivo diretamente, cadastre a conta sem parcelamento e depois edite cada parcela.')
      if (!installmentValueMode.value)
        throw new Error('Escolha se o valor é o total ou o de cada parcela.')

      // Recalcula aqui (não usa a prévia em cache) com os mesmos dados exibidos.
      const plan = buildInstallmentPlan(Number(data.amount), installmentValueMode.value, Number(installmentCount.value), data.dueDate ?? '')

      await finance.createInstallmentPayable(data, plan)
    }
    else {
      const saved = await finance.savePayable(data)
      if (!saved)
        throw new Error('Não foi possível salvar a conta.')
      accountWasSaved = true

      // Persist the ID before uploading so a retry updates instead of duplicating.
      editing.value = structuredClone(toRaw(saved))
      if (payableAttachment.value?.hasPendingFile()) {
        const reference = await payableAttachment.value.upload(saved.id)
        if (reference) {
          attachmentReference.value = reference
          await finance.savePayable({ ...saved, proofUrl: reference })
        }
      }
      if (shouldReopen) {
        const reopened = await finance.reopenPayable(saved.id, reopenReason.value.trim())
        if (!reopened)
          throw new Error('Não foi possível reabrir o pagamento.')
        editing.value = structuredClone(toRaw(reopened))
        originalPaidAmount.value = 0
      }
    }
    dialog.value = false
    showMessage(shouldReopen
      ? 'Conta atualizada, pagamento estornado e saldo do caixa recalculado.'
      : data.id ? 'Conta atualizada com sucesso.' : 'Conta cadastrada com sucesso.')
  }
  catch (error) {
    const detail = error instanceof Error ? error.message : 'Não foi possível concluir a operação.'
    const attachmentFailed = accountWasSaved && payableAttachment.value?.hasPendingFile()

    const message = accountWasSaved && shouldReopen
      ? `Os dados da conta foram salvos, mas não foi possível estornar o pagamento: ${detail}`
      : attachmentFailed ? `A conta foi salva, mas o anexo falhou: ${detail}` : detail

    showFormError(message)
  }
  finally {
    saving.value = false
  }
}

// 👉 Pagar
const payDialog = ref(false)
const payTarget = ref<Payable | null>(null)
const payAmount = ref<number>(0)
const payProof = ref('')

// Chave estável por diálogo (como em Contas a Receber): se a rede cair depois
// de o pagamento ser gravado, repetir o clique não paga duas vezes.
const payRequestId = ref('')
function openPay(p: Payable) {
  payTarget.value = p
  payAmount.value = payableOutstanding(p)
  payProof.value = ''
  payRequestId.value = crypto.randomUUID()
  payError.value = ''
  payDialog.value = true
}
async function doPay() {
  if (!payTarget.value || actionLoading.value)
    return
  actionLoading.value = true
  payError.value = ''
  try {
    await finance.payPayable(payTarget.value.id, {
      amount: payAmount.value,
      proofUrl: payProof.value || undefined,
      requestId: payRequestId.value,
    })
    payDialog.value = false
    showMessage('Pagamento registrado com sucesso.')
  }
  catch (error) {
    payError.value = error instanceof Error ? error.message : 'Não foi possível registrar o pagamento.'
    showMessage(payError.value, 'error')
  }
  finally {
    actionLoading.value = false
  }
}

// 👉 Cancelar
// As ações abaixo são executadas pelo ConfirmDialog (:action): em caso de falha
// elas lançam o erro, que aparece dentro do diálogo; ele só fecha no sucesso.
const cancelDialog = ref(false)
const cancelTarget = ref<Payable | null>(null)
function askCancel(p: Payable) {
  cancelTarget.value = p
  cancelDialog.value = true
}
async function doCancel() {
  if (!cancelTarget.value)
    throw new Error('Nenhuma conta selecionada para cancelar.')
  await finance.cancelPayable(cancelTarget.value.id)
  showMessage('Conta cancelada com sucesso.')
}

// 👉 Exclusão permanente
// Espelha a trava do servidor (trigger private.guard_financial_account_delete,
// versão mais recente em supabase/migrations/20260809204545_commercial_crud_and_point_in_time_history.sql).
// Só bloqueia quando a tela tem certeza de que o servidor recusaria; o que a
// tela não enxerga continua barrado pelo servidor, com o erro dentro do diálogo.
const payableIdsWithHistory = computed(() => new Set([
  ...finance.settlements.map(s => s.payableId),
  ...finance.transactions.map(t => t.payableId),
].filter(Boolean)))

const payableIdsWithCommission = computed(() => new Set(finance.commissionSplits.map(s => s.payableId).filter(Boolean)))
const payableIdsWithInstallments = computed(() => new Set(finance.payables.map(p => p.parentPayableId).filter(Boolean)))

function deleteBlockReason(p: Payable): string {
  if ((p.paidAmount ?? 0) > 0 || p.status === 'partial' || p.status === 'paid')
    return 'Conta com pagamento registrado não pode ser excluída. Para desfazer o pagamento, edite a conta e marque “Não pago”.'
  if (payableIdsWithHistory.value.has(p.id))
    return 'Conta com histórico de pagamento (mesmo estornado) não pode ser excluída. Use “Cancelar conta”.'
  if (payableIdsWithCommission.value.has(p.id))
    return 'Conta vinculada a comissão não pode ser excluída.'
  if (payableIdsWithInstallments.value.has(p.id))
    return 'Conta com parcelas vinculadas não pode ser excluída individualmente.'

  return ''
}

const deleteDialog = ref(false)
const deleteTarget = ref<Payable | null>(null)
function askDelete(p: Payable) {
  if (deleteBlockReason(p))
    return
  deleteTarget.value = p
  deleteDialog.value = true
}
async function doDelete() {
  if (!deleteTarget.value)
    throw new Error('Nenhuma conta selecionada para excluir.')
  await finance.deletePayable(deleteTarget.value.id)
  showMessage('Conta excluída permanentemente.')
}

// 👉 Recorrências
async function runRecurrences() {
  try {
    const n = await finance.generateRecurrences()

    showMessage(n > 0
      ? `${n} lançamento(s) recorrente(s) gerado(s).`
      : 'Nenhuma recorrência pendente.', 'primary')
  }
  catch (error) {
    showMessage(error instanceof Error ? error.message : 'Não foi possível gerar as recorrências.', 'error')
  }
}
</script>

<template>
  <div>
    <AppPageHeader
      title="Contas a Pagar"
      subtitle="Gestão de pagamentos, recorrências e parcelas"
      icon="ri-arrow-up-circle-line"
    >
      <template #actions>
        <VBtn
          v-if="app.canManageFinance"
          variant="tonal"
          prepend-icon="ri-refresh-line"
          @click="runRecurrences"
        >
          Gerar recorrências
        </VBtn>
        <VBtn
          v-if="app.canManageFinance"
          prepend-icon="ri-add-line"
          @click="openNew"
        >
          Nova conta
        </VBtn>
      </template>
    </AppPageHeader>

    <VSnackbar
      v-model="snackbar"
      :timeout="3000"
      location="top end"
      :color="snackbarColor"
    >
      {{ snackbarText }}
    </VSnackbar>

    <VRow class="match-height mb-1">
      <VCol
        cols="12"
        sm="6"
        lg="3"
      >
        <KpiCard
          title="Saldo total a pagar"
          :value="formatBRL(totalPayableOutstanding(outstandingPayables))"
          icon="ri-time-line"
          color="info"
          :subtitle="`${outstandingPayables.length} conta(s)`"
        />
      </VCol>
      <VCol
        cols="12"
        sm="6"
        lg="3"
      >
        <KpiCard
          title="Vencidas"
          :value="formatBRL(totalPayableOutstanding(overdue))"
          icon="ri-alarm-warning-line"
          color="error"
          :subtitle="`${overdue.length} conta(s)`"
        />
      </VCol>
      <VCol
        cols="12"
        sm="6"
        lg="3"
      >
        <KpiCard
          title="Pago no mês"
          :value="formatBRL(paidThisMonthTotal)"
          icon="ri-checkbox-circle-line"
          color="success"
          :subtitle="`${paidThisMonth.length} pagamento(s)`"
        />
      </VCol>
      <VCol
        cols="12"
        sm="6"
        lg="3"
      >
        <KpiCard
          title="Total cadastrado"
          :value="formatBRL(sum(registered))"
          icon="ri-stack-line"
          color="primary"
          :subtitle="`${registered.length} lançamento(s)`"
        />
      </VCol>
    </VRow>

    <VCard>
      <VCardText class="d-flex flex-wrap gap-4 align-center">
        <VTextField
          v-model="search"
          aria-label="Buscar descrição ou beneficiário"
          placeholder="Buscar descrição/beneficiário"
          prepend-inner-icon="ri-search-line"
          density="compact"
          style="max-inline-size: 280px;"
          clearable
        />
        <VSelect
          v-model="statusFilter"
          :items="statusItems"
          density="compact"
          label="Status"
          style="max-inline-size: 180px;"
        />
        <VSelect
          v-model="costCenterFilter"
          :items="costCenterOptions"
          density="compact"
          label="Centro de custo"
          style="max-inline-size: 240px;"
          clearable
        />
        <MonthFilter
          v-model="monthFilter"
          :dates="dueDates"
        />
      </VCardText>
      <VDivider />

      <VDataTable
        :headers="headers"
        :items="filtered"
        :items-per-page="10"
        item-value="id"
        class="text-no-wrap"
      >
        <template #item.description="{ item }">
          <div class="py-2">
            <div class="font-weight-medium">
              {{ item.description }}
            </div>
            <div
              v-if="item.totalInstallments || item.recurrence !== 'once'"
              class="text-caption text-disabled"
            >
              <template v-if="item.totalInstallments">
                Parcela {{ item.installmentNumber }}/{{ item.totalInstallments }}
              </template>
              <template v-else-if="item.recurrence !== 'once'">
                {{ recurrenceLabels[item.recurrence] }}
              </template>
            </div>
          </div>
        </template>
        <template #item.beneficiary="{ item }">
          {{ beneficiaryName(item) }}
        </template>
        <template #item.categoryId="{ item }">
          {{ finance.accountName(item.categoryId) }}
        </template>
        <template #item.costCenterId="{ item }">
          {{ finance.costCenterName(item.costCenterId) }}
        </template>
        <template #item.dueDate="{ item }">
          <div>
            {{ formatDate(item.dueDate) }}
            <div
              v-if="isPayablePending(item) && daysUntil(item.dueDate) < 0"
              class="text-caption text-error"
            >
              {{ Math.abs(daysUntil(item.dueDate)) }} dia(s) em atraso
            </div>
            <div
              v-else-if="isPayablePending(item) && daysUntil(item.dueDate) <= 7"
              class="text-caption text-warning"
            >
              vence em {{ daysUntil(item.dueDate) }} dia(s)
            </div>
          </div>
        </template>
        <template #item.amount="{ item }">
          <div class="text-end">
            <span class="font-weight-medium">{{ formatBRL(item.amount) }}</span>
            <div
              v-if="item.status === 'partial'"
              class="text-caption text-warning"
            >
              saldo {{ formatBRL(payableOutstanding(item)) }}
            </div>
          </div>
        </template>
        <template #item.status="{ item }">
          <StatusChip
            :value="item.status"
            :map="payableStatusMeta"
          />
        </template>
        <template #item.actions="{ item }">
          <div class="d-flex justify-end">
            <IconBtn
              v-if="app.canManageFinance && isPayablePending(item)"
              color="success"
              @click="openPay(item)"
            >
              <VIcon icon="ri-check-double-line" />
              <VTooltip activator="parent">
                Dar baixa
              </VTooltip>
            </IconBtn>
            <IconBtn
              v-if="item.proofUrl"
              :href="attachmentHref(item.proofUrl)"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Ver comprovante"
            >
              <VIcon icon="ri-attachment-2" />
              <VTooltip activator="parent">
                Ver comprovante
              </VTooltip>
            </IconBtn>
            <IconBtn
              v-if="app.canManageFinance"
              color="primary"
              aria-label="Editar conta"
              @click="openEdit(item)"
            >
              <VIcon icon="ri-pencil-line" />
              <VTooltip activator="parent">
                Editar conta
              </VTooltip>
            </IconBtn>
            <IconBtn
              v-if="app.canManageFinance && ['open', 'overdue'].includes(item.status)"
              color="warning"
              aria-label="Cancelar conta"
              @click="askCancel(item)"
            >
              <VIcon icon="ri-close-circle-line" />
              <VTooltip activator="parent">
                Cancelar conta
              </VTooltip>
            </IconBtn>
            <!-- O tooltip fica no <span> porque botão desabilitado não recebe o mouse -->
            <span
              v-if="app.canManageFinance"
              class="d-inline-flex"
            >
              <IconBtn
                color="error"
                :disabled="Boolean(deleteBlockReason(item))"
                :aria-label="deleteBlockReason(item) || 'Excluir conta permanentemente'"
                @click="askDelete(item)"
              >
                <VIcon icon="ri-delete-bin-line" />
              </IconBtn>
              <VTooltip
                activator="parent"
                max-width="300"
              >
                {{ deleteBlockReason(item) || 'Excluir permanentemente' }}
              </VTooltip>
            </span>
          </div>
        </template>
        <template #no-data>
          <div class="text-center py-8 text-disabled">
            Nenhuma conta encontrada
          </div>
        </template>
      </VDataTable>
    </VCard>

    <!-- Dialog cadastro -->
    <VDialog
      v-model="dialog"
      max-width="680"
      persistent
    >
      <VCard>
        <VCardItem class="account-dialog__header">
          <VCardTitle>{{ editing.id ? 'Editar conta a pagar' : 'Nova conta a pagar' }}</VCardTitle>
        </VCardItem>
        <VCardText class="account-dialog__body">
          <DialogCompanyContext class="mb-4" />
          <VAlert
            v-if="formError"
            type="error"
            variant="tonal"
            density="compact"
            role="alert"
            class="mb-4"
          >
            {{ formError }}
          </VAlert>
          <VForm
            ref="formRef"
            @submit.prevent="save"
          >
            <VRow>
              <VCol
                v-if="editing.id && originalPaidAmount > 0"
                cols="12"
                class="account-dialog__choice"
              >
                <VLabel>Situação do pagamento</VLabel>
                <VBtnToggle
                  v-model="paymentSituation"
                  class="account-dialog__choice-toggle"
                  color="primary"
                  mandatory
                  variant="outlined"
                >
                  <VBtn value="paid">
                    {{ editing.status === 'partial' ? 'Pago parcialmente' : 'Pago' }}
                  </VBtn>
                  <VBtn value="unpaid">
                    Não pago
                  </VBtn>
                </VBtnToggle>
                <VAlert
                  v-if="paymentSituation === 'unpaid'"
                  type="warning"
                  variant="tonal"
                  density="compact"
                >
                  A baixa de {{ formatBRL(originalPaidAmount) }} será estornada e o valor retornará ao saldo em aberto.
                  O histórico contábil será preservado.
                </VAlert>
                <VTextarea
                  v-if="paymentSituation === 'unpaid'"
                  v-model="reopenReason"
                  label="Motivo da reabertura *"
                  placeholder="Ex.: pagamento marcado por engano"
                  rows="2"
                  :rules="[requiredRule]"
                  validate-on="eager"
                />
              </VCol>
              <VCol
                cols="12"
                class="account-dialog__choice"
              >
                <VLabel>Tipo de beneficiário</VLabel>
                <VBtnToggle
                  v-model="beneficiaryKind"
                  class="account-dialog__choice-toggle"
                  color="primary"
                  mandatory
                  variant="outlined"
                >
                  <VBtn value="supplier">
                    Fornecedor
                  </VBtn>
                  <VBtn value="employee">
                    Colaborador
                  </VBtn>
                </VBtnToggle>
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VSelect
                  v-if="beneficiaryKind === 'supplier'"
                  v-model="editing.supplierId"
                  label="Fornecedor"
                  :items="supplierOptions"
                  clearable
                />
                <VSelect
                  v-else
                  v-model="editing.employeeId"
                  label="Colaborador"
                  :items="employeeOptions"
                  clearable
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VTextField
                  v-model="editing.description"
                  label="Descrição *"
                  :rules="[requiredRule]"
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <VTextField
                  v-model.number="editing.amount"
                  label="Valor (R$) *"
                  type="number"
                  prefix="R$"
                  :rules="[requiredRule, positiveRule]"
                  :hint="moneyHint(editing.amount)"
                  persistent-hint
                  @wheel="blurOnWheel"
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <VTextField
                  v-model="editing.dueDate"
                  label="Vencimento *"
                  type="date"
                  :rules="[requiredRule]"
                />
              </VCol>
              <VCol
                cols="12"
                md="4"
              >
                <VTextField
                  v-model="editing.competenceDate"
                  label="Competência"
                  type="date"
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VSelect
                  v-model="editing.categoryId"
                  label="Categoria"
                  :items="categoryOptions"
                  clearable
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VSelect
                  v-model="editing.costCenterId"
                  label="Centro de custo"
                  :items="costCenterOptions"
                  clearable
                />
              </VCol>
              <VCol
                v-if="!installmentMode"
                cols="12"
                md="6"
              >
                <VSelect
                  v-model="editing.recurrence"
                  label="Recorrência *"
                  :items="recurrenceOptions"
                  :rules="[requiredRule]"
                />
              </VCol>
              <VCol
                cols="12"
                md="6"
              >
                <VTextField
                  v-model="proofLink"
                  label="Link externo (opcional)"
                  placeholder="https://..."
                />
              </VCol>
              <VCol cols="12">
                <FileUpload
                  ref="payableAttachment"
                  v-model="attachmentReference"
                  entity-type="payable"
                  :entity-id="editing.id"
                  :auto-upload="false"
                  label="Anexar boleto, nota ou comprovante"
                  hint="PDF, PNG ou JPEG, até 10 MB. O provedor ativo em Configurações será utilizado."
                  persistent-hint
                />
              </VCol>
              <VCol
                v-if="!editing.id"
                cols="12"
              >
                <VCheckbox
                  v-model="installmentMode"
                  label="Parcelar esta conta"
                />
                <template v-if="installmentMode">
                  <VRadioGroup
                    v-model="installmentValueMode"
                    label="O valor digitado acima é: *"
                    :rules="[installmentModeRule]"
                    inline
                  >
                    <VRadio
                      label="O total da conta (será dividido)"
                      value="total"
                    />
                    <VRadio
                      label="O valor de cada parcela"
                      value="each"
                    />
                  </VRadioGroup>
                  <VTextField
                    v-model.number="installmentCount"
                    label="Número de parcelas (mensais) *"
                    type="number"
                    :min="INSTALLMENT_MIN"
                    :max="INSTALLMENT_MAX"
                    step="1"
                    :rules="[installmentCountRule]"
                    hint="Vencimentos no mesmo dia de cada mês; dia 31 cai no último dia dos meses mais curtos."
                    persistent-hint
                    style="max-inline-size: 320px;"
                    @wheel="blurOnWheel"
                  />
                  <VAlert
                    v-if="installmentPlan"
                    type="info"
                    variant="tonal"
                    density="compact"
                    class="mt-3"
                  >
                    <div class="font-weight-medium mb-1">
                      {{ installmentPlan.length }} parcelas · total {{ formatBRL(installmentPlanTotal) }}
                    </div>
                    <div
                      v-for="line in installmentPlan.slice(0, 12)"
                      :key="line.number"
                      class="text-body-2"
                    >
                      {{ line.number }}ª — {{ formatDate(line.dueDate) }} — {{ formatBRL(line.amount) }}
                    </div>
                    <div
                      v-if="installmentPlan.length > 12"
                      class="text-body-2"
                    >
                      … e mais {{ installmentPlan.length - 12 }} parcelas até {{ formatDate(installmentPlan[installmentPlan.length - 1].dueDate) }}
                    </div>
                  </VAlert>
                </template>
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
            @click="closeForm"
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
      </VCard>
    </VDialog>

    <!-- Dialog baixa -->
    <VDialog
      v-model="payDialog"
      max-width="440"
    >
      <VCard>
        <VCardItem>
          <VCardTitle>Dar baixa no pagamento</VCardTitle>
        </VCardItem>
        <VCardText>
          <DialogCompanyContext class="mb-4" />
          <VAlert
            v-if="payError"
            type="error"
            variant="tonal"
            density="compact"
            role="alert"
            class="mb-4"
          >
            {{ payError }}
          </VAlert>
          <p class="mb-4">
            {{ payTarget?.description }}
          </p>
          <VTextField
            v-model.number="payAmount"
            label="Valor pago *"
            type="number"
            prefix="R$"
            min="0.01"
            :max="payTarget ? payableOutstanding(payTarget) : undefined"
            step="0.01"
            class="mb-3"
            :rules="[requiredRule, positiveRule]"
            :hint="moneyHint(payAmount)"
            persistent-hint
            @wheel="blurOnWheel"
          />
          <FileUpload
            v-model="payProof"
            entity-type="payable"
            :entity-id="payTarget?.id ?? ''"
            label="Comprovante do pagamento"
          />
        </VCardText>
        <VCardText class="d-flex justify-end gap-3 pt-0">
          <VBtn
            variant="tonal"
            color="secondary"
            @click="payDialog = false"
          >
            Cancelar
          </VBtn>
          <VBtn
            color="success"
            :loading="actionLoading"
            :disabled="actionLoading"
            @click="doPay"
          >
            Confirmar pagamento
          </VBtn>
        </VCardText>
      </VCard>
    </VDialog>

    <ConfirmDialog
      v-model="cancelDialog"
      title="Cancelar conta"
      confirm-text="Cancelar conta"
      confirm-color="error"
      cancel-text="Manter conta"
      :action="doCancel"
    >
      <DialogCompanyContext class="mb-4" />
      <div>Deseja cancelar '{{ cancelTarget?.description }}'?</div>
    </ConfirmDialog>

    <ConfirmDialog
      v-model="deleteDialog"
      title="Excluir conta permanentemente"
      confirm-text="Excluir permanentemente"
      confirm-color="error"
      :action="doDelete"
    >
      <DialogCompanyContext class="mb-4" />
      <div>
        A conta '{{ deleteTarget?.description }}' será removida definitivamente. Esta ação só é permitida quando não há baixa, transação, comissão ou outro vínculo — inclusive pagamentos já estornados. Se houver, o sistema recusa a exclusão e mostra o motivo aqui. Deseja continuar?
      </div>
    </ConfirmDialog>

    <ConfirmDialog
      v-model="guard.prompt.value"
      v-bind="guard.dialogProps"
      :action="guard.discard"
    />
  </div>
</template>
