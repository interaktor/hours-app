// 对话③ 第 1 步：纯函数计算引擎。
// 规则：不 import 任何 Vue API、不读写 localStorage、不读当前时间。
// 口径全部照抄 PROJECT.md §6 / §6.1，不许自创。
//
// 四个「写错不报错、只出歪数字」的坑，全部钉在下面注释里：
//   【1】dayOfWeek 推算     —— offset % 7 + 1，依赖 semesterStartDate 是周一
//   【2】单双周映射方向      —— odd→奇、even→偶，写反课会整周错位
//   【3】周次区间含两端      —— startWeek <= weekNumber <= endWeek
//   【4】freeDaysEquivalent  —— 除 24 不是除 8

import type {
  AppState,
  Assumptions,
  BusynessLevel,
  CalculationLine,
  Course,
  DaySnapshot,
  TimeBudget,
  WeekPlan,
  WeekType,
  WeeklyStat,
} from '../types'

// 周次 → { 周类型, 复习强度 }，按 weekPlans 的顺序展开；不足补 normal，超出截断。
function expandWeekPlans(plans: WeekPlan[], totalWeeks: number): Array<{ type: WeekType; studyLoad: number }> {
  const out: Array<{ type: WeekType; studyLoad: number }> = []
  for (const p of plans) {
    const count = Math.max(0, Math.floor(Number.isFinite(p.count) ? p.count : 0))
    for (let i = 0; i < count; i++) out.push({ type: p.type, studyLoad: Number(p.studyLoad) || 0 })
  }
  while (out.length < totalWeeks) out.push({ type: 'normal', studyLoad: 0 })
  return out.slice(0, totalWeeks)
}

// 一门课的分钟数：§6.1 逐门课单独算（节数 × periodDuration + (节数-1) × break）。
function courseMinutes(c: Course, a: Assumptions): number {
  const periods = c.endPeriod - c.startPeriod + 1
  return periods * a.periodDurationMinutes + (periods - 1) * a.breakBetweenPeriodsMinutes
}

// 这门课在 weekNumber 周是否上：区间 + 单双周。
function courseActiveInWeek(c: Course, weekNumber: number): boolean {
  // 【3】周次区间含两端：startWeek <= weekNumber && weekNumber <= endWeek
  if (weekNumber < c.startWeek || weekNumber > c.endWeek) return false
  // 【2】单双周映射方向（写反不报错，只让课整周错位）：
  //     'odd'  → weekNumber % 2 === 1   奇数周上课
  //     'even' → weekNumber % 2 === 0   偶数周上课
  //     'all'  → 每周都上
  switch (c.weekParity) {
    case 'odd':
      return weekNumber % 2 === 1
    case 'even':
      return weekNumber % 2 === 0
    default:
      return true // 'all'
  }
}

// 一门课在学期内的出现次数（门次）：遍历 [startWeek, endWeek]，按单双周判断。
// 这是「上课」行 formula 的乘数来源。⚠️ 必须和逐天模拟用同一套判定：
//   1) courseActiveInWeek（区间 + 单双周）
//   2) typeOfWeek(w) === 'holiday' 时跳过（对应逐天模拟的 hasClass 已排除 holiday）
// 两套分叉的后果：改一次周类型，formula 乘数和 value 就对不上（§8.1「能算对」最容易被抓的坑）。
function courseMeetingWeeks(c: Course, typeOfWeek: (w: number) => WeekType, totalWeeks: number): number {
  let count = 0
  // 循环范围 clamp 到学期内：脏数据（endWeek > 总周数）会让门次虚高、formula 又对不上。
  for (let w = Math.max(1, c.startWeek); w <= Math.min(c.endWeek, totalWeeks); w++) {
    if (typeOfWeek(w) === 'holiday') continue
    if (courseActiveInWeek(c, w)) count++
  }
  return count
}

// 按「节数」分组的门次统计：节数相同的一起算，支持 1 节 / 2 节 / 3 节混排。
interface MeetingGroup {
  periods: number // 节数
  meetings: number // 该节数下的总门次
  minutesPerMeeting: number // 每门次分钟 = 节数 × periodDuration + (节数-1) × break
}

function buildMeetingGroups(courses: Course[], a: Assumptions, typeOfWeek: (w: number) => WeekType, totalWeeks: number): MeetingGroup[] {
  const map = new Map<number, number>() // periods → meetings
  for (const c of courses) {
    const periods = c.endPeriod - c.startPeriod + 1
    const meetings = courseMeetingWeeks(c, typeOfWeek, totalWeeks)
    map.set(periods, (map.get(periods) ?? 0) + meetings)
  }
  return [...map.entries()]
    .map(([periods, meetings]) => ({
      periods,
      meetings,
      minutesPerMeeting: periods * a.periodDurationMinutes + (periods - 1) * a.breakBetweenPeriodsMinutes,
    }))
    .sort((x, y) => y.meetings - x.meetings) // 门次多的组排前面
}

// 显示值取整到 2 位小数：所有 CalculationLine.value 都用它，保证页面数字可复算。
function round2(n: number): number {
  return Math.round(n * 100) / 100
}
export function buildDaySnapshots(state: AppState): DaySnapshot[] {
  const a = state.assumptions
  const totalDays = state.totalWeeksInSemester * 7
  const plans = expandWeekPlans(state.weekPlans, state.totalWeeksInSemester)

  const [y, m, d] = state.semesterStartDate.split('-').map(Number)
  const base = new Date(y, m - 1, d) // 本地时区，避免 UTC 把日期拨偏一天

  const snapshots: DaySnapshot[] = []
  for (let offset = 0; offset < totalDays; offset++) {
    const weekNumber = Math.floor(offset / 7) + 1
    // 【1】dayOfWeek 推算：offset 是 0-based 天偏移（offset=0 即 semesterStartDate）。
    //     dayOfWeek = (offset % 7) + 1。
    //     这依赖 §6 强约束：semesterStartDate 必须是第 1 教学周的周一。
    //     写错（例如改用 date.getDay()）会让所有课程落到错误的星期上，程序不报错、只出歪数字。
    const dayOfWeek = (offset % 7) + 1

    const wp = plans[weekNumber - 1] ?? { type: 'normal' as WeekType, studyLoad: 0 }

    const todays = state.courses.filter(
      (c) => c.dayOfWeek === dayOfWeek && courseActiveInWeek(c, weekNumber),
    )
    // holiday 周没有课：即便有课表条目，也不算上课、不扣通勤（§6.1：仅 hasClass && 周类型 !== holiday 时扣）
    const hasClass = wp.type !== 'holiday' && todays.length > 0

    let courseHours = 0
    if (hasClass) {
      // §6.1：逐门课单独算再累加，绝不按当天跨度算（跨度法会把空节也算成上课）。
      const minutes = todays.reduce((s, c) => s + courseMinutes(c, a), 0)
      courseHours = minutes / 60
    }

    const fixedCommute = hasClass ? (a.commuteMinutesOneWay * 2) / 60 : 0
    // studyLoad 任何周只要 > 0 就扣（§6.1），不依赖 hasClass
    const studyHoursFromLoad = a.studyHoursPerDayPeak * wp.studyLoad

    const fixedSleep = a.sleepHoursPerDay
    const fixedMeal = a.mealMinutesPerDay / 60

    const freeHoursRaw =
      24 -
      fixedSleep -
      fixedMeal -
      a.entertainmentHoursPerDay -
      courseHours -
      fixedCommute -
      studyHoursFromLoad
    const freeHours = Math.max(0, freeHoursRaw)
    const overloaded = freeHoursRaw < 0

    const date = new Date(base)
    date.setDate(base.getDate() + offset)
    const mm = String(date.getMonth() + 1).padStart(2, '0')
    const dd = String(date.getDate()).padStart(2, '0')
    // dayOfWeek 1..7 → 周 一..日
    const wk = ['日', '一', '二', '三', '四', '五', '六'][dayOfWeek]

    snapshots.push({
      weekNumber,
      weekType: wp.type,
      studyLoad: wp.studyLoad,
      dateLabel: `${mm}/${dd} 周${wk}`,
      hasClass,
      fixedSleep,
      fixedMeal,
      fixedCommute,
      courseHours,
      entertainment: a.entertainmentHoursPerDay,
      studyHoursFromLoad,
      freeHoursRaw,
      freeHours,
      overloaded,
    })
  }
  return snapshots
}

function busyness(freeHours: number): BusynessLevel {
  // 阈值写死（§6）：<20 high；20–40 medium；>40 low
  if (freeHours < 20) return 'high'
  if (freeHours <= 40) return 'medium'
  return 'low'
}

// 展示用：保留 2 位小数，去掉尾随 0。
function fmt(n: number): string {
  const r = Math.round(n * 100) / 100
  return String(r)
}

// 上课 formula：单组简洁，多组必须括号包起来再除。
// ⚠️ 括号陷阱：`a×b + c×d ÷ 60` 只除最后一项；必须 `(a×b + c×d) ÷ 60` 先加再除。
function buildCourseFormula(groups: MeetingGroup[]): string {
  if (groups.length === 0) return '0h（还没有录入课程）'
  if (groups.length === 1) {
    const g = groups[0]
    return `${g.meetings} 门次 × ${g.minutesPerMeeting} 分钟 ÷ 60`
  }
  const parts = groups.map((g) => `${g.meetings} 门次 × ${g.minutesPerMeeting} 分钟`)
  return `(${parts.join(' + ')}) ÷ 60`
}

// 上课依据：每门次分钟怎么来 + 门次总数怎么构成（按每门课出现次数分组）。
function buildCourseBasis(groups: MeetingGroup[], courses: Course[], a: Assumptions, typeOfWeek: (w: number) => WeekType, totalWeeks: number): string {
  const minuteParts = groups.map(
    (g) => `${g.minutesPerMeeting} 分钟 = ${g.periods} 节 × ${a.periodDurationMinutes} 分钟 + ${g.periods - 1} 次课间 ${a.breakBetweenPeriodsMinutes} 分钟`,
  )
  const countMap = new Map<number, number>()
  for (const c of courses) {
    const m = courseMeetingWeeks(c, typeOfWeek, totalWeeks)
    countMap.set(m, (countMap.get(m) ?? 0) + 1)
  }
  const countParts = [...countMap.entries()]
    .sort((x, y) => y[0] - x[0])
    .map(([meetings, count]) => `${count} 门 × ${meetings} 次`)
  const meetingCount = groups.reduce((s, g) => s + g.meetings, 0)
  return `${minuteParts.join('；')}；${meetingCount} 门次 = ${countParts.join(' + ')}`
}

interface LineInput {
  totalDays: number
  totalHours: number
  clamped: number
  overloadedDays: number
  classDays: number
  examDays: number
  meetingGroups: MeetingGroup[]
  courses: Course[]
  breakdown: TimeBudget['breakdown']
  studyGroups: Array<{ load: number; days: number }>
  typeOfWeek: (w: number) => WeekType
  a: Assumptions
}

function buildCalculationLines(inp: LineInput): CalculationLine[] {
  const { totalDays, totalHours, clamped, overloadedDays, classDays, examDays, meetingGroups, courses, breakdown, studyGroups, typeOfWeek, a } = inp

  // 六项「显示值」（round2 后）：页面上所有数字都用这一套，保证用户拿计算器能对平。
  const sleepShown = round2(breakdown.sleep)
  const courseShown = round2(breakdown.course)
  const commuteShown = round2(breakdown.commute)
  const mealShown = round2(breakdown.meal)
  const entertainmentShown = round2(breakdown.entertainment)
  const studyLoadShown = round2(breakdown.studyLoad)

  // 复习：按 studyLoad 分组，每组 = peak × load × 天数。
  const studyParts = studyGroups.map((g) => `${a.studyHoursPerDayPeak}h × ${g.load} × ${g.days} 天`)
  const studyFormula = studyParts.length ? studyParts.join(' + ') : '0h'
  const studyBasis = `复习峰值 ${a.studyHoursPerDayPeak}h × studyLoad ${studyGroups.map((g) => g.load).join('/')} × 考试周 ${examDays} 天（${examDays / 7} 周 × 7 天）`

  // 末行「剩下的空白」的 value：用「首行总时长 − 六项显示值之和 + 满负荷回补」算，不用 freeHoursTotal。
  // 原因：freeHoursTotal 是内部高精度值（如 1225.9333...），六项显示值各自 round2 后有 ±0.005 进位误差，
  // 直接减高精度值会让用户把六项显示值相加再减时和末行差 0.01，产生「账不对」的观感。
  // 用显示值减法保证：六项显示值之和 + 末行 value − 满负荷回补 = 首行总时长，精确对平。
  // freeHoursTotal 的高精度值仍留给第一屏大数字（它取整，不受影响）。
  const clampedShown = round2(clamped)
  const freeShown = round2(
    totalHours - (sleepShown + courseShown + commuteShown + mealShown + entertainmentShown + studyLoadShown) + clampedShown,
  )

  let freeFormula =
    `${fmt(totalHours)}h − ${fmt(sleepShown)}(睡) − ${fmt(courseShown)}(课) − ${fmt(commuteShown)}(通勤) − ${fmt(mealShown)}(吃) − ${fmt(entertainmentShown)}(娱) − ${fmt(studyLoadShown)}(复习)`
  if (clamped > 0) {
    freeFormula += ` + ${fmt(clampedShown)}h(满负荷回补)`
  }

  return [
    {
      key: 'totalDays',
      label: '学期总时长',
      formula: `24h × ${totalDays} 天`,
      basis: `${totalDays / 7} 周 × 7 天 = ${totalDays} 天`,
      value: round2(totalHours),
      editable: false,
    },
    {
      key: 'sleep',
      label: '睡觉',
      formula: `${a.sleepHoursPerDay}h × ${totalDays} 天`,
      value: sleepShown,
      editable: true,
      sourceField: 'sleepHoursPerDay',
    },
    {
      key: 'course',
      label: '上课',
      formula: buildCourseFormula(meetingGroups),
      basis: buildCourseBasis(meetingGroups, courses, a, typeOfWeek, totalDays / 7),
      value: courseShown,
      editable: false,
    },
    {
      key: 'commute',
      label: '通勤',
      formula: `${a.commuteMinutesOneWay} 分钟 × 2 × ${classDays} 天 ÷ 60`,
      basis: `单程 ${a.commuteMinutesOneWay} 分钟 × 往返 × 有课 ${classDays} 天`,
      value: commuteShown,
      editable: true,
      sourceField: 'commuteMinutesOneWay',
    },
    {
      key: 'meal',
      label: '吃饭',
      formula: `${a.mealMinutesPerDay} 分钟 × ${totalDays} 天 ÷ 60`,
      value: mealShown,
      editable: true,
      sourceField: 'mealMinutesPerDay',
    },
    {
      // 决策 3 钉死：必有此行，label / sourceField 固定，是 Slider 与验算清单的联动点。
      key: 'entertainment',
      label: '娱乐（刷手机/打游戏）',
      formula: `${a.entertainmentHoursPerDay}h × ${totalDays} 天`,
      value: entertainmentShown,
      editable: true,
      sourceField: 'entertainmentHoursPerDay',
    },
    {
      key: 'studyLoad',
      label: '复习备考',
      formula: studyFormula,
      basis: studyBasis,
      value: studyLoadShown,
      editable: true,
      sourceField: 'studyHoursPerDayPeak',
    },
    ...(clamped > 0
      ? [{
          key: 'clampBack',
          label: '满负荷兜底',
          formula: `+ ${fmt(clampedShown)}h（${overloadedDays} 天满负荷按 0 兜底）`,
          basis: '满负荷日被 Math.max(0) 截断后回补的量',
          value: clampedShown,
          editable: false,
        }]
      : []),
    {
      key: 'free',
      label: '剩下的空白',
      formula: freeFormula,
      value: freeShown,
      editable: false,
    },
  ]
}

// 主入口：AppState → TimeBudget。
export function calculateTimeBudget(state: AppState): TimeBudget {
  const a = state.assumptions
  const days = buildDaySnapshots(state)
  const totalDays = days.length
  const totalHours = totalDays * 24

  const breakdown: TimeBudget['breakdown'] = {
    sleep: 0,
    course: 0,
    commute: 0,
    meal: 0,
    entertainment: 0,
    studyLoad: 0,
  }

  // 按周聚合
  const weeks: WeeklyStat[] = []
  for (let w = 1; w <= state.totalWeeksInSemester; w++) {
    const first = days.find((d) => d.weekNumber === w)
    weeks.push({
      weekNumber: w,
      weekType: first?.weekType ?? 'normal',
      totalFreeHours: 0,
      classDays: 0,
      overloadedDays: 0,
      busynessLevel: 'low',
    })
  }

  let freeHoursTotal = 0
  let rawSum = 0
  const studyGroupMap = new Map<number, number>() // studyLoad → 天数
  let overloadedDays = 0
  let classDays = 0

  for (const day of days) {
    freeHoursTotal += day.freeHours
    rawSum += day.freeHoursRaw
    breakdown.sleep += day.fixedSleep
    breakdown.meal += day.fixedMeal
    breakdown.entertainment += day.entertainment
    breakdown.course += day.courseHours
    breakdown.commute += day.fixedCommute
    breakdown.studyLoad += day.studyHoursFromLoad

    if (day.studyLoad > 0) studyGroupMap.set(day.studyLoad, (studyGroupMap.get(day.studyLoad) ?? 0) + 1)
    if (day.overloaded) overloadedDays += 1
    if (day.hasClass) classDays += 1

    const ws = weeks[day.weekNumber - 1]
    ws.totalFreeHours += day.freeHours
    if (day.hasClass) ws.classDays += 1
    if (day.overloaded) ws.overloadedDays += 1
  }

  for (const ws of weeks) ws.busynessLevel = busyness(ws.totalFreeHours)

  const weeklyDistribution = [...weeks].sort((x, y) => x.weekNumber - y.weekNumber)
  const busiestThreeWeeks = [...weeklyDistribution]
    .sort((x, y) => x.totalFreeHours - y.totalFreeHours)
    .slice(0, 3)
  const overloadedWeeks = weeklyDistribution.filter((w) => w.overloadedDays > 0)

  // 被 Math.max(0,…) 截断回补的总量：free = Σ raw + clamped，保证合计行公式能复算。
  const clamped = Math.max(0, freeHoursTotal - rawSum)

  // 【4】freeDaysEquivalent = freeHoursTotal / 24，不是 / 8。
  //     除 8 会把"一天"偷换成 8 小时工作制，和"你以为还有 140 天"不同口径（§6 定死）。
  const freeDaysEquivalent = freeHoursTotal / 24
  const freeHoursPerDayAvg = totalDays > 0 ? freeHoursTotal / totalDays : 0

  const studyGroups = [...studyGroupMap.entries()]
    .map(([load, daysCount]) => ({ load, days: daysCount }))
    .sort((x, y) => y.load - x.load)

  // 验算中间量（§8.1）：集中在 meta，和结果字段（freeHoursTotal / breakdown）分开，避免混淆。
  // typeOfWeek 从逐天模拟的结果（days）提取，保证门次统计和 classDays / examDays 用同一套周类型判定，
  // 而不是在 meta 这里另起一套 expandWeekPlans（两套迟早分叉）。
  const weekTypeMap = new Map<number, WeekType>()
  for (const d of days) weekTypeMap.set(d.weekNumber, d.weekType)
  const typeOfWeek = (w: number): WeekType => weekTypeMap.get(w) ?? 'normal'

  const meetingGroups = buildMeetingGroups(state.courses, a, typeOfWeek, state.totalWeeksInSemester)
  const classMeetingCount = meetingGroups.reduce((s, g) => s + g.meetings, 0)
  const examDays = studyGroups.reduce((s, g) => s + g.days, 0) // 考试周天数 = studyLoad>0 的天数和
  const meta = { classDays, classMeetingCount, examDays }

  const calculationLines = buildCalculationLines({
    totalDays,
    totalHours,
    clamped,
    overloadedDays,
    classDays,
    examDays,
    meetingGroups,
    courses: state.courses,
    breakdown,
    studyGroups,
    typeOfWeek,
    a,
  })

  return {
    totalDaysInSemester: totalDays,
    freeHoursTotal,
    freeDaysEquivalent,
    freeHoursPerDayAvg,
    calculationLines,
    breakdown,
    weeklyDistribution,
    busiestThreeWeeks,
    overloadedWeeks,
    meta,
  }
}
