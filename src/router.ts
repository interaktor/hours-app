import { createRouter, createWebHashHistory } from 'vue-router'

// 用 hash 模式：静态部署 / 单文件 HTML 双击打开时不需要服务器路由配置
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/story' },
    { path: '/story', component: () => import('./views/StoryView.vue') },
    { path: '/setup', component: () => import('./views/SetupView.vue') },
    { path: '/report', component: () => import('./views/ReportView.vue') },
    { path: '/settings', component: () => import('./views/SettingsView.vue') },
  ],
  // 路由切换回到顶部：避免「长页 → 短页」跳转时保留旧滚动位置导致黑屏
  scrollBehavior: () => ({ top: 0 }),
})
