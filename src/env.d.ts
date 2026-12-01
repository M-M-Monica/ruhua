/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 统计服务：console（默认，只打印）/ umami / baidu */
  readonly VITE_ANALYTICS?: 'console' | 'umami' | 'baidu' | 'none'
  /** Umami 脚本地址，例如 https://stats.example.com/script.js */
  readonly VITE_UMAMI_SRC?: string
  readonly VITE_UMAMI_WEBSITE_ID?: string
  /** 百度统计站点 ID（hm.js? 后面那串） */
  readonly VITE_BAIDU_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
