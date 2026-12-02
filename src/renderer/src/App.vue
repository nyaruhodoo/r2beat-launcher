<template>
  <div class="app-container">
    <CustomTitleBar>
      <template #nav>
        <UserInfoCom
          :user-info="userInfo"
          @login-click="showLoginModal = true"
          @switch-account="showLoginModal = true"
          @show-logout-confirm="showLogoutConfirm = true"
        />

        <a
          href="https://tieba.baidu.com/f?kw=%E9%9F%B3%E9%80%9F%E8%A7%89%E9%86%92&fr=index"
          target="_blank"
        >
          <button class="nav-btn">
            <span>❤</span>
            <span class="nav-text">CPDD</span>
          </button>
        </a>

        <!-- 抽奖中心和充值中心下拉框 -->
        <Dropdown :items="giftRechargeItems">
          <template #trigger="{ isOpen }">
            <button class="nav-btn">
              <span>🎁</span>
              <span class="nav-text">充值</span>
              <div class="dropdown-icon" :class="{ rotated: isOpen }">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M3 4.5L6 7.5L9 4.5"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </div>
            </button>
          </template>
        </Dropdown>

        <ThemeToggle :theme="theme" :toggle-theme="setTheme" />

        <!-- 补丁和设置下拉框 -->
        <Dropdown :items="patchSettingsItems">
          <template #trigger="{ isOpen }">
            <button class="nav-btn">
              <img :src="shezhiImg" />
              <span class="nav-text">设置</span>
              <div class="dropdown-icon" :class="{ rotated: isOpen }">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path
                    d="M3 4.5L6 7.5L9 4.5"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </div>
            </button>
          </template>
        </Dropdown>
      </template>
    </CustomTitleBar>

    <main class="main-content">
      <div class="content-wrapper">
        <!-- 左侧区域 -->
        <div class="left-section">
          <GamePreview :game-settings="safeGameSettings" />

          <VersionCheck :game-settings="safeGameSettings" />
        </div>

        <!-- 右侧区域 -->
        <div class="right-section">
          <Announcement />

          <LaunchButton
            :user-info="userInfo"
            :game-settings="safeGameSettings"
            @login-required="showLoginModal = true"
          />
        </div>
      </div>
    </main>

    <!-- 设置模态框 -->
    <SettingsModal
      :visible="showSettings"
      :game-settings="safeGameSettings"
      @close="showSettings = false"
      @save="setGameSettings"
    />

    <!-- 补丁模态框 -->
    <PakModal
      :visible="showPakModal"
      :game-path="safeGameSettings.gamePath"
      @close="showPakModal = false"
    />

    <!-- 相册模态框 -->
    <AlbumModal
      :visible="showAlbumModal"
      :game-path="safeGameSettings.gamePath"
      @close="showAlbumModal = false"
    />

    <!-- 登录模态框 -->
    <LoginModal
      :visible="showLoginModal"
      :account-list="savedAccounts"
      :delete-account="deleteAccount"
      :game-settings="safeGameSettings"
      @close="showLoginModal = false"
      @login-success="handleLoginSuccess"
    />

    <!-- FIX 拖拽 -->
    <WindowResizer></WindowResizer>
  </div>
</template>

<script setup lang="ts">
import type { DropdownItem } from './components/Dropdown.vue'
import { ref, watch, onMounted, computed } from 'vue'
import { useLocalStorageState } from 'vue-hooks-plus'
import CustomTitleBar from './components/CustomTitleBar.vue'
import Announcement from './components/Announcement.vue'
import VersionCheck from './components/VersionCheck.vue'
import LaunchButton from './components/LaunchButton.vue'
import SettingsModal from './components/SettingsModal.vue'
import LoginModal from './components/LoginModal.vue'
import ThemeToggle from './components/ThemeToggle.vue'
import UserInfoCom from './components/UserInfo.vue'
import GamePreview from './components/GamePreview.vue'
import PakModal from './components/PakModal.vue'
import AlbumModal from './components/AlbumModal.vue'
import Dropdown from './components/Dropdown.vue'
import { GameSettings, UserInfo } from '../../types'
import shezhiImg from '@renderer/assets/imgs/shezhi.png'
import budingImg from '@renderer/assets/imgs/buding.png'
import xiangceImg from '@renderer/assets/imgs/xiangce.png'
import xiufuImg from '@renderer/assets/imgs/xiufu.png'
import wangzhanImg from '@renderer/assets/imgs/wangzhan.png'
import biaogeImg from '@renderer/assets/imgs/biaoge.png'
import WindowResizer from './components/WindowResizer.vue'
import { useToast } from './composables/useToast'
import { checkUpdateIntervalTime, defaultGameSettings } from '@src/config'
import { confirm } from './composables/useConfirm'
import { ipcEmitter } from '@renderer/ipc'
import { RendererUtils } from './renderer-utils'

const { info, success, error } = useToast()

// ========== 状态管理 ==========
const showSettings = ref(false)
const showLoginModal = ref(false)
const showLogoutConfirm = ref(false)
const showPakModal = ref(false)
const showAlbumModal = ref(false)

// ========== 下拉框菜单项 ==========
// 抽奖中心和充值中心下拉菜单
const giftRechargeItems: DropdownItem[] = [
  {
    label: '抽奖',
    icon: '🎁',
    href: 'https://r2beat.xiyouxi.com/gift/draw',
    target: '_blank',
  },
  {
    label: '充值',
    icon: '💎',
    onClick: () => {
      ipcEmitter.send('open-recharge-center', userInfo.value?.username)
    },
  },
  {
    label: '官网',
    icon: wangzhanImg,
    href: 'https://r2beat.xiyouxi.com/',
    target: '_blank',
  },
  {
    label: '发货助手',
    icon: biaogeImg,
    onClick: () => {
      ipcEmitter.send('open-shipping-assistant')
    },
  },
]

// 补丁和设置下拉菜单
const patchSettingsItems: DropdownItem[] = [
  {
    label: '设置',
    icon: shezhiImg,
    onClick: () => (showSettings.value = true),
  },
  {
    label: '补丁',
    icon: budingImg,
    onClick: () => (showPakModal.value = true),
  },
  {
    label: '相册',
    icon: xiangceImg,
    onClick: () => (showAlbumModal.value = true),
  },
  {
    label: '修复',
    icon: xiufuImg,
    onClick: async () => {
      const gamePath = safeGameSettings.value.gamePath
      if (!gamePath) {
        info('请先在设置中配置游戏目录')
        return
      }

      const res = await ipcEmitter.invoke('open-game-recovery', gamePath)

      if (!res?.success) {
        error(res?.error ?? '无法运行 GameRecovery')
      }
    },
  },
  {
    label: '重置GG',
    icon: '🚮',
    onClick: async () => {
      await confirm({
        message:
          '该功能会移除游戏目录下的 GameGuard ，如果你经常遇到游戏弹出相关警告，或许可以通过该功能修复',
      })

      const gamePath = safeGameSettings.value.gamePath
      if (!gamePath) {
        info('请先在设置中配置游戏目录')
        return
      }

      const res = await ipcEmitter.invoke('reset-gg', gamePath)

      if (!res?.success) {
        error(res?.error || '重置GG失败')
        return
      }

      success('重置GG完成')
    },
  },
]

/**
 * 登录器基础配置
 */
const [_gameSettings, setGameSettings] = useLocalStorageState<Partial<GameSettings>>(
  'r2beat_game_settings',
  {
    defaultValue: defaultGameSettings,
  },
)
const safeGameSettings = computed(() => {
  return RendererUtils.mergeSettings(defaultGameSettings, _gameSettings.value)
})

// 已登录过账号
const [savedAccounts, setSavedAccounts] = useLocalStorageState<UserInfo[]>(
  'r2beat_saved_accounts',
  {
    defaultValue: [],
  },
)

/* 当前登录账号 - 应用内状态，不永久存储 */
const userInfo = ref<UserInfo | undefined>(savedAccounts.value?.[0])
const setUseInfo = (info: UserInfo) => {
  userInfo.value = info
}

// 账号管理方法
const saveAccount = (userInfo: UserInfo) => {
  const filteredAccounts =
    savedAccounts.value?.filter((account) => account.username !== userInfo.username) ?? []
  setSavedAccounts([userInfo, ...filteredAccounts])
}
const deleteAccount = (userName: string) => {
  const newAccounts = savedAccounts.value?.filter((account) => account.username !== userName)
  setSavedAccounts(newAccounts)
}

/**
 * 当前主题，默认值从日夜间模式取
 */
const [theme, setTheme] = useLocalStorageState<string>('r2beat-launcher-theme', {
  defaultValue: (() => {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    return prefersDark ? 'dark' : 'light'
  })(),
})
const applyTheme = (newTheme?: string) => {
  if (!newTheme) return
  const root = document.documentElement
  root.setAttribute('data-theme', newTheme)
  root.className = ''
  root.classList.add(`${newTheme.trim()}-theme`)
}

// 上次检查更新的时间（用于缓存，30分钟内不重复检查）
const [lastUpdateCheckTime, setLastUpdateCheckTime] = useLocalStorageState<number>(
  'r2beat_last_update_check_time',
  {
    defaultValue: 0,
  },
)

// 监听主题变化
watch(
  theme,
  (newTheme) => {
    applyTheme(newTheme)
  },
  { immediate: true },
)

/**
 * 登录成功，只存储到本地即可
 */
const handleLoginSuccess = async (userInfo: UserInfo) => {
  setUseInfo(userInfo)

  // 如果勾选了记住密码，保存账号信息
  if (userInfo.rememberPassword) {
    saveAccount(userInfo)
  } else {
    deleteAccount(userInfo.username)
  }

  showLoginModal.value = false
}

/**
 * 自动搜索路径(仅支持安装过的觉醒)
 */
const searchGamePath = async () => {
  const res = await ipcEmitter.invoke('get-r2beat-path')
  if (res.success && !safeGameSettings.value.gamePath) {
    setGameSettings({
      ...safeGameSettings.value,
      gamePath: res.path,
    })
  }
}

/**
 * 检查应用更新（带缓存，30分钟内不重复检查）
 */
const checkAppUpdate = async () => {
  if (safeGameSettings.value.isLauncherUpdateDisabled) {
    console.log('[App] 已禁用自动检查更新')
    return
  }
  const now = Date.now()
  const timeSinceLastCheck = now - (lastUpdateCheckTime.value || 0)

  if (timeSinceLastCheck >= checkUpdateIntervalTime) {
    // 距离上次检查已超过30分钟，执行检查
    try {
      const result = await ipcEmitter.invoke('check-app-update')
      // 更新最后检查时间
      setLastUpdateCheckTime(now)

      if (result) {
        info(`发现新版本 ${result.latestVersion}，可以前往网盘或github下载最新版`, 5000)
        // downloadUrl 已保存在 result.downloadUrl 中，可供后续使用
      }
    } catch (error) {
      console.error('[App] 检查更新失败:', error)
      // 即使失败也更新检查时间，避免频繁失败重试
      setLastUpdateCheckTime(now)
    }
  } else {
    // 距离上次检查不足30分钟，跳过本次检查
    const remainingMinutes = Math.ceil((checkUpdateIntervalTime - timeSinceLastCheck) / (60 * 1000))
    console.log(
      `[App] 距离上次检查更新不足30分钟，跳过本次检查（还需等待约 ${remainingMinutes} 分钟）`,
    )
  }
}

onMounted(() => {
  // 路径搜索与更新检查都不影响首屏展示，等首帧渲染完之后再执行
  RendererUtils.runWhenIdle(() => {
    searchGamePath()
    checkAppUpdate()
  })
})
</script>

<style scoped>
.app-container {
  height: 100%;
  position: relative;
}

.main-content {
  height: 100%;
  padding: 50px 30px 40px;
  position: relative;
  z-index: 1;

  .content-wrapper {
    display: grid;
    height: 100%;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 30px;

    .left-section {
      display: flex;
      flex-direction: column;
      gap: 30px;
    }

    .right-section {
      display: flex;
      flex-direction: column;
      gap: 20px;
      position: relative;
      align-items: center;
      min-height: 0;
    }
  }
}
</style>
