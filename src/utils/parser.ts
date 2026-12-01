import type { WeekParity } from '../types'

// 粘贴解析的中间结果：未写 id，确认导入时才生成
export interface ParsedCourse {
  dayOfWeek: number
  startPeriod: number
  endPeriod: number
  startWeek: number
  endWeek: number
  weekParity: WeekParity
  name: string
  location?: string
  line: number // 原始行号，报错定位用
}

export interface ParseResult {
  courses: ParsedCourse[]
  errors: string[] // 会导致课程丢弃的硬错误（「第 N 行没有识别」）
  warnings: string[] // 不影响课程保留的软提示（「缺教室但已保留」）
}

const WEEKDAY_RE = /^星期([一二三四五六日])$/
// 单节（如「3节」）与连堂（如「1-2节」）都认：第二组缺省时 endPeriod = startPeriod。
const PERIOD_RE = /^(\d+)\s*(?:-\s*(\d+))?\s*节\s*[\(（](.+?)[\)）]$/
const WEEK_RE = /^(\d+)\s*-\s*(\d+)\s*周?\s*(?:[|｜]\s*(单|双)周)?$/

const WEEKDAY_MAP: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  日: 7,
}

// 周次串 → startWeek/endWeek/parity。兼容 "1-20周"、"2-18|双周"（数字后无"周"字）、全半角括号竖线
function parseWeekStr(s: string): { startWeek: number; endWeek: number; weekParity: WeekParity } | null {
  const m = s.match(WEEK_RE)
  if (!m) return null
  const weekParity: WeekParity = m[3] === '单' ? 'odd' : m[3] === '双' ? 'even' : 'all'
  return { startWeek: Number(m[1]), endWeek: Number(m[2]), weekParity }
}

// 判断某行是不是「节次」或「星期」头，用于识别「这门课没有教室」
function isPeriodOrWeekday(text: string): boolean {
  return PERIOD_RE.test(text) || WEEKDAY_RE.test(text)
}

export function parseSchedule(raw: string): ParseResult {
  const courses: ParsedCourse[] = []
  const errors: string[] = []
  const warnings: string[] = []

  const lines = raw
    .split('\n')
    .map((text, i) => ({ text: text.trim(), line: i + 1 }))
    .filter((l) => l.text !== '')

  let currentDay = 0 // 0 = 尚未遇到星期头

  let i = 0
  while (i < lines.length) {
    const { text, line } = lines[i]

    const weekdayMatch = text.match(WEEKDAY_RE)
    if (weekdayMatch) {
      currentDay = WEEKDAY_MAP[weekdayMatch[1]]
      i++
      continue
    }

    const periodMatch = text.match(PERIOD_RE)
    if (periodMatch) {
      if (currentDay === 0) {
        errors.push(`第 ${line} 行前面没有星期标记`)
        i++
        continue
      }

      const startPeriod = Number(periodMatch[1])
      // 单节（无第二组）→ endPeriod = startPeriod；连堂（有第二组）→ 取第二组
      const endPeriod = periodMatch[2] ? Number(periodMatch[2]) : startPeriod
      const week = parseWeekStr(periodMatch[3])
      if (!week) {
        errors.push(`第 ${line} 行没有识别`)
        i++
        continue
      }

      const nameLine = lines[i + 1]
      // 课名行不能缺失，也不能是下一门课的节次/星期头（否则会静默吃掉下一门课）
      if (!nameLine || isPeriodOrWeekday(nameLine.text)) {
        errors.push(`第 ${line} 行缺少课名`)
        i++ // 不是 i+=2：让被误当成课名的那一行重新进入循环正常解析
        continue
      }
      // 教室行：教务系统通常 3 行（节次 / 课名 / 教室），但操场/车间等课常不写教室。
      // 缺教室是常见且可补的，丢课更糟 → 保留课程、location 不写，只推 warning。
      const roomLine = lines[i + 2]
      const base = {
        dayOfWeek: currentDay,
        startPeriod,
        endPeriod,
        startWeek: week.startWeek,
        endWeek: week.endWeek,
        weekParity: week.weekParity,
        name: nameLine.text,
        line,
      }
      if (!roomLine || isPeriodOrWeekday(roomLine.text)) {
        courses.push({ ...base })
        warnings.push(`第 ${line} 行没有教室，已保留课程，可手动补`)
        i += 2 // roomLine 不存在=已到末尾；roomLine 是下一门课的头=让它重新进入循环
        continue
      }

      courses.push({ ...base, location: roomLine.text })
      i += 3
      continue
    }

    errors.push(`第 ${line} 行没有识别`)
    i++
  }

  return { courses, errors, warnings }
}
