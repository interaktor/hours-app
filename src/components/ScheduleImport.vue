<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import type { Course, WeekParity } from '../types'
import { APP_STATE_KEY } from '../composables/useAppState'
import { parseSchedule, type ParsedCourse } from '../utils/parser'

const injected = inject(APP_STATE_KEY)
if (!injected) throw new Error('appState 未 provide：检查 App.vue')
const state = injected

const WEEKDAY_OPTIONS = [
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

interface PreviewItem {
  selected: boolean
  dayOfWeek: number
  startPeriod: number
  endPeriod: number
  startWeek: number
  endWeek: number
  weekParity: WeekParity
  name: string
  location: string
  line: number
  error?: string
}

const open = ref(state.courses.length === 0) // 无课程时默认展开，粘贴导入是最优路径
const rawText = ref('')
const preview = ref<PreviewItem[]>([])
const errors = ref<string[]>([])
const warnings = ref<string[]>([])
const recognizedCount = ref(0)
const importError = ref('')
// 导入成功反馈：显示「已导入 N 门 · M 周 → 查看报告 →」，引导用户立刻看结果
const lastImport = ref<{ count: number; weeks: number } | null>(null)

// parser 能识别的标准三行格式示例（严格照抄）：供「填入示例课表」一键填充后直接走现有解析流程
const SAMPLE_SCHEDULE_TEXT = `星期一
1-2节(1-16周)
高等数学
教A101
星期三
3-4节(2-18周|双周)
大学英语
教B203
星期五
5-6节(1-19周)
体育
操场`

// 解析失败任一形态（没识别到 / 有错误行）都给灰字兜底引导
const showParseHelp = computed(() => !!importError.value || errors.value.length > 0)

function toPreview(p: ParsedCourse): PreviewItem {
  return {
    selected: true,
    dayOfWeek: p.dayOfWeek,
    startPeriod: p.startPeriod,
    endPeriod: p.endPeriod,
    startWeek: p.startWeek,
    endWeek: p.endWeek,
    weekParity: p.weekParity,
    name: p.name,
    location: p.location ?? '',
    line: p.line,
  }
}

function doParse() {
  lastImport.value = null // 重新解析时清掉上次的成功反馈
  const result = parseSchedule(rawText.value)
  preview.value = result.courses.map(toPreview)
  errors.value = result.errors
  warnings.value = result.warnings
  recognizedCount.value = result.courses.length
  importError.value =
    result.courses.length === 0 && result.errors.length === 0
      ? '没识别到课表，确认复制的是表格内容'
      : ''
}

// 一键填入示例文本并复用现有解析流程：不写新解析逻辑、不自动导入（避免覆盖用户真实课表）
function fillSampleAndParse() {
  rawText.value = SAMPLE_SCHEDULE_TEXT
  doParse()
}

// 唯一守门：导入前逐条校验，别让 ''/'-'/NaN 流进 courses
function validateItem(it: PreviewItem): string | null {
  if (!it.name.trim()) return '课名不能为空'
  if (!Number.isInteger(it.startPeriod) || !Number.isInteger(it.endPeriod)) return '节次必须是整数'
  if (it.startPeriod < 1 || it.startPeriod > 14 || it.endPeriod < 1 || it.endPeriod > 14) return '节次须在 1-14'
  if (it.endPeriod < it.startPeriod) return '结束节不能小于起始节'
  if (!Number.isInteger(it.startWeek) || !Number.isInteger(it.endWeek)) return '周次必须是整数'
  if (it.startWeek < 1 || it.endWeek < 1) return '周次须 ≥ 1'
  if (it.endWeek < it.startWeek) return '结束周不能小于起始周'
  return null
}

function toCourse(it: PreviewItem): Course {
  const location = it.location.trim()
  return {
    id: crypto.randomUUID(),
    name: it.name.trim(),
    dayOfWeek: it.dayOfWeek,
    startPeriod: it.startPeriod,
    endPeriod: it.endPeriod,
    startWeek: it.startWeek,
    endWeek: it.endWeek,
    weekParity: it.weekParity,
    ...(location ? { location } : {}), // 教室为空不写 key
  }
}

function confirmImport() {
  if (!preview.value.length) return

  // 逐条校验勾选项：非法标红跳过，合法才写入
  const validItems: PreviewItem[] = []
  for (const item of preview.value) {
    if (!item.selected) {
      item.error = undefined
      continue
    }
    item.error = validateItem(item) ?? undefined
    if (!item.error) validItems.push(item)
  }

  if (validItems.length === 0) {
    importError.value = '没有可导入的合法条目，请修正标红的行'
    return
  }

  const existing = state.courses.length
  if (existing > 0 && !window.confirm(`这会覆盖现有 ${existing} 门课程，并导入你勾选的 ${validItems.length} 条`)) {
    return
  }

  state.courses = validItems.map(toCourse) // 整体替换（勾选条目），不追加
  state.rawInput = rawText.value // 存原始文本（含 Tab 和空行）
  importError.value = ''
  lastImport.value = { count: validItems.length, weeks: state.totalWeeksInSemester }
}
</script>

<template>
  <section class="schedule-import">
    <button type="button" class="import-toggle" @click="open = !open">
      粘贴课表导入 <span class="chevron">{{ open ? '▾' : '▸' }}</span>
    </button>
    <p class="import-hint">想要更精确？粘贴完整课表可以精确到单双周和考试周</p>

    <div v-if="open" class="import-body">
      <textarea v-model="rawText" rows="8" placeholder="从教务系统复制课表粘贴到这里，或点下方『填入示例课表』看格式"></textarea>

      <div class="btn-row">
        <button type="button" class="parse-btn" @click="doParse">解析</button>
        <button type="button" class="sample-btn" @click="fillSampleAndParse">填入示例课表</button>
      </div>

      <p v-if="importError" class="import-error">{{ importError }}</p>
      <p v-if="errors.length" class="errors">
        <span v-for="e in errors" :key="e">{{ e }}</span>
      </p>
      <p v-if="showParseHelp" class="parse-help">可以点『填入示例课表』看看能被识别的格式，或者用上面的快速估算。</p>

      <template v-if="preview.length">
        <p class="recognized">识别到 {{ recognizedCount }} 条</p>
        <p v-if="warnings.length" class="warnings">
          <span v-for="w in warnings" :key="w">{{ w }}</span>
        </p>

        <div class="table-wrap">
          <table class="preview-table">
            <thead>
              <tr>
                <th>选</th>
                <th>课名</th>
                <th>星期</th>
                <th>节次</th>
                <th>周次</th>
                <th>单双周</th>
                <th>教室</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in preview"
                :key="item.line"
                :class="{ invalid: item.error }"
                :title="item.error || ''"
              >
                <td><input type="checkbox" v-model="item.selected" /></td>
                <td><input type="text" v-model="item.name" /></td>
                <td>
                  <select v-model="item.dayOfWeek">
                    <option v-for="d in WEEKDAY_OPTIONS" :key="d.value" :value="d.value">{{ d.label }}</option>
                  </select>
                </td>
                <td>
                  <div class="range">
                    <input type="number" v-model.number="item.startPeriod" :min="1" :max="14" />
                    <span>-</span>
                    <input type="number" v-model.number="item.endPeriod" :min="1" :max="14" />
                  </div>
                </td>
                <td>
                  <div class="range">
                    <input type="number" v-model.number="item.startWeek" :min="1" />
                    <span>-</span>
                    <input type="number" v-model.number="item.endWeek" :min="1" />
                  </div>
                </td>
                <td>
                  <select v-model="item.weekParity">
                    <option v-for="p in WEEK_PARITY_OPTIONS" :key="p.value" :value="p.value">{{ p.label }}</option>
                  </select>
                </td>
                <td><input type="text" v-model="item.location" /></td>
              </tr>
            </tbody>
          </table>
        </div>

        <p v-if="preview.some((it) => it.error)" class="row-error">
          标红的行未通过校验，导入时会被跳过（悬停查看原因）
        </p>

        <button type="button" class="confirm-btn" @click="confirmImport">确认导入</button>

        <p v-if="lastImport" class="import-ok">
          已导入 {{ lastImport.count }} 门课程 · {{ lastImport.weeks }} 周
          <RouterLink to="/report" class="to-report-link">→ 查看报告 →</RouterLink>
        </p>
      </template>
    </div>
  </section>
</template>

<style scoped>
.schedule-import {
}

.import-toggle {
  width: 100%;
  padding: 12px;
  font: inherit;
  text-align: left;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--track);
  color: var(--fg);
  cursor: pointer;
}

.chevron {
  float: right;
  color: var(--muted);
}

.import-hint {
  color: var(--muted);
  font-size: 0.85em;
  margin: 6px 0 0;
}

.import-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 10px;
}

.import-body textarea {
  width: 100%;
  padding: 12px;
  font: inherit;
  background: var(--track);
  border: 1px solid var(--line);
  border-radius: 8px;
  color: var(--fg);
  resize: vertical;
}

.import-body textarea:focus {
  border-color: var(--accent);
  outline: none;
}

/* 主按钮：解析 / 确认导入 */
.parse-btn,
.confirm-btn {
  align-self: flex-start;
  padding: 8px 16px;
  font: inherit;
  border: 1px solid var(--accent);
  border-radius: 6px;
  background: var(--accent);
  color: var(--bg);
  cursor: pointer;
}

/* 解析 / 填入示例 并排：375px 下不挤成两行错位 */
.btn-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

/* 次要按钮：描边 + 透明底，只用现有变量不新增颜色，弱于主按钮 */
.sample-btn {
  padding: 8px 16px;
  font: inherit;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: transparent;
  color: var(--fg);
  cursor: pointer;
}

/* 解析失败兜底引导：灰字小字 */
.parse-help {
  color: var(--muted);
  font-size: 0.8em;
  margin: 0;
}

.import-error {
  color: var(--danger);
}

.recognized {
  font-weight: 600;
  color: var(--muted);
}

.errors {
  color: var(--danger);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.85em;
}

.warnings {
  color: var(--muted);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.85em;
}

.table-wrap {
  overflow-x: auto;
}

.preview-table {
  border-collapse: collapse;
  min-width: 640px;
  background: transparent;
}

.preview-table th {
  color: var(--muted);
}

.preview-table th,
.preview-table td {
  border: 1px solid var(--line);
  padding: 4px 6px;
  white-space: nowrap;
}

.preview-table input,
.preview-table select {
  padding: 4px 6px;
  font: inherit;
  background: var(--track);
  border: 1px solid var(--line);
  border-radius: 4px;
  color: var(--fg);
}

.preview-table input:focus,
.preview-table select:focus {
  border-color: var(--accent);
  outline: none;
}

.preview-table input[type='text'] {
  width: 120px;
}

.preview-table input[type='number'] {
  width: 44px;
}

.preview-table tr.invalid td {
  background: color-mix(in srgb, var(--danger) 15%, transparent);
}

.range {
  display: flex;
  align-items: center;
  gap: 4px;
}

.row-error {
  color: var(--danger);
  font-size: 0.85em;
}

/* 导入成功反馈：主文字 + 可点的报告跳转链 */
.import-ok {
  margin: 4px 0 0;
  color: var(--fg);
  font-size: 0.9em;
}

.to-report-link {
  margin-left: 8px;
  color: var(--accent);
  font-weight: 600;
  text-decoration: none;
}

.to-report-link:hover {
  text-decoration: underline;
}
</style>
