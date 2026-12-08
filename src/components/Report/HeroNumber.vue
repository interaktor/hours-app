<script setup lang="ts">
// 报告页模块 1（§7 决策 4）：大数字「能自由支配 = XX 天」，占满第一屏。
// 视觉签名：巨大衬线数字（lining + tabular 防旧式下沉/不齐）+ 无衬线单位，像财报/体检报告。
// 数字用 --fg 不靠强调色；口径小字是 §16.1 的硬要求，必须在大数字正下方。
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
  letter-spacing: -0.02em;
  color: var(--fg); /* 大数字不用强调色：靠尺寸 + 留白制造冲击，黑数字在白底上更有分量 */
  /* 视觉签名：衬线数字。实测（1440 视口 → font-size 374.4px，Canvas 墨迹边界 alpha>100）：
     - ui-serif → macOS/iOS 的 New York：顶部差 5px、底部差 6px（约 1.5%），肉眼不可辨 → 采用；
     - Georgia：旧式数字（6/8 升部、3/4/5/7/9 降部），上下偏差 70px = 19%，一眼歪
       → 必须从字体栈里彻底移除，它是历史上一度出现「上下不齐」的元凶；
     - Baskerville：顶 9px / 底 15px，字形过重，弃用；
     - Times New Roman / Iowan Old Style：仅作 Windows 与非 Apple 环境的兜底（Apple 隐藏字体
       在 Chrome 上解析不到时会落到 Iowan）。
     font-variant-numeric + font-feature-settings 双保险保留。 */
  font-family: ui-serif, "New York", "Iowan Old Style", "Times New Roman", serif;
  font-variant-numeric: lining-nums tabular-nums;
  font-feature-settings: "lnum" 1, "tnum" 1;
}

/* 单位保持无衬线，和衬线数字形成对比，更像报告排版 */
.unit {
  font-size: clamp(40px, 9vw, 96px);
  font-weight: 500;
  line-height: 1;
  color: var(--muted);
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", sans-serif;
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
