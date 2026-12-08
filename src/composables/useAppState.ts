import { reactive, watch, type InjectionKey } from 'vue'
import type { AppState, Assumptions, WeekPlan, WeekType } from '../types'

export const STORAGE_KEY = 'hours-app-v1'
export const APP_STATE_KEY: InjectionKey<AppState> = Symbol('appState')

// 快速估算生成的虚拟课程 id 前缀：手动列表 / 展示条件都用它判断是不是「估算课」
export const ESTIMATOR_ID_PREFIX = 'estimator-'

const DEFAULT_ASSUMPTIONS: Assumptions = {
  sleepHoursPerDay: 7,
  mealMinutesPerDay: 90,
  commuteMinutesOneWay: 20,
  entertainmentHoursPerDay: 3,
  studyHoursPerDayPeak: 8,
  periodDurationMinutes: 45,
  breakBetweenPeriodsMinutes: 10,
  firstPeriodStartHour: 8,
}

// 单一事实来源：表单渲染、min/max、clamp 全部读这一份，避免三处漂移
export const ASSUMPTION_FIELDS = [
  { key: 'sleepHoursPerDay', label: '每天睡眠', unit: '小时', min: 0, max: 24, step: 0.5 },
  { key: 'mealMinutesPerDay', label: '每天吃饭', unit: '分钟', min: 0, max: 300, step: 5 },
  { key: 'commuteMinutesOneWay', label: '单程通勤', unit: '分钟', min: 0, max: 180, step: 5 },
  { key: 'entertainmentHoursPerDay', label: '每天娱乐', unit: '小时', min: 0, max: 12, step: 0.5 },
  { key: 'studyHoursPerDayPeak', label: '考试周复习', unit: '小时', min: 0, max: 24, step: 0.5 },
  { key: 'periodDurationMinutes', label: '每节课时长', unit: '分钟', min: 30, max: 60, step: 5 },
  { key: 'breakBetweenPeriodsMinutes', label: '节间休息', unit: '分钟', min: 0, max: 30, step: 5 },
  { key: 'firstPeriodStartHour', label: '第一节开始', unit: '时', min: 0, max: 23, step: 1 },
] as const

export const DEFAULT_SEMESTER_START_DATE = '2026-08-31' // 第 1 教学周的周一

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

// 学期开学日必须是合法 ISO 日期；清空/非法回退默认值。
// 它是 §6.1 周次与 dateLabel 的计算地基，比任何假设值都关键。
export function isValidSemesterStartDate(v: string): boolean {
  return ISO_DATE.test(v) && !Number.isNaN(Date.parse(v))
}

// 学期总周数：单一事实来源，表单 min/max、校验、默认值都用这一份
export const TOTAL_WEEKS_DEFAULT = 20
export const TOTAL_WEEKS_MIN = 1
export const TOTAL_WEEKS_MAX = 30

export function isValidTotalWeeks(v: number): boolean {
  return Number.isInteger(v) && v >= TOTAL_WEEKS_MIN && v <= TOTAL_WEEKS_MAX
}

// 周类型 → 复习强度（本步不可调；想调松紧用 Assumptions.studyHoursPerDayPeak）
export const WEEK_TYPE_STUDY_LOAD: Record<WeekType, number> = {
  normal: 0,
  training: 0,
  exam: 0.6,
  holiday: 0,
}

// 默认给考试周留的周数：新用户第一眼就要看到「复习备考」维度（studyLoad > 0），
// 否则全是 normal 周 → studyLoad 恒 0 → 复习备考 0h，直接伤害可信度。
const EXAM_WEEKS_DEFAULT = 4

// 默认周计划：普通周 + 末尾 4 周考试周，合计 == totalWeeks（首开即合法，不被 expandWeekPlans 截断丢段）。
// totalWeeks <= 4 时没有空间留给考试周，退回单段 normal（避免负数 / 超排）。
function makeDefaultWeekPlans(total: number): WeekPlan[] {
  if (total <= EXAM_WEEKS_DEFAULT) {
    return [{ id: crypto.randomUUID(), type: 'normal', count: total, studyLoad: WEEK_TYPE_STUDY_LOAD.normal }]
  }
  return [
    { id: crypto.randomUUID(), type: 'normal', count: total - EXAM_WEEKS_DEFAULT, studyLoad: WEEK_TYPE_STUDY_LOAD.normal },
    { id: crypto.randomUUID(), type: 'exam', count: EXAM_WEEKS_DEFAULT, studyLoad: WEEK_TYPE_STUDY_LOAD.exam },
  ]
}

// 判断 weekPlans 是否仍是「默认形状」（用户没手动改过）：
// 只有默认形状才在总周数变化时自动同步，否则不静默覆盖用户排好的周计划。
function isDefaultWeekPlans(plans: WeekPlan[], total: number): boolean {
  if (total <= EXAM_WEEKS_DEFAULT) {
    return plans.length === 1 && plans[0].type === 'normal' && plans[0].count === total
  }
  return (
    plans.length === 2 &&
    plans[0].type === 'normal' &&
    plans[0].count === total - EXAM_WEEKS_DEFAULT &&
    plans[1].type === 'exam' &&
    plans[1].count === EXAM_WEEKS_DEFAULT
  )
}

// 导出：/settings 的「清空数据」用它重置单例；首次 load / 版本不符 / JSON 损坏也复用这一份
export function makeDefaultState(): AppState {
  return {
    version: 1,
    semesterStartDate: DEFAULT_SEMESTER_START_DATE,
    totalWeeksInSemester: TOTAL_WEEKS_DEFAULT,
    courses: [],
    weekPlans: makeDefaultWeekPlans(TOTAL_WEEKS_DEFAULT),
    assumptions: { ...DEFAULT_ASSUMPTIONS },
    // rawInput 先不填（可选字段，省略）
  }
}

function save(state: AppState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
}

function load(): AppState {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) {
    const fresh = makeDefaultState()
    save(fresh) // 首次：默认值立即落库
    return fresh
  }
  try {
    const parsed = JSON.parse(raw) as AppState
    if (parsed.version !== 1) {
      const fresh = makeDefaultState()
      save(fresh) // version 不匹配：丢旧数据，写默认，不做迁移
      return fresh
    }
    // 字段兜底：防御缺失字段（后续字段演进时）
    const merged: AppState = {
      ...makeDefaultState(),
      ...parsed,
      assumptions: { ...DEFAULT_ASSUMPTIONS, ...parsed.assumptions },
    }
    // 脏数据从 localStorage 回来也要兜底：clamp 假设 + 校验开学日 + 校验总周数
    clampAssumptions(merged.assumptions)
    if (!isValidSemesterStartDate(merged.semesterStartDate)) {
      merged.semesterStartDate = DEFAULT_SEMESTER_START_DATE
    }
    if (!isValidTotalWeeks(merged.totalWeeksInSemester)) {
      merged.totalWeeksInSemester = TOTAL_WEEKS_DEFAULT
    }
    // 数组字段可能是 null/undefined（脏数据），Array.isArray 挡住，否则 .length 会 TypeError
    if (!Array.isArray(merged.courses)) merged.courses = []
    if (!Array.isArray(merged.weekPlans)) merged.weekPlans = []
    if (merged.weekPlans.length === 0) {
      merged.weekPlans = makeDefaultWeekPlans(merged.totalWeeksInSemester)
    }
    return merged
  } catch {
    const fresh = makeDefaultState()
    save(fresh) // JSON 损坏：用默认值
    return fresh
  }
}

// 数字输入会污染 state（空串 '' 当 0、'-' 变 NaN），逐字段校验：
// Number.isFinite 且落在 [min,max] 内才保留，否则回退该字段默认值
export function clampAssumptions(a: Assumptions): void {
  for (const field of ASSUMPTION_FIELDS) {
    const value = a[field.key]
    if (!Number.isFinite(value) || value < field.min || value > field.max) {
      a[field.key] = DEFAULT_ASSUMPTIONS[field.key]
    }
  }
}

let singleton: AppState | null = null

// 模块级单例：调多少次都返回同一份 state，避免出现两份状态
export function useAppState(): AppState {
  if (!singleton) {
    singleton = reactive(load())
    // 持久化节流（§7 决策 3）：拖滑块等高频改动时 300ms 只写一次 localStorage，
    // 避免 60fps 下每帧 JSON.stringify(整个 state) 的同步 IO 掉帧。内存 state 每帧照常更新，只拖持久化。
    let saveTimer: number | null = null
    watch(
      singleton,
      () => {
        if (saveTimer !== null) return
        saveTimer = window.setTimeout(() => {
          saveTimer = null
          save(singleton!)
        }, 300)
      },
      { deep: true },
    )
    // 离开页面前强制 flush：只有存在待落盘改动（saveTimer 未触发）才写，
    // 不能无条件写——否则 reload 注入数据时 pagehide 会把旧 state 写回 localStorage 覆盖注入值。
    const flushSave = () => {
      if (saveTimer !== null) {
        window.clearTimeout(saveTimer)
        saveTimer = null
        save(singleton!)
      }
    }
    window.addEventListener('pagehide', flushSave)
    window.addEventListener('beforeunload', flushSave)
    // 后台标签页的 setTimeout 可能被浏览器冻结，切后台时立即 flush，堵住「拖完就切走」的丢档窗口
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushSave()
    })

    // totalWeeksInSemester 变化时：若 weekPlans 仍是默认形状（用户没手动改过），
    // 重建为新总周数对应的默认计划（普通 + 末尾 4 考试周），保证合计始终 == 总周数、不超排。
    // 用户手动改过（形状不符）则不动，不静默覆盖排好的周计划。
    let prevTotal = singleton.totalWeeksInSemester
    watch(
      () => singleton!.totalWeeksInSemester,
      (newTotal) => {
        if (!isValidTotalWeeks(newTotal)) return // 只对合法新值同步，''/'-' 不污染
        if (isDefaultWeekPlans(singleton!.weekPlans, prevTotal)) {
          singleton!.weekPlans = makeDefaultWeekPlans(newTotal)
        }
        prevTotal = newTotal
      },
    )
  }
  return singleton
}
