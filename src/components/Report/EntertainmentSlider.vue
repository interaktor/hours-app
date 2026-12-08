<script setup lang="ts">
// 报告页模块 5（§7 决策 4，排在 CalculationList 之后）：娱乐时长推演滑块。
// 直接绑定 state.assumptions.entertainmentHoursPerDay（§6 Assumptions 那一份，不另开 state）。
// v-model.number 走 input 事件：拖动过程每帧全量重算，HeroNumber/HeroSubtitle/BreakdownChart/CalculationList 全页跟着变。
// min/max/step 读 ASSUMPTION_FIELDS 单一事实来源，不写死。
import { computed, inject, toRaw } from 'vue'
import { APP_STATE_KEY, ASSUMPTION_FIELDS } from '../../composables/useAppState'
import { calculateTimeBudget } from '../../utils/calculator'
import type { TimeBudget } from '../../types'

const props = defineProps<{
  budget: TimeBudget
}>()

const state = inject(APP_STATE_KEY)!

const entField = ASSUMPTION_FIELDS.find((f) => f.key === 'entertainmentHoursPerDay')!

// 用 computed 响应式重算，而不是挂载时一次性缓存：验算清单可在本页原地改其它假设
// （CalculationList.vue 写 state.assumptions[sourceField]），一次性缓存会过期，
// 导致「多出 X 天」虚高甚至负数。140 天循环的重算成本可忽略。
// 关键：toRaw 会退出响应式，所以 assumptions 必须经 proxy 展开（...state.assumptions）
// 来建立依赖，再克隆成普通对象传给 calculator——既保证任何假设变化都重算，又不污染真 state。
const freeDaysAtZero = computed(() => {
  const raw = toRaw(state)
  return calculateTimeBudget({
    ...raw,
    assumptions: { ...state.assumptions, entertainmentHoursPerDay: 0 },
  }).freeDaysEquivalent
})

// 真实重算差值（§6.1 口径）：满负荷天被 Math.max(0) 截掉的部分不算「能多出来的时间」。
const gainDays = computed(() => freeDaysAtZero.value - props.budget.freeDaysEquivalent)

// 轨道填充百分比：驱动已填充段的宽度。
const fillPercent = computed(() => {
  const p =
    ((state.assumptions.entertainmentHoursPerDay - entField.min) / (entField.max - entField.min)) * 100
  return Math.min(100, Math.max(0, p))
})

function fmt1(n: number): string {
  return n.toFixed(1)
}
function fmt2(n: number): string {
  return n.toFixed(2)
}
// 提示行数字去尾随 0（17.5 不显示成 17.50）
function fmtGain(n: number): string {
  return String(Math.round(n * 100) / 100)
}
</script>

<template>
  <section class="ent-slider">
    <!-- 拖动时视线在滑块上，label 必须在滑块正上方：label 左、当前值右，同一行 -->
    <div class="slider-label-row">
      <label class="r-label" for="ent-slider">每天刷手机</label>
      <span class="r-value">{{ fmt1(state.assumptions.entertainmentHoursPerDay) }} 小时</span>
    </div>
    <input
      id="ent-slider"
      v-model.number="state.assumptions.entertainmentHoursPerDay"
      class="slider"
      type="range"
      :min="entField.min"
      :max="entField.max"
      :step="entField.step"
      :style="{ '--fill': fillPercent + '%' }"
    />

    <!-- 即时结果：拖动的后果就在滑块下方，不用滚回第一屏看大数字 -->
    <div class="result-lines">
      <div class="result-line">
        <span class="r-label">能自由支配</span>
        <span class="r-value">{{ fmt2(budget.freeDaysEquivalent) }} 天</span>
      </div>
    </div>

    <p class="hint">
      <template v-if="state.assumptions.entertainmentHoursPerDay === 0">
        已经降到 0 了 —— 这是你能拿回的全部时间
      </template>
      <template v-else>
        把每天刷手机降到 0，你能多出 <span class="gain"><span class="gain-num">{{ fmtGain(gainDays) }}</span> 天</span>
      </template>
    </p>
  </section>
</template>

<style scoped>
.ent-slider {
  width: 100%;
  max-width: 720px;
  margin: 48px auto 0;
}

/* 滑块正上方的 label 行：label 左、当前值右，同一行。拖动时视线就在这里 */
.slider-label-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}

/* 轨道：input 本体高度 44px 撑出触屏热区（§5.1 移动端手指拖得动），背景透明，轨道画在 runnable-track 上 */
.slider {
  -webkit-appearance: none;
  appearance: none;
  display: block;
  width: 100%;
  height: 44px; /* ≥44px 热区 */
  margin: 4px 0 0;
  background: transparent;
  cursor: pointer;
}

.slider::-webkit-slider-runnable-track {
  height: 8px; /* §5.1：6-8px */
  border-radius: 999px;
  background: linear-gradient(to right, var(--accent) var(--fill), var(--track) var(--fill));
}

.slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 22px; /* §5.1：手柄 20-24px 圆点 */
  height: 22px;
  margin-top: -7px; /* (8 - 22) / 2：圆点中心对齐轨道中线 */
  border: none;
  border-radius: 50%;
  background: var(--accent);
}

.slider::-moz-range-track {
  height: 8px;
  border-radius: 999px;
  background: linear-gradient(to right, var(--accent) var(--fill), var(--track) var(--fill));
}

.slider::-moz-range-thumb {
  width: 22px;
  height: 22px;
  border: none;
  border-radius: 50%;
  background: var(--accent);
}

.result-lines {
  margin-top: 8px;
  border-top: 1px solid var(--line);
}

.result-line {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 8px 0;
}

.r-label {
  color: var(--muted-strong);
}

.r-value {
  color: var(--fg);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.hint {
  margin-top: 8px;
  color: var(--muted-strong);
}

.gain {
  color: var(--fg); /* 整句文字保持主色，只有数字用强调色 */
  font-weight: 600;
}

/* 传播点数字：合理的第四处强调色 */
.gain-num {
  color: var(--accent);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
