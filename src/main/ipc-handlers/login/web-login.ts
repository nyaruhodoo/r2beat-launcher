import type { CaptchaPayload, UserInfo, WebUserInfo } from '@src/types'
import { getHttp } from '../../http'

interface XiyouxiWebLoginSuccessData {
  access_token: string
  expires_in: number
  /** 同步码列表（各子系统的授权链接） */
  sync_code: string[]
}

interface XiyouxiWebLoginJson {
  // 你妈的喜游戏...
  status: string | number
  code?: number
  /** 成功时是对象，失败时是字符串或字段->错误信息列表 */
  data?: XiyouxiWebLoginSuccessData | string | Record<string, unknown>
}

/**
 * 喜游戏登录失败时 data 可能是字符串（"图片验证码已失效"），
 * 也可能是 `{ username: ['账号介于 5 与 16 个字符'] }` 这类字段校验信息，这里统一拍平成可读文案。
 */
const extractErrorMessage = (data: unknown, fallback: string): string => {
  if (!data) return fallback
  if (typeof data === 'string') return data

  if (typeof data === 'object') {
    const messages = Object.values(data as Record<string, unknown>)
      .flatMap((value) => (Array.isArray(value) ? value : [value]))
      .filter((value): value is string => typeof value === 'string' && value.length > 0)

    if (messages.length > 0) return messages.join('；')
  }

  return fallback
}

export const webLogin = async (
  userInfo: UserInfo,
  captcha: CaptchaPayload,
): Promise<WebUserInfo> => {
  if (!userInfo.password || !userInfo.username) throw new Error(`未正确获取userInfo`)
  if (!captcha?.captcha_code || !captcha?.captcha_key) throw new Error('验证码不能为空')

  const formData = new FormData()
  formData.append('username', userInfo.username)
  formData.append('password', userInfo.password)
  formData.append('captcha_code', captcha.captcha_code)
  formData.append('captcha_key', captcha.captcha_key)

  const http = await getHttp()
  const { data: result } = await http.post<XiyouxiWebLoginJson>(
    `https://www.xiyouxi.com/api/login?${Date.now()}`,
    formData,
  )

  if (result.status !== 'success') {
    const message = extractErrorMessage(result.data, '登录失败')
    throw new Error(`${userInfo.remark ?? userInfo.username} ${message}`)
  }

  // 5. 提取 access_token（做多层数据校验，避免报错）
  const successData = result.data as XiyouxiWebLoginSuccessData | undefined
  const accessToken = successData?.access_token
  if (!accessToken) {
    throw new Error('响应数据中未找到 access_token')
  }

  console.log(`[Web Login]: ${userInfo.remark ?? userInfo.username} 已获取token`)
  return {
    username: userInfo?.username,
    password: userInfo?.password,
    token: `Bearer ${accessToken}`,
    time: Date.now(),
    disable: false,
    remark: userInfo?.remark,
  }
}
