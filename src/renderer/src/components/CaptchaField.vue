<template>
  <div class="captcha-field">
    <input
      ref="inputRef"
      :value="modelValue"
      type="text"
      class="captcha-input"
      :placeholder="placeholder ?? '请输入图片验证码'"
      :maxlength="maxlength ?? 6"
      spellcheck="false"
      autocomplete="off"
      @input="handleInput"
      @keyup.enter="emit('submit')"
    />
    <button
      type="button"
      class="captcha-image-btn"
      :disabled="loading"
      :title="loading ? '验证码加载中' : '看不清？点击刷新'"
      @click="emit('refresh')"
    >
      <img v-if="image && !loading" :src="image" alt="验证码" class="captcha-image" />
      <span v-else class="captcha-image-placeholder">
        {{ loading ? '加载中…' : '点击获取' }}
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'

const props = withDefaults(
  defineProps<{
    /** 验证码输入内容（v-model） */
    modelValue: string
    /** 验证码图片（data:image/...） */
    image: string
    loading?: boolean
    placeholder?: string
    maxlength?: number
    /** 挂载后自动聚焦输入框（弹框场景使用） */
    autofocus?: boolean
  }>(),
  {
    loading: false,
    placeholder: '请输入图片验证码',
    maxlength: 6,
    autofocus: false,
  },
)

const inputRef = ref<HTMLInputElement>()

onMounted(() => {
  if (props.autofocus) inputRef.value?.focus()
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'refresh'): void
  (e: 'submit'): void
}>()

const handleInput = (event: Event) => {
  emit('update:modelValue', (event.target as HTMLInputElement).value)
}
</script>

<style scoped>
.captcha-field {
  display: flex;
  align-items: stretch;
  gap: 10px;
  width: 100%;
}

.captcha-input {
  flex: 1;
  min-width: 0;
  padding: 12px 15px;
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: 10px;
  color: var(--color-text-primary);
  font-size: 14px;
  letter-spacing: 2px;
  transition: all 0.3s ease;
  user-select: text;
  -webkit-user-select: text;

  &::placeholder {
    color: var(--color-text-muted);
    letter-spacing: normal;
  }

  &:focus {
    outline: none;
    border-color: var(--color-primary);
    background: var(--color-bg-card-hover);
    box-shadow: var(--shadow-input-focus);

    :global(.light-theme) & {
      box-shadow: var(--shadow-input-focus-light);
    }
  }
}

.captcha-image-btn {
  flex-shrink: 0;
  width: 150px;
  height: 44px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  background: var(--color-bg-card);
  border: 1px solid var(--color-border);
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.3s ease;

  &:hover:not(:disabled) {
    border-color: var(--color-primary);
  }

  &:disabled {
    cursor: progress;
  }
}

.captcha-image {
  width: 100%;
  height: 100%;
  object-fit: fill;
  display: block;
}

.captcha-image-placeholder {
  font-size: 12px;
  color: var(--color-text-muted);
}
</style>
