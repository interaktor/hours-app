<script setup lang="ts">
// 全屏叙事落地页：5 屏 = 封面(0) + 总天数(1) + 自由天数(2) + 刷手机降到0(3) + CTA(4)，点击推进。
// 数字唯一来源 = useAppState() 的 state + calculateTimeBudget()；
// 本文件不写任何时间计算公式，第 4 屏（current === 3）的「刷手机降到 0」也是 clone 一份 state 改假设后
// 重新调 calculateTimeBudget 得到的，diff 只是两个 floor 结果相减（展示算术）。
import { computed, inject, ref, toRaw } from 'vue'
import { useRouter } from 'vue-router'
import { APP_STATE_KEY } from '../composables/useAppState'
import { calculateTimeBudget } from '../utils/calculator'
import { SAMPLE_STATE } from '../lib/sampleData'

const router = useRouter()
// App 顶层 provide 的持久化 state；这里只读取，绝不写
const state = inject(APP_STATE_KEY)!

// 与 /report 同一条判定边界：没自己的课程 = 示例模式（用 SAMPLE_STATE 的内存副本，不落库）
const isDemo = computed(() => state.courses.length === 0)
const activeState = computed(() => (isDemo.value ? structuredClone(SAMPLE_STATE) : state))

// 正常口径：当前 state 算一次
const budget = computed(() => calculateTimeBudget(activeState.value))
// 第三屏口径：toRaw 取掉 reactive Proxy（structuredClone 克隆不了 Proxy 会抛 DataCloneError），
// 浅拷贝一份改 assumptions，不碰原 state、不触发持久化
const zeroEntertainmentBudget = computed(() => {
  const raw = toRaw(activeState.value)
  return calculateTimeBudget({
    ...raw,
    assumptions: { ...raw.assumptions, entertainmentHoursPerDay: 0 },
  })
})

// 三屏大数字：全部 Math.floor，与 /report 的 HeroNumber 一致（宁可少算）
const screenOne = computed(() => budget.value.totalDaysInSemester)
const screenTwo = computed(() => Math.floor(budget.value.freeDaysEquivalent))
const screenThree = computed(() => Math.floor(zeroEntertainmentBudget.value.freeDaysEquivalent))
// diff = 第 3 屏 − 第 2 屏（两个 floor 后相减）
const diff = computed(() => screenThree.value - screenTwo.value)

const numbers = computed(() => [screenOne.value, screenTwo.value, screenThree.value])
const kicks = ['2026 秋季学期', '扣掉睡觉、吃饭、上课、通勤之后', '如果每天刷手机的时间降到 0']
const subs = computed(() => [
  '这是一学期的全部天数',
  '你能自由支配的，只有这么多',
  `你能多拿回 ${diff.value} 天`,
])

// 0=封面, 1=总天数, 2=自由天数, 3=降到0后的天数, 4=CTA 屏
const current = ref(0)
function advance() {
  if (current.value < 4) current.value += 1
}
function skip() {
  void router.push('/report')
}
</script>

<template>
  <div class="story" @click="advance">
    <!-- 每屏右上角都有的逃生口；.stop 防止冒泡触发 advance -->
    <a href="#/report" class="skip" @click.stop.prevent="skip">跳过 →</a>

    <!-- 示例模式弱化提示，仅封面屏 -->
    <div v-if="isDemo && current === 0" class="demo-hint">这是示例数据</div>

    <!-- 屏与屏同一位置、同一字号、同一排版，只换内容；用 :key 触发 Transition -->
    <Transition name="fade" mode="out-in">
      <div :key="current" class="screen-content">
        <!-- 封面屏：先给入口，不直接甩年度数字 -->
        <template v-if="current === 0">
          <h1 class="cover-title">时间体检报告</h1>
          <p class="cover-question">你这一学期，能自由支配多少天？</p>
          <p class="cover-meta">用一份课表算出来 · 10 秒</p>
          <button type="button" class="cta" @click.stop="advance">开始 →</button>
          <RouterLink to="/setup" class="cover-switch" @click.stop>现在是示例数据 · 换成我的课表 →</RouterLink>
        </template>
        <!-- 三屏数字：current 1/2/3 → 数组下标 0/1/2，只在该范围取，禁止混用取法 -->
        <template v-else-if="current >= 1 && current <= 3">
          <p class="kicker">{{ kicks[current - 1] }}</p>
          <div class="number-row">
            <span class="number">{{ numbers[current - 1] }}</span>
            <span class="unit">天</span>
          </div>
          <p class="sub">{{ subs[current - 1] }}</p>
        </template>
        <!-- CTA 屏：current === 4 -->
        <template v-else>
          <RouterLink to="/report" class="cta" @click.stop="skip">查看完整报告 →</RouterLink>
        </template>
      </div>
    </Transition>

    <!-- 封面屏底部「点一下开始」，极淡 -->
    <div v-if="current === 0" class="tap-hint">点一下开始</div>
  </div>
</template>

<style scoped>
.story {
  position: relative;
  height: 100vh; /* 兜底：不支持 svh 的浏览器 */
  height: 100svh; /* 手机地址栏不会吃掉高度 */
  overflow: hidden; /* 绝不出滚动条 */
  display: grid;
  place-items: center;
  background: var(--bg);
  cursor: pointer;
}

.screen-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  padding: 0 24px;
}

/* 上方小字 */
.kicker {
  margin-bottom: 12px;
  font-size: 15px;
  line-height: 1.6;
  color: var(--muted);
}

/* 大数字排版与 HeroNumber.vue 的 .number 完全一致（font-family / variant / weight），
   只把字号放大到 clamp(120px, 32vw, 420px)——这一屏只有它 */
.number-row {
  display: flex;
  align-items: baseline;
  gap: 0.18em;
}

.number {
  font-size: clamp(120px, 32vw, 420px);
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.02em;
  color: var(--fg);
  font-family: ui-serif, "New York", "Iowan Old Style", "Times New Roman", serif;
  font-variant-numeric: lining-nums tabular-nums;
  font-feature-settings: "lnum" 1, "tnum" 1;
}

.unit {
  font-size: clamp(40px, 9vw, 96px);
  font-weight: 500;
  line-height: 1;
  color: var(--muted);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", sans-serif;
}

/* 下方一行 */
.sub {
  margin-top: 24px;
  font-size: 15px;
  line-height: 1.6;
  color: var(--muted);
}

/* 第 4 屏主按钮：与全站主按钮同色（accent 底 + var(--bg) 文字） */
.cta {
  padding: 14px 30px;
  font: inherit;
  font-size: 17px;
  font-weight: 600;
  text-decoration: none;
  border: 1px solid var(--accent);
  border-radius: 10px;
  background: var(--accent);
  color: var(--bg);
  cursor: pointer;
}

/* 封面屏文案与入口（主按钮复用 .cta；颜色全用现有变量，不新增颜色或 CSS 变量） */
.cover-title {
  margin: 0;
  font-size: clamp(28px, 8vw, 44px);
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.01em;
  color: var(--fg);
}
.cover-question {
  margin: 16px 0 0;
  max-width: 280px;
  font-size: 17px;
  line-height: 1.6;
  color: var(--muted);
}
.cover-meta {
  margin: 10px 0 28px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
  opacity: 0.7;
}
.cover-switch {
  margin-top: 28px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
  opacity: 0.75;
  padding: 6px 4px;
  text-decoration: none;
}
.cover-switch:hover {
  opacity: 1;
  text-decoration: underline;
}

/* 右上角跳过：很淡 */
.skip {
  position: absolute;
  top: 18px;
  right: 18px;
  font-size: 13px;
  color: var(--muted);
  opacity: 0.75;
  padding: 8px 6px;
  text-decoration: none;
}
.skip:hover {
  opacity: 1;
  text-decoration: underline;
}

/* 示例数据弱化提示：第 1 屏左上角胶囊 */
.demo-hint {
  position: absolute;
  top: 16px;
  left: 16px;
  padding: 4px 10px;
  font-size: 12px;
  color: var(--muted);
  background: var(--track);
  border-radius: 999px;
  opacity: 0.7;
}

/* 底部「点一下继续」：极淡 */
.tap-hint {
  position: absolute;
  bottom: 28px;
  left: 50%;
  transform: translateX(-50%);
  font-size: 13px;
  color: var(--muted);
  opacity: 0.6;
}

/* Transition：进入 opacity 0→1 + translateY(8px→0)，240ms ease-out；离开只做 opacity */
.fade-enter-active {
  transition: opacity 240ms ease-out, transform 240ms ease-out;
}
.fade-leave-active {
  transition: opacity 240ms ease-out;
}
.fade-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.fade-leave-to {
  opacity: 0;
}
</style>
