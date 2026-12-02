import type { CaptchaInfo, CaptchaPayload, UserInfo, WebUserInfo } from '@src/types'
import { ipcEmitter, ipcArg } from '@renderer/ipc'
import { requestCaptcha } from './useCaptcha'
import { promptCaptcha } from './promptCaptcha'

/** 自动识别 + 登录的最大尝试次数（验证码一次性，每次重试都需要换一张） */
const MAX_AUTO_ATTEMPTS = 2

/** 验证码有效期（expired_at 为 120s），留点余量用于复用未消耗的码 */
const CAPTCHA_REUSE_MS = 90_000

/** 登录失败是否属于验证码问题（换一张码才有意义） */
export const isCaptchaError = (message?: string): boolean =>
  !!message && /验证码|captcha|2007|2008/i.test(message)

/**
 * 执行一次登录：成功返回用户信息，失败返回错误文案（便于拿到验证码类错误后重试）
 */
const loginOnce = async (
  userInfo: UserInfo,
  captcha: CaptchaPayload,
): Promise<WebUserInfo | string> => {
  const result = await ipcEmitter.invoke('web-login', ipcArg(userInfo), ipcArg(captcha))

  return result.success ? result.userInfo : (result.error ?? '登录失败')
}

/**
 * 登录单个账号：优先用 ddddocr 自动识别验证码，
 * 识别不可信或被服务端判定验证码错误时，再弹框让用户手动输入。
 *
 * 注意：喜游戏的图片验证码是一次性的，所以每次自动尝试都必须重新取码。
 */
export async function loginWithAutoCaptcha(userInfo: UserInfo): Promise<WebUserInfo> {
  let lastError = ''
  // 记录最近取到但还没被消耗的验证码，兜底时可以直接给用户用，省一次取码
  let pending: { captcha: CaptchaInfo; at: number } | undefined

  for (let attempt = 0; attempt < MAX_AUTO_ATTEMPTS; attempt++) {
    const { captcha, code } = await requestCaptcha()
    pending = { captcha, at: Date.now() }

    // 识别结果不可信（漏字/模型异常），直接换一张再试
    if (!code) continue

    const result = await loginOnce(userInfo, {
      captcha_code: code,
      captcha_key: captcha.captcha_key,
    })
    pending = undefined

    if (typeof result !== 'string') return result

    lastError = result
    // 账号密码错误等非验证码问题，重试没有意义
    if (!isCaptchaError(lastError)) throw new Error(lastError || '登录失败')
  }

  // 兜底：让用户看着验证码图片手动输入
  let image = pending?.captcha.captcha_image
  let captchaKey = pending?.captcha.captcha_key

  if (!pending || Date.now() - pending.at > CAPTCHA_REUSE_MS) {
    const snapshot = await requestCaptcha()
    image = snapshot.captcha.captcha_image
    captchaKey = snapshot.captcha.captcha_key
  }

  const payload = await promptCaptcha({
    image,
    captchaKey,
    tip: `「${userInfo.remark || userInfo.username}」自动识别验证码失败，请手动输入。`,
  })

  const result = await loginOnce(userInfo, payload)
  if (typeof result !== 'string') return result

  throw new Error(result || lastError || '登录失败')
}
