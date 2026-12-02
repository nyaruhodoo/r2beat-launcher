import { createApp, h, ref, type Ref } from 'vue'
import type { CaptchaPayload } from '@src/types'
import CaptchaModal from '@renderer/components/CaptchaModal.vue'

export interface PromptCaptchaOptions {
  title?: string
  /** 说明文案，例如「账号 xxx 自动识别验证码失败，请手动输入」 */
  tip?: string
  confirmText?: string
  cancelText?: string
  /** 已取到的验证码图片/key，传入则直接复用这张，不再重新取码 */
  image?: string
  captchaKey?: string
}

/**
 * 函数式验证码对话框（与 `confirm` 同一套做法）
 * @returns resolve 用户填写的验证码参数；reject 表示用户取消
 */
export function promptCaptcha(options: PromptCaptchaOptions = {}): Promise<CaptchaPayload> {
  return new Promise((resolve, reject) => {
    const container = document.createElement('div')
    document.body.appendChild(container)

    let isResolved = false
    let visibleRef: Ref<boolean> | null = null

    const cleanup = () => {
      if (container.parentNode) {
        document.body.removeChild(container)
      }
      app.unmount()
    }

    const handleConfirm = (payload: CaptchaPayload) => {
      if (isResolved || !visibleRef) return
      isResolved = true
      visibleRef.value = false
      setTimeout(() => {
        cleanup()
        resolve(payload)
      }, 300) // 等待动画完成（与 Modal 的 transition 时间一致）
    }

    const handleCancel = () => {
      if (isResolved || !visibleRef) return
      isResolved = true
      visibleRef.value = false
      setTimeout(() => {
        cleanup()
        reject(new Error('用户取消输入验证码'))
      }, 300)
    }

    const app = createApp({
      setup() {
        visibleRef = ref(true)

        return () => {
          if (!visibleRef) return null
          return h(CaptchaModal, {
            visible: visibleRef.value,
            title: options.title ?? '输入验证码',
            tip: options.tip ?? '',
            confirmText: options.confirmText ?? '确定',
            cancelText: options.cancelText ?? '取消',
            initialImage: options.image ?? '',
            initialKey: options.captchaKey ?? '',
            onConfirm: handleConfirm,
            onCancel: handleCancel,
          })
        }
      },
    })

    app.mount(container)
  })
}
