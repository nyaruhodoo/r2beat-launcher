import type { IpcListener } from '@electron-toolkit/typed-ipc/main'
import type { IpcMainEvents } from '../../../ipc/contracts'
import { sendTcpLoginRequest } from './tcp-login'
import { webLogin } from './web-login'
import { fetchCaptchaWithCode } from './captcha'
import { checkWebLoginForUsers } from './check-web-login'
import { logError, logInfo, logSuccess } from '../../log'
import dns from 'dns/promises'

/** TCP 与网页登录、登录态检查与刷新 */
export function registerLoginHandlers(ipc: IpcListener<IpcMainEvents>): void {
  ipc.handle('tcp-login', async (_, username, password) => {
    try {
      if (!username || !password) {
        throw new Error('用户名和密码不能为空')
      }

      console.log(`[Main] 收到 TCP 登录请求: ${username}`)

      const DNS_URL = 'r2beat-cn-ddos.xiyouxi.com'

      // 使用 lookup 获取第一个解析到的 IP 地址
      const { address } = await dns.lookup(DNS_URL)

      const result = await sendTcpLoginRequest(username, password, address)

      if (result.status === 'SUCCESS') {
        return {
          success: true,
          status: result.status,
          message: result.message,
          data: result.data,
        }
      }

      return {
        success: false,
        status: result.status,
        error: result.message || '登录失败',
        data: result.data,
      }
    } catch (error) {
      console.error('[Main] TCP 登录失败:', error)
      return {
        success: false,
        status: 'ERROR',
        error: error instanceof Error ? error.message : 'TCP 登录时发生未知错误',
      }
    }
  })

  ipc.handle('get-server-ip', async () => {
    try {
      const DNS_URL = 'r2beat-cn-ddos.xiyouxi.com'

      // 使用 lookup 获取第一个解析到的 IP 地址
      const { address } = await dns.lookup(DNS_URL)

      return {
        success: true,
        serverIp: address,
      }
    } catch (error) {
      // 捕获 DNS 解析失败的情况（如断网、域名不存在等）
      const message = error instanceof Error ? error.message : '获取服务器IP失败'
      console.error('DNS Lookup Error:', message)

      return {
        success: false,
        error: message,
      }
    }
  })

  ipc.handle('get-captcha', async () => {
    try {
      const { captcha, code } = await fetchCaptchaWithCode()

      return {
        success: true,
        captcha,
        code,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '获取验证码失败'

      logError(message)

      return {
        success: false,
        error: message,
      }
    }
  })

  ipc.handle('web-login', async (_, userInfoParams, captcha) => {
    try {
      const userInfo = await webLogin(userInfoParams, captcha)

      return {
        success: true,
        userInfo,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '网页登录失败'

      logError(message)

      return {
        success: false,
        error: message,
      }
    }
  })

  ipc.handle('check-web-login', async (_, userInfoList) => {
    try {
      logInfo(`正在检查登录态，当前已启用 ${userInfoList.length} 个账号`)
      const result = await checkWebLoginForUsers(userInfoList)
      logSuccess(`${userInfoList.length} 个账号，登录态检查成功`)

      return {
        success: true,
        userInfoList: result.userInfoList,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : `登录态检查失败`

      logError(message)

      return {
        success: false,
        error: message,
      }
    }
  })
}
