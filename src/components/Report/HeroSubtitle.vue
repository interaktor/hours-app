<script setup lang="ts">
// 报告页模块 2（§7 决策 4）：一句话文案，紧跟大数字下方。
// 数字全部动态算：140 = totalDaysInSemester，89 = 140 − 取整后的 freeDaysEquivalent（§16.1 措辞）。
const props = defineProps<{
  totalDays: number // totalDaysInSemester
  freeDays: number // 已取整的 freeDaysEquivalent
}>()
</script>

<template>
  <p class="hero-subtitle">
    {{ totalDays }} 天里，有 {{ totalDays - freeDays }} 天已经被睡觉、上课、吃饭、通勤和你自己刷的手机填满了
  </p>
</template>

<style scoped>
.hero-subtitle {
  margin-top: 36px;
  font-size: clamp(16px, 4.2vw, 20px);
  line-height: 1.7;
  color: var(--fg);
  text-align: center;
  max-width: 600px;
}
</style>
