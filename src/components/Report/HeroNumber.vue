<script setup lang="ts">
// 报告页模块 1（§7 决策 4）：大数字「能自由支配 = XX 天」，占满第一屏。
// 强调色只允许用在这一个数字上；口径小字是 §16.1 的硬要求，必须在大数字正下方。
const props = defineProps<{
  freeDays: number // 已取整的 freeDaysEquivalent
  sleep: number // assumptions.sleepHoursPerDay，不许写死
  meal: number // assumptions.mealMinutesPerDay / 60，不许写死
  entertainment: number // assumptions.entertainmentHoursPerDay，不许写死
}>()

// 口径小字里的小数展示：1.5 不显示成 1.50，但保留用户填的原始精度（如 7.5）
function fmt(n: number): string {
  return String(Math.round(n * 100) / 100)
}
</script>

<template>
  <section class="hero-number">
    <div class="number-row">
      <span class="number">{{ freeDays }}</span>
      <span class="unit">天</span>
    </div>
    <p class="fineprint">
      扣掉睡觉 {{ fmt(sleep) }}h、吃饭 {{ fmt(meal) }}h、上课、通勤，以及你自己刷掉的
      {{ fmt(entertainment) }}h 之后的空白
    </p>
  </section>
</template>

<style scoped>
.hero-number {
  display: flex;
  flex-direction: column;
  align-items: center;
}

/* 数字 + 单位同行，baseline 对齐，单位小一到两级 */
.number-row {
  display: flex;
  align-items: baseline;
  gap: 0.18em;
}

.number {
  font-size: clamp(96px, 26vw, 380px);
  font-weight: 700;
  line-height: 1;
  letter-spacing: -0.03em;
  color: var(--accent); /* §5.1：关键数字用强调色，本步仅此一处 */
}

.unit {
  font-size: clamp(40px, 9vw, 96px);
  font-weight: 500;
  line-height: 1;
  color: var(--muted);
}

/* §16.1：口径标注，不能藏、不能小到看不见。可读宽度与文案一致，都是 600px */
.fineprint {
  margin-top: 32px;
  font-size: 15px;
  line-height: 1.7;
  color: var(--muted-strong);
  text-align: center;
  max-width: 600px;
}
</style>
