<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import {
  APP_STATE_KEY,
  ASSUMPTION_FIELDS,
  clampAssumptions,
  DEFAULT_SEMESTER_START_DATE,
  isValidSemesterStartDate,
  isValidTotalWeeks,
  TOTAL_WEEKS_DEFAULT,
  TOTAL_WEEKS_MIN,
  TOTAL_WEEKS_MAX,
} from '../composables/useAppState'
import CourseInput from '../components/CourseInput.vue'
import WeekPlanEditor from '../components/WeekPlanEditor.vue'
import ScheduleImport from '../components/ScheduleImport.vue'
import QuickEstimator from '../components/QuickEstimator.vue'

const injected = inject(APP_STATE_KEY)
if (!injected) throw new Error('appState 未 provide：检查 App.vue')
const state = injected // 收窄为非空，闭包（onFieldChange）内不再被判成可空

// QuickEstimator 实例：常驻 CTA 调它的 goToReport()（估算 or 直跳报告）
const estimatorRef = ref<InstanceType<typeof QuickEstimator> | null>(null)

// 一个 handler 管 8 个假设字段 + 开学日 + 总周数：clamp 假设，非法值回退默认
function onFieldChange() {
  clampAssumptions(state.assumptions)
  if (!isValidSemesterStartDate(state.semesterStartDate)) {
    state.semesterStartDate = DEFAULT_SEMESTER_START_DATE
  }
  if (!isValidTotalWeeks(state.totalWeeksInSemester)) {
    state.totalWeeksInSemester = TOTAL_WEEKS_DEFAULT
  }
}

// 防呆：两个输入任一非法（如清空框还没失焦）就直接不显示，避免闪现「第 NaN 周」/误判「学期已结束」
const weekDisplay = computed(() => {
  if (!isValidSemesterStartDate(state.semesterStartDate)) return ''
  if (!isValidTotalWeeks(state.totalWeeksInSemester)) return ''
  const start = new Date(state.semesterStartDate + 'T00:00:00') // 本地时间，非 UTC
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Math.floor((today.getTime() - start.getTime()) / 86400000)
  const n = Math.floor(days / 7) + 1
  if (n < 1) return '学期还没开始'
  if (n > state.totalWeeksInSemester) return '学期已结束'
  return `按此开学日推算：今天是第 ${n} 周`
})

// 开学日是否落在周一的提示：合法且非周一时给红字警告（只提示，不自动改日期、不改校验逻辑）。
// 用 getUTCDay 而不是 getDay：new Date('YYYY-MM-DD') 按 UTC 解析，getDay 会在东八区算错一天。
const weekdayWarning = computed(() => {
  if (!isValidSemesterStartDate(state.semesterStartDate)) return '' // 非法/空 → 保持现有回退行为
  const day = new Date(state.semesterStartDate).getUTCDay() // 0=周日 … 6=周六
  if (day === 1) return '' // 周一 → 保持原文案
  const names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
  return `这天是${names[day]}，不是周一 —— 课程星期会整体错位，请改成第 1 教学周的周一`
})
</script>

<template>
  <main class="page">
    <!-- 1. 10 秒快速估算（条件显示：courses 为空 or 全是 estimator- 虚拟课；否则改显提示） -->
    <section class="card">
      <QuickEstimator ref="estimatorRef" />
    </section>

    <!-- 2. 粘贴课表导入（降级为「想要更准」，标题下有小字说明） -->
    <section class="card">
      <ScheduleImport />
    </section>

    <!-- 3. 作息假设 -->
    <h1>作息假设</h1>

    <section class="card">
      <p v-if="weekDisplay" class="week-display">{{ weekDisplay }}</p>
      <form class="assumptions-form" @change="onFieldChange" @submit.prevent>
      <label class="field">
        <span class="field-label">学期开学日</span>
        <span class="field-control">
          <input type="date" v-model="state.semesterStartDate" />
        </span>
        <span class="hint" :class="{ 'hint-warning': weekdayWarning }">{{ weekdayWarning || '填第 1 教学周的周一' }}</span>
      </label>

      <label class="field">
        <span class="field-label">学期总周数</span>
        <span class="field-control">
          <input
            type="number"
            v-model.number="state.totalWeeksInSemester"
            :min="TOTAL_WEEKS_MIN"
            :max="TOTAL_WEEKS_MAX"
            step="1"
          />
          <span class="unit">周</span>
        </span>
      </label>

      <label class="field" v-for="field in ASSUMPTION_FIELDS" :key="field.key">
        <span class="field-label">{{ field.label }}</span>
        <span class="field-control">
          <input
            type="number"
            v-model.number="state.assumptions[field.key]"
            :min="field.min"
            :max="field.max"
            :step="field.step"
          />
          <span class="unit">{{ field.unit }}</span>
        </span>
      </label>
      </form>
    </section>

    <!-- 4. 手动添加课程 -->
    <section class="card">
      <CourseInput />
    </section>

    <!-- 5. 周类型 -->
    <section class="card">
      <WeekPlanEditor />
    </section>

    <!-- 常驻收尾动作：无论快速估算区块显隐都在；已有真实课表时直跳报告 -->
    <button type="button" class="cta-btn" @click="estimatorRef?.goToReport()">看我的时间报告 →</button>

    <!-- 底部入口：只留设置（查看报告已由上面的常驻 CTA 承担） -->
    <div class="footer-links">
      <RouterLink to="/settings" class="settings-link">设置 · 导出 / 导入</RouterLink>
    </div>
  </main>
</template>

<style scoped>
.field {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
}

.field-label {
  min-width: 96px;
}

.field-control {
  display: flex;
  align-items: center;
  gap: 8px;
}

.field-control input {
  width: 72px;
  padding: 6px 8px;
  font: inherit;
  background: var(--track);
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--fg);
}

.field-control input:focus {
  border-color: var(--accent);
  outline: none;
}

.field-control input[type='date'] {
  width: auto;
  min-width: 160px;
}

.unit {
  color: var(--muted);
}

.hint {
  color: var(--muted);
  font-size: 0.85em;
}

/* 开学日不是周一的红字警告（仅颜色，用现有 --danger，不加布局） */
.hint-warning {
  color: var(--danger);
}

.week-display {
  color: var(--muted);
  border-left: 3px solid var(--line);
  padding-left: 10px;
  margin-bottom: 16px;
}

/* 常驻主 CTA：整页收尾动作，全宽强调色 */
.cta-btn {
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

.footer-links {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-top: 24px;
}

.settings-link {
  font-size: 0.85em;
  color: var(--muted);
  text-decoration: none;
}

.settings-link:hover {
  color: var(--accent);
}

/* 375px：field 换行，hint 独占一行，避免被输入框挤成竖条 */
@media (max-width: 640px) {
  .field {
    flex-wrap: wrap;
  }

  .hint {
    flex-basis: 100%;
    margin-top: 4px;
    text-align: left;
  }
}
</style>
