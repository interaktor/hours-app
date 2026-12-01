// 输入层：全部存 localStorage。
// 派生层（DaySnapshot / TimeBudget / CalculationLine / WeeklyStat）由对话③ 计算引擎产出，定义在本文件底部，不存 localStorage。

export type WeekType = 'normal' | 'training' | 'exam' | 'holiday'
export type WeekParity = 'all' | 'odd' | 'even'

export interface Course {
  id: string
  name: string
  dayOfWeek: number // 1-7，1=周一
  startPeriod: number // 起始节 1-14
  endPeriod: number // 结束节 >= startPeriod
  startWeek: number // 从第几周开始（含）
  endWeek: number // 到第几周结束（含）
  weekParity: WeekParity
  location?: string
  teacher?: string
}

export interface WeekPlan {
  id: string
  type: WeekType
  count: number // 连续多少周
  studyLoad: number // 0~1，exam 默认 0.6
  note?: string
}

export interface Assumptions {
  sleepHoursPerDay: number
  mealMinutesPerDay: number
  commuteMinutesOneWay: number // 单程，往返 ×2 在计算时做
  entertainmentHoursPerDay: number // 范围 0-12
  studyHoursPerDayPeak: number
  periodDurationMinutes: number
  breakBetweenPeriodsMinutes: number
  firstPeriodStartHour: number
}

export interface AppState {
  version: 1
  semesterStartDate: string // ISO "YYYY-MM-DD"，第 1 教学周的周一
  totalWeeksInSemester: number // 学期总周数，默认 20
  courses: Course[]
  weekPlans: WeekPlan[]
  assumptions: Assumptions
  rawInput?: string
}

// ===== 派生层（对话③ 计算引擎产出）：纯函数计算，不存 localStorage =====

export type BusynessLevel = 'low' | 'medium' | 'high'

// 逐天模拟的快照：calculator 内部用，也导出供测试逐日验算。
export interface DaySnapshot {
  weekNumber: number
  weekType: WeekType
  studyLoad: number
  dateLabel: string // "MM/DD 周X"
  hasClass: boolean
  fixedSleep: number
  fixedMeal: number
  fixedCommute: number
  courseHours: number
  entertainment: number
  studyHoursFromLoad: number
  freeHoursRaw: number // 兜底前原值（调试 / 验算用）
  freeHours: number // Math.max(0, freeHoursRaw)
  overloaded: boolean // freeHoursRaw < 0
}

// 验算清单的一行：用户能拿手机计算器照着 formula 复算出 value。
export interface CalculationLine {
  key: string
  label: string
  formula: string
  value: number // 该项小时数（显示值，2 位小数，已 round）
  editable: boolean
  sourceField?: keyof Assumptions // 有值 → 改 AppState.assumptions[sourceField] 即改源头
  basis?: string // 依据：说明 formula 里的「次数」怎么来的（§8.1 可追溯）
}

export interface WeeklyStat {
  weekNumber: number
  weekType: WeekType
  totalFreeHours: number
  classDays: number
  overloadedDays: number
  busynessLevel: BusynessLevel // <20 high；20–40 medium；>40 low（阈值写死）
}

export interface TimeBudget {
  totalDaysInSemester: number
  freeHoursTotal: number
  freeDaysEquivalent: number // = freeHoursTotal / 24（§6 定死，不是 / 8）
  freeHoursPerDayAvg: number
  calculationLines: CalculationLine[]
  breakdown: {
    sleep: number
    course: number
    commute: number
    meal: number
    entertainment: number
    studyLoad: number
  }
  weeklyDistribution: WeeklyStat[]
  busiestThreeWeeks: WeeklyStat[]
  overloadedWeeks: WeeklyStat[]
  // 验算用的中间量（§8.1：每个数字都能人工复核）。集中在 meta，不和结果字段混在一起。
  meta: {
    classDays: number // 有课天数（通勤的乘数）
    classMeetingCount: number // 全学期课程出现总次数（上课的乘数）
    examDays: number // 考试周天数（复习的乘数）
  }
}
