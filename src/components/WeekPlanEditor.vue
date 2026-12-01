<script setup lang="ts">
import { computed, inject } from 'vue'
import type { WeekPlan, WeekType } from '../types'
import {
  APP_STATE_KEY,
  isValidTotalWeeks,
  TOTAL_WEEKS_DEFAULT,
  WEEK_TYPE_STUDY_LOAD,
} from '../composables/useAppState'

const injected = inject(APP_STATE_KEY)
if (!injected) throw new Error('appState 未 provide：检查 App.vue')
const state = injected

const WEEK_TYPE_LABEL: Record<WeekType, string> = {
  normal: '普通周',
  training: '实训周',
  exam: '考试周',
  holiday: '假期',
}

const WEEK_TYPE_OPTIONS = (Object.keys(WEEK_TYPE_LABEL) as WeekType[]).map((value) => ({
  value,
  label: WEEK_TYPE_LABEL[value],
}))

const WEEK_TYPE_COLOR: Record<WeekType, string> = {
  normal: '#e5e7eb', // 浅灰
  training: '#bfdbfe', // 浅蓝
  exam: '#fecaca', // 浅红
  holiday: '#bbf7d0', // 浅绿
}

type BandSlot = { type: WeekType | null }

// 只读色带：正好 totalWeeksInSemester 个方块；总额非法返回空
const weekSlots = computed<BandSlot[]>(() => {
  const total = state.totalWeeksInSemester
  if (!isValidTotalWeeks(total)) return []
  const slots: BandSlot[] = []
  let week = 0
  for (const p of state.weekPlans) {
    const n = Number.isInteger(p.count) && p.count >= 1 ? p.count : 0
    for (let i = 0; i < n && week < total; i++, week++) slots.push({ type: p.type })
  }
  for (; week < total; week++) slots.push({ type: null }) // 未排
  return slots
})

const plannedWeeks = computed(() =>
  state.weekPlans.reduce(
    (sum, p) => sum + (Number.isInteger(p.count) && p.count >= 1 ? p.count : 0),
    0,
  ),
)

const totalBarText = computed(() => {
  const total = state.totalWeeksInSemester
  if (!isValidTotalWeeks(total)) return '学期总周数未设置'
  return `已排 ${plannedWeeks.value} / 共 ${total} 周`
})

const totalMismatch = computed(() => {
  const total = state.totalWeeksInSemester
  if (!isValidTotalWeeks(total)) return ''
  const diff = total - plannedWeeks.value
  if (diff === 0) return ''
  return diff > 0 ? `还有 ${diff} 周未排` : `多排了 ${-diff} 周`
})

// 预设里拿 totalWeeks 参与运算，先校验，非法回退默认 20
function safeTotal(): number {
  return isValidTotalWeeks(state.totalWeeksInSemester)
    ? state.totalWeeksInSemester
    : TOTAL_WEEKS_DEFAULT
}

function presetAllNormal() {
  state.weekPlans = [
    { id: crypto.randomUUID(), type: 'normal', count: safeTotal(), studyLoad: WEEK_TYPE_STUDY_LOAD.normal },
  ]
}

function presetExam(examWeeks: number) {
  const total = safeTotal()
  const normalWeeks = total - examWeeks
  if (normalWeeks <= 0) return
  state.weekPlans = [
    { id: crypto.randomUUID(), type: 'normal', count: normalWeeks, studyLoad: WEEK_TYPE_STUDY_LOAD.normal },
    { id: crypto.randomUUID(), type: 'exam', count: examWeeks, studyLoad: WEEK_TYPE_STUDY_LOAD.exam },
  ]
}

function onTypeChange(plan: WeekPlan) {
  plan.studyLoad = WEEK_TYPE_STUDY_LOAD[plan.type]
}

function onCountChange(plan: WeekPlan) {
  if (!Number.isInteger(plan.count) || plan.count < 1) {
    plan.count = 1
  }
}

function addPlan() {
  state.weekPlans.push({
    id: crypto.randomUUID(),
    type: 'normal',
    count: 1,
    studyLoad: WEEK_TYPE_STUDY_LOAD.normal,
  })
}

function removePlan(id: string) {
  if (state.weekPlans.length <= 1) return
  state.weekPlans = state.weekPlans.filter((p) => p.id !== id)
}
</script>

<template>
  <section class="week-plan-editor">
    <h2>周类型</h2>

    <div class="presets">
      <button type="button" @click="presetAllNormal">全部普通</button>
      <button v-if="state.totalWeeksInSemester > 4" type="button" @click="presetExam(4)">
        普通 {{ state.totalWeeksInSemester - 4 }} + 考试 4
      </button>
      <button v-if="state.totalWeeksInSemester > 2" type="button" @click="presetExam(2)">
        普通 {{ state.totalWeeksInSemester - 2 }} + 考试 2
      </button>
    </div>

    <div class="band">
      <span
        v-for="(slot, i) in weekSlots"
        :key="i"
        class="band-cell"
        :class="{ unassigned: slot.type === null }"
        :style="slot.type ? { background: WEEK_TYPE_COLOR[slot.type] } : {}"
        :title="`第 ${i + 1} 周 · ${slot.type ? WEEK_TYPE_LABEL[slot.type] : '未排'}`"
      ></span>
    </div>

    <p :class="['total-bar', { mismatch: totalMismatch }]">
      {{ totalBarText }}<span v-if="totalMismatch"> · {{ totalMismatch }}</span>
    </p>

    <ul class="plan-list">
      <li v-for="plan in state.weekPlans" :key="plan.id">
        <select v-model="plan.type" @change="onTypeChange(plan)">
          <option v-for="o in WEEK_TYPE_OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
        <input type="number" v-model.number="plan.count" :min="1" @change="onCountChange(plan)" />
        <span>周</span>
        <button
          type="button"
          :disabled="state.weekPlans.length === 1"
          title="至少要保留一段"
          @click="removePlan(plan.id)"
        >
          删
        </button>
      </li>
    </ul>

    <button type="button" class="add-plan" @click="addPlan">+ 添加一段</button>
  </section>
</template>

<style scoped>
.week-plan-editor {
}

.week-plan-editor h2 {
  font-size: 18px;
  margin-bottom: 12px;
}

.presets {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}

/* 次按钮：预设快捷 */
.presets button {
  padding: 6px 12px;
  font: inherit;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
  color: var(--fg);
  cursor: pointer;
}

.band {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(10px, 1fr));
  gap: 3px;
  margin-bottom: 8px;
}

.band-cell {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 3px;
  border: 1px solid var(--line);
}

.band-cell.unassigned {
  background: var(--bg);
  border-style: dashed;
}

.total-bar {
  font-size: 0.9em;
  color: var(--fg);
  margin-bottom: 12px;
}

.total-bar.mismatch {
  color: var(--danger);
  font-weight: 600;
}

.plan-list {
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.plan-list li {
  display: flex;
  align-items: center;
  gap: 8px;
}

.plan-list select,
.plan-list input[type='number'] {
  padding: 6px 8px;
  font: inherit;
  background: var(--track);
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--fg);
}

.plan-list select:focus,
.plan-list input:focus {
  border-color: var(--accent);
  outline: none;
}

.plan-list input[type='number'] {
  width: 64px;
}

/* 次按钮：删 */
.plan-list button {
  padding: 4px 10px;
  font: inherit;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
  color: var(--fg);
  cursor: pointer;
}

.plan-list button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* 主按钮：添加一段 */
.add-plan {
  margin-top: 8px;
  padding: 6px 12px;
  font: inherit;
  border: 1px solid var(--accent);
  border-radius: 6px;
  background: var(--accent);
  color: var(--bg);
  cursor: pointer;
}
</style>
