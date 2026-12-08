<script setup lang="ts">
import { computed } from 'vue'
// 报告页模块 2（§7 决策 4）：一句话文案，紧跟大数字下方。
// 数字全部动态算：A = totalDaysInSemester，B = A − floor(freeDaysEquivalent)。
// 示例态下 A = 140、freeDays = 55，故 B = 85（不要写死具体数字）。
const props = defineProps<{
  totalDays: number // totalDaysInSemester
  freeDays: number // 已取整的 freeDaysEquivalent
  entertainmentHours: number // assumptions.entertainmentHoursPerDay，驱动文案分支
}>()

// 按娱乐值分支：0 小时就不能再说「被手机填满」。严格 >0 判断，避免 0 被真值逻辑吞掉。
const filledDays = computed(() => props.totalDays - props.freeDays)
const mentionsPhone = computed(() => props.entertainmentHours > 0)
</script>

<template>
  <p class="hero-subtitle">
    <template v-if="mentionsPhone">
      {{ totalDays }} 天里，有 {{ filledDays }} 天已经被睡觉、上课、吃饭、通勤和你自己刷的手机填满了
    </template>
    <template v-else>
      {{ totalDays }} 天里，有 {{ filledDays }} 天已经被睡觉、上课、吃饭、通勤填满了
    </template>
  </p>
</template>

<style scoped>
.hero-subtitle {
  margin-top: 36px;
  font-size: clamp(16px, 4.2vw, 20px);
  line-height: 1.7;
  color: var(--fg);
  text-align: center;
  max-width: 760px; /* 1440 视口下最长形态约 700px，760 稳定容下 1~3 位数字永不换行 */
  font-variant-numeric: tabular-nums; /* 数字宽度恒定，拖动时换行点不游走 */
}
</style>
