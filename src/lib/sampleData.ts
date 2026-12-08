import type { AppState } from '../types'

// 示例数据：评委第一眼看到的报告。用一份真实课名、含单双周/提前结束课的典型课表。
// 关键约束（§7 决策 7）：
//  - 这是常量，不是「写进 state 再算」——ReportView 会深拷贝成一份内存响应式副本，绝不写 localStorage。
//  - assumptions 用 DEFAULT 值（节 45 / 休息 10 / 第一节 8），不是用户学校改过的 40/5/9。
export const SAMPLE_STATE: AppState = {
  version: 1,
  semesterStartDate: '2026-08-31', // 第 1 教学周的周一
  totalWeeksInSemester: 20,
  courses: [
    { id: 'sample-1', name: '高等数学', dayOfWeek: 1, startPeriod: 1, endPeriod: 2, startWeek: 1, endWeek: 16, weekParity: 'all', location: '一教 101' },
    { id: 'sample-2', name: '大学英语', dayOfWeek: 1, startPeriod: 3, endPeriod: 4, startWeek: 1, endWeek: 16, weekParity: 'all', location: '外语楼 203' },
    { id: 'sample-3', name: '马克思主义基本原理', dayOfWeek: 2, startPeriod: 1, endPeriod: 2, startWeek: 1, endWeek: 16, weekParity: 'all', location: '一教 301' },
    { id: 'sample-4', name: '数据结构', dayOfWeek: 2, startPeriod: 3, endPeriod: 4, startWeek: 1, endWeek: 16, weekParity: 'all', location: '信息楼 305' },
    { id: 'sample-5', name: '大学物理', dayOfWeek: 3, startPeriod: 1, endPeriod: 2, startWeek: 1, endWeek: 16, weekParity: 'all', location: '理化楼 102' },
    { id: 'sample-6', name: '线性代数', dayOfWeek: 3, startPeriod: 3, endPeriod: 4, startWeek: 1, endWeek: 16, weekParity: 'odd', location: '一教 405' },
    { id: 'sample-7', name: '形势与政策', dayOfWeek: 4, startPeriod: 1, endPeriod: 2, startWeek: 2, endWeek: 16, weekParity: 'even', location: '二教 201' },
    { id: 'sample-8', name: '体育', dayOfWeek: 4, startPeriod: 5, endPeriod: 6, startWeek: 1, endWeek: 16, weekParity: 'all', location: '田径场' },
    { id: 'sample-9', name: '程序设计基础', dayOfWeek: 5, startPeriod: 1, endPeriod: 2, startWeek: 1, endWeek: 16, weekParity: 'all', location: '信息楼 401' },
    { id: 'sample-10', name: '大学英语（听说）', dayOfWeek: 5, startPeriod: 3, endPeriod: 4, startWeek: 1, endWeek: 16, weekParity: 'all', location: '外语楼语音室 1' },
  ],
  weekPlans: [
    { id: 'sample-normal', type: 'normal', count: 16, studyLoad: 0 },
    { id: 'sample-exam', type: 'exam', count: 4, studyLoad: 0.6 },
  ],
  assumptions: {
    sleepHoursPerDay: 7,
    mealMinutesPerDay: 90,
    commuteMinutesOneWay: 20,
    entertainmentHoursPerDay: 3,
    studyHoursPerDayPeak: 8,
    periodDurationMinutes: 45,
    breakBetweenPeriodsMinutes: 10,
    firstPeriodStartHour: 8,
  },
}
