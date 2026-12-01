<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import type { Course, WeekParity } from '../types'
import { APP_STATE_KEY, ESTIMATOR_ID_PREFIX, isValidTotalWeeks } from '../composables/useAppState' // estimator- 虚拟课不在手动列表里展示（不给用户看细节）

const injected = inject(APP_STATE_KEY)
if (!injected) throw new Error('appState 未 provide：检查 App.vue')
const state = injected // 收窄为非空，闭包内不再被判成可空

const FALLBACK_END_WEEK = 18 // 仅当 state.totalWeeksInSemester 非法时兜底

// 读真实总周数；非法回退 18（只影响新建默认值，不动已存课程）
function safeTotalWeeks(): number {
  return isValidTotalWeeks(state.totalWeeksInSemester)
    ? state.totalWeeksInSemester
    : FALLBACK_END_WEEK
}

const PERIOD_RANGE = Array.from({ length: 14 }, (_, i) => i + 1)

const WEEKDAYS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 7, label: '周日' },
] as const

const WEEK_PARITY_OPTIONS = [
  { value: 'all', label: '每周' },
  { value: 'odd', label: '单周' },
  { value: 'even', label: '双周' },
] as const

const WEEK_PARITY_LABEL: Record<WeekParity, string> = {
  all: '每周',
  odd: '单周',
  even: '双周',
}

interface DraftCourse {
  name: string
  dayOfWeek: number
  startPeriod: number
  endPeriod: number
  startWeek: number
  endWeek: number
  weekParity: WeekParity
  location: string
  teacher: string
}

function emptyDraft(): DraftCourse {
  return {
    name: '',
    dayOfWeek: 1,
    startPeriod: 1,
    endPeriod: 2,
    startWeek: 1,
    endWeek: safeTotalWeeks(),
    weekParity: 'all',
    location: '',
    teacher: '',
  }
}

const draft = ref<DraftCourse>(emptyDraft())
const editingId = ref<string | null>(null)
const errorMsg = ref('')

function weekdayLabel(d: number): string {
  return WEEKDAYS.find((w) => w.value === d)?.label ?? ''
}

// 手动列表只展示真实课程：estimator- 虚拟课由快速估算区块管理，不在这里露出细节
const sortedCourses = computed(() =>
  [...state.courses]
    .filter((c) => !c.id.startsWith(ESTIMATOR_ID_PREFIX))
    .sort((a, b) => (a.dayOfWeek !== b.dayOfWeek ? a.dayOfWeek - b.dayOfWeek : a.startPeriod - b.startPeriod)),
)

function courseLine(c: Course): string {
  return `${weekdayLabel(c.dayOfWeek)} ${c.startPeriod}-${c.endPeriod}节 · ${c.name} · ${c.startWeek}-${c.endWeek}周 · ${WEEK_PARITY_LABEL[c.weekParity]}`
}

function validate(): string | null {
  const d = draft.value
  // 数字输入会返回 '' 或 '-'，Number.isInteger 一并拦住（NaN/字符串/小数都过不了）
  if (!Number.isInteger(d.startWeek) || !Number.isInteger(d.endWeek)) return '周次必须是整数'
  if (!d.name.trim()) return '课名不能为空'
  if (d.startPeriod < 1 || d.startPeriod > 14 || d.endPeriod < 1 || d.endPeriod > 14) {
    return '节次须在 1-14'
  }
  if (d.endPeriod < d.startPeriod) return '结束节不能小于起始节'
  const maxWeek = safeTotalWeeks()
  if (d.startWeek < 1 || d.startWeek > maxWeek || d.endWeek < 1 || d.endWeek > maxWeek) {
    return `周次须在 1-${maxWeek}`
  }
  if (d.endWeek < d.startWeek) return '结束周不能小于起始周'
  return null
}

function resetForm() {
  draft.value = emptyDraft()
  editingId.value = null
  errorMsg.value = ''
}

function save() {
  const err = validate()
  if (err) {
    errorMsg.value = err
    return
  }

  const location = draft.value.location.trim()
  const teacher = draft.value.teacher.trim()

  const data: Omit<Course, 'id'> = {
    name: draft.value.name.trim(),
    dayOfWeek: draft.value.dayOfWeek,
    startPeriod: draft.value.startPeriod,
    endPeriod: draft.value.endPeriod,
    startWeek: draft.value.startWeek,
    endWeek: draft.value.endWeek,
    weekParity: draft.value.weekParity,
  }
  // 可选字段：留空不写 key，不存空字符串 ""
  if (location) data.location = location
  if (teacher) data.teacher = teacher

  if (editingId.value) {
    // 整体替换元素，缺的 key 自然消失（Object.assign 会让清空的可选字段残留旧值）
    const idx = state.courses.findIndex((c) => c.id === editingId.value)
    if (idx !== -1) state.courses[idx] = { id: editingId.value, ...data }
  } else {
    state.courses.push({ id: crypto.randomUUID(), ...data })
  }

  resetForm()
}

function startEdit(course: Course) {
  editingId.value = course.id
  // 拷贝，不直接绑 state.courses 里的对象，避免未保存就改到列表 / 取消回不去
  draft.value = {
    name: course.name,
    dayOfWeek: course.dayOfWeek,
    startPeriod: course.startPeriod,
    endPeriod: course.endPeriod,
    startWeek: course.startWeek,
    endWeek: course.endWeek,
    weekParity: course.weekParity,
    location: course.location ?? '',
    teacher: course.teacher ?? '',
  }
  errorMsg.value = ''
}

function cancelEdit() {
  resetForm()
}

function removeCourse(id: string) {
  if (!window.confirm('确认删除这门课？')) return
  state.courses = state.courses.filter((c) => c.id !== id)
  if (editingId.value === id) resetForm() // 删除正在编辑的课 → 退出编辑态
}
</script>

<template>
  <section class="course-input">
    <h2>手动添加课程</h2>

    <form class="course-form" @submit.prevent="save">
      <label class="row">
        <span class="row-label">课名</span>
        <input type="text" v-model="draft.name" placeholder="如：高等数学" />
      </label>

      <div class="row">
        <span class="row-label">星期</span>
        <div class="group">
          <button
            type="button"
            v-for="w in WEEKDAYS"
            :key="w.value"
            :class="['chip', { active: draft.dayOfWeek === w.value }]"
            @click="draft.dayOfWeek = w.value"
          >
            {{ w.label }}
          </button>
        </div>
      </div>

      <div class="row">
        <span class="row-label">节次</span>
        <select v-model="draft.startPeriod">
          <option v-for="n in PERIOD_RANGE" :key="n" :value="n">第{{ n }}节</option>
        </select>
        <span>到</span>
        <select v-model="draft.endPeriod">
          <option v-for="n in PERIOD_RANGE" :key="n" :value="n">第{{ n }}节</option>
        </select>
      </div>

      <div class="row">
        <span class="row-label">周次</span>
        <input type="number" v-model.number="draft.startWeek" :min="1" :max="state.totalWeeksInSemester" />
        <span>到</span>
        <input type="number" v-model.number="draft.endWeek" :min="1" :max="state.totalWeeksInSemester" />
      </div>

      <div class="row">
        <span class="row-label">单双周</span>
        <div class="group">
          <button
            type="button"
            v-for="p in WEEK_PARITY_OPTIONS"
            :key="p.value"
            :class="['chip', { active: draft.weekParity === p.value }]"
            @click="draft.weekParity = p.value"
          >
            {{ p.label }}
          </button>
        </div>
      </div>

      <label class="row">
        <span class="row-label">教室</span>
        <input type="text" v-model="draft.location" placeholder="选填" />
      </label>

      <label class="row">
        <span class="row-label">老师</span>
        <input type="text" v-model="draft.teacher" placeholder="选填" />
      </label>

      <p v-if="errorMsg" class="error">{{ errorMsg }}</p>

      <div class="actions">
        <button type="submit">{{ editingId ? '保存' : '添加' }}</button>
        <button v-if="editingId" type="button" @click="cancelEdit">取消</button>
      </div>
    </form>

    <ul v-if="sortedCourses.length" class="course-list">
      <li v-for="course in sortedCourses" :key="course.id">
        <span class="course-text">{{ courseLine(course) }}</span>
        <span class="course-actions">
          <button type="button" @click="startEdit(course)">改</button>
          <button type="button" @click="removeCourse(course.id)">删</button>
        </span>
      </li>
    </ul>
    <p v-else class="empty">还没有课程，用上面的表单添加第一门课。</p>
  </section>
</template>

<style scoped>
.course-input {
}

.course-input h2 {
  font-size: 18px;
  margin-bottom: 12px;
}

.course-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.row-label {
  min-width: 56px;
  color: var(--fg);
}

.course-form input[type='text'],
.course-form input[type='number'],
.course-form select {
  padding: 6px 8px;
  font: inherit;
  background: var(--track);
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--fg);
}

.course-form input:focus,
.course-form select:focus {
  border-color: var(--accent);
  outline: none;
}

.course-form input[type='text'] {
  width: 160px;
}

.course-form input[type='number'] {
  width: 64px;
}

.group {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.chip {
  padding: 6px 10px;
  font: inherit;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
  color: var(--fg);
  cursor: pointer;
}

.chip.active {
  background: var(--fg);
  border-color: var(--fg);
  color: var(--bg);
}

.error {
  color: var(--danger);
}

.actions {
  display: flex;
  gap: 10px;
}

/* 主按钮：添加 / 保存 */
.actions button[type='submit'] {
  padding: 8px 16px;
  font: inherit;
  border: 1px solid var(--accent);
  border-radius: 6px;
  background: var(--accent);
  color: var(--bg);
  cursor: pointer;
}

/* 次按钮：取消 */
.actions button[type='button'] {
  padding: 8px 16px;
  font: inherit;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
  color: var(--fg);
  cursor: pointer;
}

.course-list {
  list-style: none;
  margin-top: 16px;
}

.course-list li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid var(--line);
}

.course-actions {
  display: flex;
  gap: 6px;
}

.course-actions button {
  padding: 4px 10px;
  font: inherit;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
  color: var(--fg);
  cursor: pointer;
}

.empty {
  color: var(--muted);
  margin-top: 16px;
}
</style>
