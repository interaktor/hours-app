<script setup lang="ts">
// /setup 顶部的「10 秒快速估算」：不碰课表也能得到自己的数字。
// 四个滑块 → 点「看我的时间报告 →」时生成 5 条 estimator- 虚拟课程塞进 state.courses，
// 同时写 periodDuration / breakBetweenPeriods / entertainmentHours 三条 assumptions。
// calculator.ts 一行不改：courseHours 走现有公式（节数 × 时长 + (节数-1) × 休息），
// classDays 由逐天模拟的 hasClass 自然得出（周一~周五 = 每周 5 天）。
//
// 展示条件（重点）：只在 courses 为空 或 全是 estimator- 开头的虚拟课程时显示滑块；
// 已有真实课表（非 estimator）时隐藏滑块，改显一行提示，避免一键覆盖真实数据。
import { computed, inject, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { APP_STATE_KEY, ESTIMATOR_ID_PREFIX } from '../composables/useAppState'
import type { Course } from '../types'

const injected = inject(APP_STATE_KEY)
if (!injected) throw new Error('appState 未 provide：检查 App.vue')
const state = injected // 收窄为非空，go() 闭包内不再被判成可空
const router = useRouter()

const ESTIMATOR_DAYS = [1, 2, 3, 4, 5] as const

// 单一事实来源：四个滑块的 label / 范围 / 步长 / 单位 / 小数位
const FIELDS = [
  { key: 'periodsPerDay', label: '平均每天几节课', min: 0, max: 10, step: 1, unit: '节', decimals: 0 },
  { key: 'periodMinutes', label: '一节课多少分钟', min: 30, max: 60, step: 5, unit: '分钟', decimals: 0 },
  { key: 'breakMinutes', label: '课间休息多少分钟', min: 0, max: 20, step: 5, unit: '分钟', decimals: 0 },
  { key: 'entertainmentHours', label: '每天刷手机几小时', min: 0, max: 12, step: 0.5, unit: '小时', decimals: 1 },
] as const

type FieldKey = (typeof FIELDS)[number]['key']

// 把任意值夹到 [min,max] 并吸附到 step 的整数倍（滑块 v-model.number 偶发非步长值时兜底）
function clampSnap(v: number, min: number, max: number, step: number): number {
  const n = Number(v)
  if (!Number.isFinite(n)) return min
  const snapped = Math.round((n - min) / step) * step + min
  return Math.min(max, Math.max(min, snapped))
}

// 回填：从当前 state 读出已有估算值，用户回 /setup 时滑块不重置成默认
const estimatorCourses = state.courses.filter((c) => c.id.startsWith(ESTIMATOR_ID_PREFIX))
const periodsBackfill = estimatorCourses.length
  ? Math.max(...estimatorCourses.map((c) => c.endPeriod))
  : 4

const form = reactive<Record<FieldKey, number>>({
  periodsPerDay: clampSnap(periodsBackfill, 0, 10, 1),
  periodMinutes: clampSnap(state.assumptions.periodDurationMinutes, 30, 60, 5),
  breakMinutes: clampSnap(state.assumptions.breakBetweenPeriodsMinutes, 0, 20, 5),
  entertainmentHours: clampSnap(state.assumptions.entertainmentHoursPerDay, 0, 12, 0.5),
})

// 显示条件：空 或 全是 estimator 虚拟课 → 可估算；否则已有真实课表
const canEstimate = computed(
  () =>
    state.courses.length === 0 ||
    state.courses.every((c) => c.id.startsWith(ESTIMATOR_ID_PREFIX)),
)

function fillOf(f: (typeof FIELDS)[number]): string {
  const p = ((form[f.key] - f.min) / (f.max - f.min)) * 100
  return Math.min(100, Math.max(0, p)) + '%'
}
function valOf(f: (typeof FIELDS)[number]): string {
  return form[f.key].toFixed(f.decimals)
}

function go() {
  // 此按钮只在 canEstimate 时渲染，所以整体替换 courses 绝不会丢真实课表
  const next: Course[] = []
  if (form.periodsPerDay > 0) {
    for (const day of ESTIMATOR_DAYS) {
      next.push({
        id: `${ESTIMATOR_ID_PREFIX}${day}`,
        name: '课程', // 统一叫「课程」，不给用户看细节（手动列表会过滤掉 estimator-）
        dayOfWeek: day,
        startPeriod: 1,
        endPeriod: form.periodsPerDay, // 0 节则不生成这一天（循环不进）
        startWeek: 1,
        // 给考试周留 4 周空隙：课不排进最后 4 周，否则考试周也扣上课时间。
        endWeek: Math.max(1, state.totalWeeksInSemester - 4),
        weekParity: 'all',
      })
    }
  }
  state.courses = next
  state.assumptions.periodDurationMinutes = form.periodMinutes
  state.assumptions.breakBetweenPeriodsMinutes = form.breakMinutes
  state.assumptions.entertainmentHoursPerDay = form.entertainmentHours
  void router.push('/report')
}

// SetupView 的常驻 CTA 调这个：能估算时先生成虚拟课再跳，已有真实课表就直接跳报告
function goToReport() {
  if (canEstimate.value) go()
  else void router.push('/report')
}

defineExpose({ goToReport })
</script>

<template>
  <div v-if="canEstimate" class="estimator">
    <h2>10 秒快速估算</h2>
    <p class="estimator-sub">不用粘贴课表，拖几下就有个大概数</p>

    <div v-for="f in FIELDS" :key="f.key" class="slider-row">
      <div class="slider-head">
        <span class="slider-label">{{ f.label }}</span>
        <span class="slider-value">{{ valOf(f) }} {{ f.unit }}</span>
      </div>
      <input
        type="range"
        class="slider"
        v-model.number="form[f.key]"
        :min="f.min"
        :max="f.max"
        :step="f.step"
        :style="{ '--fill': fillOf(f) }"
      />
    </div>

    <!-- 滑块手边的主 CTA：拖完直接进报告，不用滚。区块隐藏时（有真实课表）一起消失 -->
    <button type="button" class="go-btn" @click="go()">看我的时间报告 →</button>
  </div>

  <p v-else class="has-real-hint">你已有真实课表数据。想重新快速估算？先到设置里清空。</p>
</template>

<style scoped>
.estimator h2 {
  font-size: 18px;
  margin-bottom: 4px;
}

.estimator-sub {
  color: var(--muted);
  font-size: 0.9em;
  margin-bottom: 16px;
}

.slider-row {
  margin-bottom: 18px;
}

.slider-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 2px;
}

.slider-label {
  color: var(--fg);
}

/* 当前值：tabular-nums 不跳动；强调色只留给主按钮，这里用主文字色 */
.slider-value {
  color: var(--fg);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* 复用 EntertainmentSlider 的轨道 + 手柄样式：--track 底、--accent 填充、22px 圆点手柄 */
.slider {
  -webkit-appearance: none;
  appearance: none;
  display: block;
  width: 100%;
  height: 44px; /* ≥44px 触屏热区 */
  background: transparent;
  cursor: pointer;
}

.slider::-webkit-slider-runnable-track {
  height: 8px;
  border-radius: 999px;
  background: linear-gradient(to right, var(--accent) var(--fill), var(--track) var(--fill));
}

.slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 22px;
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

/* 滑块手边的主 CTA：与 SetupView 底部常驻 .cta-btn 同款，两处按钮同一视觉 */
.go-btn {
  width: 100%;
  margin-top: 8px;
  padding: 12px 16px;
  font: inherit;
  font-weight: 600;
  border: 1px solid var(--accent);
  border-radius: 8px;
  background: var(--accent);
  color: var(--bg);
  cursor: pointer;
}

.has-real-hint {
  color: var(--muted);
  font-size: 0.9em;
}
</style>
