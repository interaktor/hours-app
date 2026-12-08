<script setup lang="ts">
import { computed, inject, provide, reactive } from 'vue'
import { APP_STATE_KEY } from '../composables/useAppState'
import { calculateTimeBudget } from '../utils/calculator'
import { SAMPLE_STATE } from '../lib/sampleData'
import HeroNumber from '../components/Report/HeroNumber.vue'
import HeroSubtitle from '../components/Report/HeroSubtitle.vue'
import BreakdownChart from '../components/Report/BreakdownChart.vue'
import CalculationList from '../components/Report/CalculationList.vue'
import EntertainmentSlider from '../components/Report/EntertainmentSlider.vue'
import ReportFooter from '../components/Report/ReportFooter.vue'

// 顶层注入的是「我的」持久化 state（App.vue provide）
const state = inject(APP_STATE_KEY)!

// 判定边界（§7 决策 7）：有没有自己的课程数据，不另存 isDemo 标志。
const isDemo = state.courses.length === 0

// 示例模式用一份独立的内存响应式副本：滑块 / 点击编辑只改这份，
// 绝不写 localStorage、绝不碰用户的 hours-app-v1（评委第一眼会先拖着玩）。
const activeState = isDemo ? reactive(structuredClone(SAMPLE_STATE)) : state
provide(APP_STATE_KEY, activeState)

// computed：第 5 步滑块拖动时全量重算、全页刷新直接复用这条链路
const budget = computed(() => calculateTimeBudget(activeState))
// 取整：能支配的「整天数」，宁可 floor 不夸大（§3 原则：宁可少算）
const freeDays = computed(() => Math.floor(budget.value.freeDaysEquivalent))
// 「剩下的空白」的唯一显示来源：验算清单末行（key === 'free'）的 value。
// BreakdownChart 图例必须复用它，禁止再拿 freeHoursTotal 自己取整（两处同源，§8.1）。
const freeHoursShown = computed(
  () => budget.value.calculationLines.find((l) => l.key === 'free')!.value,
)
</script>

<template>
  <main class="report">
    <!-- 示例模式提示条（§7 决策 7）：一行字 + 底色 var(--track)；我的模式不显示 -->
    <div v-if="isDemo" class="demo-banner">这是示例数据 —— 用一份典型课表算的，不是你的</div>

    <!-- 第一屏：大数字 → 滑块 → 副标题。滑块紧跟大数字正下方，拖动时大数字实时跳 -->
    <!-- （顺序调整：原滑块在第 5 位，用户拖时大数字在屏幕外，推演等于不存在） -->
    <section class="hero-screen">
      <HeroNumber
        :free-days="freeDays"
        :sleep="activeState.assumptions.sleepHoursPerDay"
        :meal="activeState.assumptions.mealMinutesPerDay / 60"
        :entertainment="activeState.assumptions.entertainmentHoursPerDay"
      />
      <EntertainmentSlider :budget="budget" />
      <HeroSubtitle
        :total-days="budget.totalDaysInSemester"
        :free-days="freeDays"
        :entertainment-hours="activeState.assumptions.entertainmentHoursPerDay"
      />
    </section>

    <!-- 第 4 位：时间去向条形图，滚动到第一屏下方 -->
    <BreakdownChart
      :breakdown="budget.breakdown"
      :total-days="budget.totalDaysInSemester"
      :free-hours-shown="freeHoursShown"
      :free-days="freeDays"
    />

    <!-- 第 5 位：逐行验算清单，滚动到条形图下方 -->
    <CalculationList :lines="budget.calculationLines" />

    <!-- 底部 CTA：示例模式「换成你自己的数据」，我的模式「数据基于你的假设」 -->
    <ReportFooter :is-demo="isDemo" />
  </main>
</template>

<style scoped>
.report {
  max-width: 1080px; /* /report 容器放宽到 1080（输入页 /setup 仍是 720 不动） */
  margin: 0 auto;
  padding: 24px;
}

/* 示例模式提示条：一行字，底色 var(--track)，极轻（§7 决策 7） */
.demo-banner {
  max-width: 720px;
  margin: 0 auto 8px;
  padding: 8px 12px;
  font-size: 13px;
  color: var(--muted-strong);
  background: var(--track);
  border-radius: 8px;
  text-align: center;
}

/* 第一屏占满视口：用 svh 不用 vh（手机浏览器地址栏会吃掉 vh） */
.hero-screen {
  min-height: 88vh; /* 兜底：老浏览器不支持 svh */
  min-height: 88svh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center; /* 垂直居中 */
}
</style>
