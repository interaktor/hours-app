// 导入数据的唯一守门：任何一条不过就整份拒绝，绝不允许半截数据进 state。
// 校验口径全部复用 useAppState 的单一事实来源（ASSUMPTION_FIELDS / isValidSemesterStartDate / isValidTotalWeeks），
// 这里不许另写一套 min/max 或日期/周数判定。
import type { Assumptions, AppState, Course, WeekParity, WeekPlan, WeekType } from '../types'
import { ASSUMPTION_FIELDS, isValidSemesterStartDate, isValidTotalWeeks } from '../composables/useAppState'

export type ValidateResult =
  | { ok: true; state: AppState }
  | { ok: false; error: string }

const WEEK_PARITIES: WeekParity[] = ['all', 'odd', 'even']
const WEEK_TYPES: WeekType[] = ['normal', 'training', 'exam', 'holiday']

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim() !== ''
}

// 校验一门课的必填字段（location/teacher 可选，不强求）。返回 null = 通过，否则具体错误。
function validateCourse(c: unknown, index: number): string | null {
  if (typeof c !== 'object' || c === null || Array.isArray(c)) {
    return `第 ${index + 1} 门课程不是对象`
  }
  const o = c as Record<string, unknown>
  const where = `第 ${index + 1} 门课程`

  if (!isNonEmptyString(o.id)) return `${where}缺少 id`
  if (!isNonEmptyString(o.name)) return `${where}缺少课名`
  if (typeof o.dayOfWeek !== 'number' || !Number.isInteger(o.dayOfWeek) || o.dayOfWeek < 1 || o.dayOfWeek > 7) {
    return `${where}的星期不合法（应为 1–7 整数）`
  }
  if (typeof o.startPeriod !== 'number' || !Number.isInteger(o.startPeriod) || o.startPeriod < 1 || o.startPeriod > 14) {
    return `${where}的起始节不合法（应为 1–14 整数）`
  }
  if (typeof o.endPeriod !== 'number' || !Number.isInteger(o.endPeriod) || o.endPeriod < 1 || o.endPeriod > 14) {
    return `${where}的结束节不合法（应为 1–14 整数）`
  }
  if ((o.endPeriod as number) < (o.startPeriod as number)) {
    return `${where}的结束节不能小于起始节`
  }
  if (typeof o.startWeek !== 'number' || !Number.isInteger(o.startWeek) || o.startWeek < 1) {
    return `${where}的起始周不合法（应为 ≥1 整数）`
  }
  if (typeof o.endWeek !== 'number' || !Number.isInteger(o.endWeek) || o.endWeek < 1) {
    return `${where}的结束周不合法（应为 ≥1 整数）`
  }
  if ((o.endWeek as number) < (o.startWeek as number)) {
    return `${where}的结束周不能小于起始周`
  }
  if (typeof o.weekParity !== 'string' || !WEEK_PARITIES.includes(o.weekParity as WeekParity)) {
    return `${where}的单双周不合法（应为 每周/单周/双周）`
  }
  return null
}

// 校验一段周计划。weekPlans 是计算引擎的输入，坏元素会静默产出歪数字，必须逐段查。
function validateWeekPlan(p: unknown, index: number): string | null {
  if (typeof p !== 'object' || p === null || Array.isArray(p)) {
    return `第 ${index + 1} 段周计划不是对象`
  }
  const o = p as Record<string, unknown>
  const where = `第 ${index + 1} 段周计划`

  if (!isNonEmptyString(o.id)) return `${where}缺少 id`
  if (typeof o.type !== 'string' || !WEEK_TYPES.includes(o.type as WeekType)) {
    return `${where}的周类型不合法（应为 普通/实训/考试/假期）`
  }
  if (typeof o.count !== 'number' || !Number.isInteger(o.count) || o.count < 1) {
    return `${where}的周数不合法（应为 ≥1 整数）`
  }
  if (typeof o.studyLoad !== 'number' || !Number.isFinite(o.studyLoad) || o.studyLoad < 0 || o.studyLoad > 1) {
    return `${where}的复习强度不合法（应为 0–1）`
  }
  return null
}

export function validateAppState(text: string): ValidateResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return {
      ok: false,
      error:
        '内容不是合法的 JSON。如果是从「下载 .json」得到的文件，请用上面的「选择文件」导入，不要手动打开复制内容——手机复制长文本容易漏字符或把英文引号变成中文引号。',
    }
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: '数据结构不完整：顶层应为对象' }
  }
  const o = parsed as Record<string, unknown>

  if (o.version !== 1) {
    return { ok: false, error: '不是本应用导出的数据（版本不符）' }
  }
  if (!Array.isArray(o.courses)) return { ok: false, error: '数据结构不完整：courses 应为数组' }
  if (!Array.isArray(o.weekPlans)) return { ok: false, error: '数据结构不完整：weekPlans 应为数组' }
  if (typeof o.assumptions !== 'object' || o.assumptions === null || Array.isArray(o.assumptions)) {
    return { ok: false, error: '数据结构不完整：assumptions 应为对象' }
  }

  // courses 逐条校验
  for (let i = 0; i < o.courses.length; i++) {
    const err = validateCourse(o.courses[i], i)
    if (err) return { ok: false, error: err }
  }
  // weekPlans 逐段校验（非空是兜底：空数组会在计算/编辑器里制造红色警告）
  if (o.weekPlans.length === 0) {
    return { ok: false, error: '数据结构不完整：weekPlans 不能为空' }
  }
  for (let i = 0; i < o.weekPlans.length; i++) {
    const err = validateWeekPlan(o.weekPlans[i], i)
    if (err) return { ok: false, error: err }
  }

  // assumptions 八字段：复用 ASSUMPTION_FIELDS 的 min/max（不另写一套阈值）
  const assumptionsSrc = o.assumptions as Record<string, unknown>
  for (const field of ASSUMPTION_FIELDS) {
    const v = assumptionsSrc[field.key]
    if (typeof v !== 'number' || !Number.isFinite(v) || v < field.min || v > field.max) {
      return { ok: false, error: `假设「${field.label}」的值不合法（应在 ${field.min}–${field.max} 之间）` }
    }
  }

  if (typeof o.semesterStartDate !== 'string' || !isValidSemesterStartDate(o.semesterStartDate)) {
    return { ok: false, error: '学期开学日不合法（应为 YYYY-MM-DD）' }
  }
  if (typeof o.totalWeeksInSemester !== 'number' || !isValidTotalWeeks(o.totalWeeksInSemester)) {
    return { ok: false, error: '学期总周数不合法（应为 1–30 的整数）' }
  }

  // 全部通过 → 构建干净 AppState，只保留合法字段，不带入任何多余/脏字段
  const assumptions = {} as Assumptions
  for (const field of ASSUMPTION_FIELDS) {
    assumptions[field.key] = assumptionsSrc[field.key] as number
  }

  const courses: Course[] = (o.courses as Record<string, unknown>[]).map((c) => {
    const course: Course = {
      id: c.id as string,
      name: c.name as string,
      dayOfWeek: c.dayOfWeek as number,
      startPeriod: c.startPeriod as number,
      endPeriod: c.endPeriod as number,
      startWeek: c.startWeek as number,
      endWeek: c.endWeek as number,
      weekParity: c.weekParity as WeekParity,
    }
    if (isNonEmptyString(c.location)) course.location = c.location
    if (isNonEmptyString(c.teacher)) course.teacher = c.teacher
    return course
  })

  const weekPlans: WeekPlan[] = (o.weekPlans as Record<string, unknown>[]).map((p) => {
    const plan: WeekPlan = {
      id: p.id as string,
      type: p.type as WeekType,
      count: p.count as number,
      studyLoad: p.studyLoad as number,
    }
    if (isNonEmptyString(p.note)) plan.note = p.note
    return plan
  })

  const state: AppState = {
    version: 1,
    semesterStartDate: o.semesterStartDate as string,
    totalWeeksInSemester: o.totalWeeksInSemester as number,
    courses,
    weekPlans,
    assumptions,
  }
  if (isNonEmptyString(o.rawInput)) state.rawInput = o.rawInput

  return { ok: true, state }
}
