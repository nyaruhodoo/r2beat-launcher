<template>
  <Modal
    :visible="visible"
    :title="title"
    title-icon="🔐"
    :confirm-text="confirmText"
    :cancel-text="cancelText"
    :confirm-disabled="!canConfirm"
    max-width="380px"
    @close="handleCancel"
    @cancel="handleCancel"
    @confirm="handleConfirm"
  >
    <div class="captcha-modal">
      <p v-if="tip" class="captcha-tip">{{ tip }}</p>

      <CaptchaField
        v-model="code"
        :image="image"
        :loading="isLoading"
        autofocus
        @refresh="refresh"
        @submit="handleConfirm"
      />

      <p class="captcha-hint">请求频率过高时请稍后再试；看不清可点击图片刷新</p>
      <p v-if="error" class="captcha-error">{{ error }}</p>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import type { CaptchaPayload } from '@src/types'
import Modal from './Modal.vue'
import CaptchaField from './CaptchaField.vue'
import { useCaptcha } from '@renderer/composables/useCaptcha'

const props = withDefaults(
  defineProps<{
    visible: boolean
    title?: string
    tip?: string
    confirmText?: string
    cancelText?: string
    /** 已取到的验证码图片（与 initialKey 一起传时直接复用，不再重新取码） */
    initialImage?: string
    initialKey?: string
  }>(),
  {
    title: '输入验证码',
    tip: '',
    confirmText: '确定',
    cancelText: '取消',
    initialImage: '',
    initialKey: '',
  },
)

const emit = defineEmits<{
  (e: 'confirm', payload: CaptchaPayload): void
  (e: 'cancel'): void
}>()

const { image, code, isLoading, error, apply, refresh, getPayload } = useCaptcha()

const canConfirm = computed(() => !isLoading.value && code.value.trim().length > 0)

const handleConfirm = () => {
  if (!canConfirm.value) return
  emit('confirm', getPayload())
}

const handleCancel = () => {
  emit('cancel')
}

onMounted(() => {
  // 自动识别失败时会带着当前那张验证码进来，用户直接看图输入即可
  if (props.initialImage && props.initialKey) {
    apply(props.initialImage, props.initialKey)
    return
  }

  refresh()
})
</script>

<style scoped>
.captcha-modal {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.captcha-tip {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-text-secondary);
  white-space: pre-wrap;
}

.captcha-hint {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-muted);
}

.captcha-error {
  margin: 0;
  font-size: 12px;
  color: var(--color-error);
}
</style>
