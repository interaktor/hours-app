<script setup lang="ts">
// 报告页模块 3（§7 决策 4）：时间去向横向堆叠条 + 图例列表。
// 所有数字来自 TimeBudget（props 传入），本组件不重算。
// 颜色语义（§16.1）：冷灰蓝 = 被别人占用；娱乐暗绿 = 自己花掉；剩下的空白 = 强调色。
import { computed } from 'vue'
import type { TimeBudget } from '../../types'

const props = defineProps<{
  breakdown: TimeBudget['breakdown']
  totalDays: number // totalDaysInSemester，总长 = totalDays × 24
  // 「剩下的空白」小时数：必须直接传 CalculationList 末行（key === 'free'）的 value，
  // 禁止本组件再拿 freeHoursTotal 自己 round2 —— 两处同源，不允许两条计算路径（§8.1）。
  freeHoursShown: number
  freeDays: number // 已取整的 freeDaysEquivalent，呼应第一屏大数字
}>()

const totalHours = computed(() => props.totalDays * 24)

// 六项占用分类：顺序只用于排序前定义，最终按小时数降序排。
const CATEGORIES = [
  { key: 'sleep', label: '睡觉', color: 'var(--cat-sleep)' },
  { key: 'course', label: '上课', color: 'var(--cat-course)' },
  { key: 'commute', label: '通勤', color: 'var(--cat-commute)' },
  { key: 'meal', label: '吃饭', color: 'var(--cat-meal)' },
  { key: 'entertainment', label: '娱乐', color: 'var(--cat-entertainment)' },
  { key: 'studyLoad', label: '复习备考', color: 'var(--cat-study)' },
] as const

type CatKey = (typeof CATEGORIES)[number]['key']

const sorted = computed(() => {
  const items = CATEGORIES.map((c) => {
    const hours = props.breakdown[c.key as CatKey]
    return { ...c, hours, pct: hours / totalHours.value }
  })
  return items.sort((a, b) => b.hours - a.hours)
})

// 占比也基于同一个显示值，free-row 全部数字只有这一条来源
const freePct = computed(() => props.freeHoursShown / totalHours.value)

// 小时数：整数显示整数，小数保留最多 2 位（980 → "980"，66.67 → "66.67"）
function fmtHours(h: number): string {
  return String(Math.round(h * 100) / 100)
}
function fmtPct(p: number): string {
  return `${Math.round(p * 100)}%`
}
</script>

<template>
  <section class="breakdown">
    <!-- 横向堆叠条：总长 = totalDays × 24，六项占用按降序铺满，free 部分留白 -->
    <div class="stack" role="img" aria-label="时间去向堆叠条">
      <div
        v-for="item in sorted"
        :key="item.key"
        class="stack-seg"
        :style="{ width: fmtPct(item.pct), background: item.color }"
      />
    </div>

    <!-- 图例：按占比从大到小 -->
    <ul class="legend">
      <li v-for="item in sorted" :key="item.key" class="legend-row">
        <span class="swatch" :style="{ background: item.color }" />
        <span class="name">{{ item.label }}</span>
        <span class="value">{{ fmtPct(item.pct) }}</span>
      </li>
    </ul>

    <!-- 剩下的空白：直接对应第一屏大数字；色块用强调色，文字用主色 -->
    <div class="free-row">
      <span class="swatch free-swatch" />
      <span class="name">剩下的空白</span>
      <span class="value free-value">
        {{ fmtHours(freeHoursShown) }}h · {{ fmtPct(freePct) }}
        <em class="free-days">≈ {{ freeDays }} 天</em>
      </span>
    </div>
  </section>
</template>

<style scoped>
.breakdown {
  width: 100%;
  max-width: 720px; /* 图表 + 图例的可读宽度，与大数字的 1080 容器区分 */
  margin: 0 auto;
}

.stack {
  display: flex;
  height: 22px;
  width: 100%;
  border-radius: 999px;
  overflow: hidden;
  background: var(--track); /* 空槽：整条轨道 100% 可见，深灰=空白，彩色=被占 */
  gap: 1px; /* 占比小的三档灰之间加 1px 缝露出轨道色，方便分辨 */
}

.stack-seg {
  height: 100%;
}

.legend {
  list-style: none;
  margin-top: 20px;
  display: flex;
  flex-direction: column;
  gap: 10px; /* 六项去掉小时数后收紧行距，整块矮下来 */
}

.legend-row,
.free-row {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 15px;
}

.swatch {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  flex: 0 0 auto;
}

.name {
  color: var(--fg);
}

.value {
  margin-left: auto;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

/* 剩下的空白单独成块，与上面图例隔开 */
.free-row {
  margin-top: 20px;
  padding-top: 20px;
  border-top: 1px solid var(--line);
}

.free-swatch {
  background: var(--accent);
}

.free-value {
  color: var(--fg);
  font-weight: 600;
}

.free-days {
  font-style: normal;
  color: var(--muted-strong);
  font-weight: 400;
  margin-left: 6px;
}
</style>
