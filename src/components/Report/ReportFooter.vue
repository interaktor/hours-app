<script setup lang="ts">
// 报告页底部 CTA（§7 决策 7）：
//  - 示例模式：「换成你自己的数据 →」
//  - 我的模式：「数据基于你的假设，点此修改」
// 两者都去 /setup；区别只在文案（示例模式引导去填，我的模式引导去改）。
defineProps<{
  isDemo: boolean
}>()
</script>

<template>
  <footer class="report-footer">
    <RouterLink v-if="isDemo" to="/setup" class="cta">换成你自己的数据 →</RouterLink>
    <RouterLink v-else to="/setup" class="cta">数据基于你的假设，点此修改</RouterLink>
    <RouterLink v-if="isDemo" to="/settings" class="cta-secondary">已有备份？从备份导入 →</RouterLink>
  </footer>
</template>

<style scoped>
.report-footer {
  max-width: 720px;
  margin: 48px auto 0;
  padding-bottom: 32px;
  text-align: center;
}

.cta {
  color: var(--accent);
  font-weight: 600;
  text-decoration: none;
}

.cta:hover {
  text-decoration: underline;
}

/* 次级 CTA：小一号 + muted，不抢主 CTA 的 accent */
.cta-secondary {
  display: block;
  margin-top: 12px;
  font-size: 0.9em;
  color: var(--muted);
  text-decoration: none;
}

.cta-secondary:hover {
  text-decoration: underline;
}
</style>
