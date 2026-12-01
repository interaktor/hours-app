<script setup lang="ts">
// 报告页模块 4（§7 决策 4）：逐行验算清单。
// formula 由 calculator 生成（主算式，不含「= 结果」），value 右对齐独立显示，二者不重复。
// 行顺序固定，绝不按大小重排（§3 决策 4：明细顺序 = 用户录入的自然顺序）。
//
// 对话③ 第 6 步：sourceField 有值的行可点击编辑（value 或「改」入口 → 原地输入框）。
// 交互：Enter / 失焦提交，Esc 取消；提交写回 state.assumptions[sourceField]，全页随 budget computed 重算（与滑块同一链路）。
// 校验：ASSUMPTION_FIELDS + clampAssumptions 单一事实来源（§2 定死，不另写 min/max），非法回退默认值并提示。
import { inject, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { APP_STATE_KEY, ASSUMPTION_FIELDS, clampAssumptions } from '../../composables/useAppState'
import type { Assumptions, CalculationLine } from '../../types'

const props = defineProps<{
  lines: CalculationLine[]
}>()

const state = inject(APP_STATE_KEY)!

const editingKey = ref<string | null>(null) // 正在编辑的行 key；同一时刻只允许编辑一行
// v-model 绑在 type="number" 输入框上，Vue 内建行为会把值自动转成 number，所以 draft 允许两种类型，
// 提交时统一 String() 化再判，不能直接 .trim()（number 上调用会 TypeError）。
const draft = ref<string | number>('') // 输入框草稿：编辑的是该字段的假设值（如吃饭 90 分钟），不是行的结果值（210h）
const editError = ref<{ key: string; text: string } | null>(null) // 非法提交后的提示，挂在被编辑行下方
const editInput = ref<HTMLInputElement | null>(null)

// 输入框在 v-for 里：Vue 3.5 会把字符串 ref 收集成数组，必须用函数 ref 拿到单个元素。
function setEditInput(el: unknown) {
  editInput.value = (el as HTMLInputElement | null) ?? null
}

function fieldOf(line: CalculationLine) {
  return ASSUMPTION_FIELDS.find((f) => f.key === line.sourceField)
}

function startEdit(line: CalculationLine) {
  if (!line.sourceField) return
  editingKey.value = line.key
  draft.value = String(state.assumptions[line.sourceField])
  editError.value = null
  nextTick(() => {
    editInput.value?.focus()
    editInput.value?.select()
  })
}

function commitEdit(line: CalculationLine) {
  if (!line.sourceField || editingKey.value !== line.key) return
  const field = fieldOf(line)!
  const raw = String(draft.value).trim() // draft 可能是 number（v-model 自动转换），统一 String 化
  const num = Number(raw)
  // 校验唯一来源 = clampAssumptions（和它同一套 min/max 判定，不另写）：
  // 在浅拷贝 probe 上跑 clamp，非法值会被回退默认，比较 committed !== num 即可判定非法。
  const probe: Assumptions = { ...state.assumptions }
  probe[line.sourceField] = num
  clampAssumptions(probe)
  const committed = probe[line.sourceField]
  // 空串 Number('')=0 会误判成合法 0，单独拦
  const invalid = raw === '' || !Number.isFinite(num) || committed !== num
  if (invalid) {
    editError.value = {
      key: line.key,
      text: `输入无效，已回退默认值 ${committed}${field.unit}（范围 ${field.min}–${field.max}）`,
    }
  }
  state.assumptions[line.sourceField] = committed
  editingKey.value = null
}

function cancelEdit() {
  editingKey.value = null
}

function onEditKeydown(e: KeyboardEvent, line: CalculationLine) {
  if (e.key === 'Enter') {
    e.preventDefault()
    commitEdit(line)
  } else if (e.key === 'Escape') {
    e.preventDefault()
    cancelEdit()
  }
}

// 行首标记：首行空、中间六项减号、兜底回补加号、末行等号。
function marker(key: string): string {
  if (key === 'totalDays') return ''
  if (key === 'clampBack') return '+'
  if (key === 'free') return '='
  return '−'
}

// 小时数：整数显示整数，小数保留最多 2 位（980 → 980，66.67 → 66.67）。
function fmtVal(v: number): string {
  return String(Math.round(v * 100) / 100)
}

// 末行「剩下的空白」补整天数：用该行显示值 ÷ 24（§6 口径，除 24 不除 8），保留 2 位小数。
// 小时数与 BreakdownChart 图例同源（都是末行 value），天数是这个产品的结论，不能只在图例出现。
function freeDaysText(v: number): string {
  return (v / 24).toFixed(2)
}

// —— 手机端「依据」折叠（§5 一屏一件事：别让依据把首屏挤到只剩 2 行）——
// <=640px：依据默认收起，点 formula 末尾小三角展开/收起；桌面端始终展开、不显示三角。
// 展开状态只存组件内（ref<Set<string>> 按 line.key），不写 localStorage。
const isMobile = ref(false)
const expandedBasis = ref<Set<string>>(new Set())

function isExpanded(key: string): boolean {
  return expandedBasis.value.has(key)
}

// 桌面端始终显示依据；移动端只在展开时显示
function showBasis(key: string): boolean {
  return !isMobile.value || isExpanded(key)
}

function toggleBasis(key: string) {
  const s = expandedBasis.value
  if (s.has(key)) s.delete(key)
  else s.add(key)
}

// —— 整块验算清单折叠（8 行信息过载，手机一屏一件事；不删内容只折叠）——
// 桌面(>640px)默认展开、手机(<=640px)默认收起；用户手动点过后本次会话记住，不被转屏覆盖。不写 localStorage。
const userToggled = ref(false)
const calcOpen = ref(
  typeof window === 'undefined' ? true : !window.matchMedia('(max-width: 640px)').matches,
)

function toggleCalc() {
  calcOpen.value = !calcOpen.value
  userToggled.value = true
}

let mql: MediaQueryList | null = null
function onMediaChange(e: MediaQueryListEvent) {
  isMobile.value = e.matches
  // 用户没手动点过时，转屏跟着切默认；点过就尊重他的选择，不被 resize 覆盖
  if (!userToggled.value) {
    calcOpen.value = !e.matches
  }
}

onMounted(() => {
  mql = window.matchMedia('(max-width: 640px)')
  isMobile.value = mql.matches
  if (!userToggled.value) {
    calcOpen.value = !mql.matches
  }
  mql.addEventListener('change', onMediaChange)
})

onUnmounted(() => {
  mql?.removeEventListener('change', onMediaChange)
})
</script>

<template>
  <section class="calc-list">
    <button class="calc-toggle" type="button" @click="toggleCalc">
      {{ calcOpen ? '详细验算' : '查看详细验算' }}
      <span class="caret">{{ calcOpen ? '▴' : '▾' }}</span>
    </button>
    <div v-show="calcOpen" class="calc-body">
    <div
      v-for="line in lines"
      :key="line.key"
      class="row"
      :class="{ 'is-free': line.key === 'free' }"
    >
      <div class="line-head">
        <span class="marker">{{ marker(line.key) }}</span>
        <span class="label">{{ line.label }}</span>
        <span class="formula">
          {{ line.formula }}
          <button
            v-if="isMobile && line.basis"
            type="button"
            class="basis-toggle"
            :class="{ expanded: isExpanded(line.key) }"
            :aria-expanded="isExpanded(line.key)"
            @click="toggleBasis(line.key)"
          >⌄</button>
        </span>
        <span
          class="value"
          :class="{ editable: !!line.sourceField }"
          @click="startEdit(line)"
        >
          <template v-if="editingKey === line.key">
            <input
              :ref="setEditInput"
              v-model="draft"
              class="edit-input"
              type="number"
              :min="fieldOf(line)?.min"
              :max="fieldOf(line)?.max"
              :step="fieldOf(line)?.step"
              @keydown="onEditKeydown($event, line)"
              @blur="commitEdit(line)"
            />
            <span class="unit">{{ fieldOf(line)?.unit }}</span>
          </template>
          <template v-else>
            {{ fmtVal(line.value) }}h
            <em v-if="line.key === 'free'" class="free-days">≈ {{ freeDaysText(line.value) }} 天</em>
            <span v-if="line.sourceField" class="edit-trigger" @click.stop="startEdit(line)">改</span>
          </template>
        </span>
      </div>
      <div v-if="line.basis && showBasis(line.key)" class="basis">{{ line.basis }}</div>
      <div v-if="editError && editError.key === line.key" class="edit-error">{{ editError.text }}</div>
    </div>
    </div>
  </section>
</template>

<style scoped>
.calc-list {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding-top: 8px;
}

/* 整块折叠头：一条安静的分隔线，不加背景/边框盒；整行可点 */
.calc-toggle {
  -webkit-appearance: none;
  appearance: none; /* 清掉 button 原生 outset 斜面——否则下/右边缘会渲染得更暗更粗 */
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  padding: 14px 0;
  border: 0; /* 先清零四边默认边框，再单独画上/下两条细线 */
  border-top: 1px solid var(--line);
  border-bottom: 1px solid var(--line);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 15px;
  cursor: pointer;
}

.calc-toggle:hover {
  color: var(--fg);
}

.caret {
  font-size: 12px;
  line-height: 1;
}

.row {
  padding: 12px 0;
  border-bottom: 1px solid var(--line); /* 分隔线，1px，不需要显眼 */
}

.row:last-child {
  border-bottom: none;
}

.line-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.marker {
  width: 16px;
  flex: 0 0 auto;
  text-align: center;
  color: var(--muted);
}

.label {
  flex: 0 0 auto;
  color: var(--fg);
}

.formula {
  flex: 1 1 auto;
  margin-left: 8px;
  color: var(--muted-strong);
  text-align: left; /* 折行后左对齐，不居中（居中长算式读起来会跳） */
}

.value {
  flex: 0 0 auto;
  margin-left: 16px;
  text-align: right;
  color: var(--fg);
  font-variant-numeric: tabular-nums; /* 小数位对齐 */
}

/* 可编辑行：value 有手型光标，「改」入口极轻（小号下划线，不是按钮） */
.value.editable {
  cursor: pointer;
}

.edit-trigger {
  margin-left: 6px;
  font-size: 13px;
  color: var(--muted);
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

/* 末行结论天数：弱化样式，不和强调色的小时数抢，但保证滚到底也能看见「天」 */
.free-days {
  font-style: normal;
  font-weight: 400;
  margin-left: 6px;
  font-size: 13px;
  color: var(--muted-strong);
}

.edit-trigger:hover {
  color: var(--muted-strong);
}

/* 原地输入框：高度随行高（font 继承 + 小 padding，不撑开版面），边框 --line、聚焦 --accent */
.value.editing {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
}

.edit-input {
  width: 60px;
  padding: 1px 6px;
  font: inherit;
  font-variant-numeric: tabular-nums;
  color: var(--fg);
  background: transparent;
  border: 1px solid var(--line);
  border-radius: 6px;
  text-align: right;
  -moz-appearance: textfield;
  appearance: textfield;
}

.edit-input:focus {
  outline: none;
  border-color: var(--accent);
}

.edit-input::-webkit-outer-spin-button,
.edit-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.unit {
  font-size: 13px;
  color: var(--muted);
}

.edit-error {
  margin-top: 4px;
  margin-left: 24px; /* 与 basis 对齐 */
  font-size: 13px;
  color: var(--muted-strong);
}

.basis {
  margin-top: 4px;
  margin-left: 24px; /* 对齐到 label 之后，避开行首标记 */
  font-size: 13px; /* 比 formula 小一号，不和主算式抢 */
  color: var(--muted);
  text-align: left;
}

/* 依据折叠小三角：固定宽度不撑开 layout；--muted 不抢 accent；展开朝上瞬时切换（无过渡） */
.basis-toggle {
  flex: 0 0 auto;
  width: 20px;
  height: 20px;
  margin-left: 4px;
  padding: 0;
  border: none;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 14px;
  line-height: 1;
  vertical-align: middle;
  cursor: pointer;
}

.basis-toggle.expanded {
  transform: rotate(180deg);
}

/* 末行「剩下的空白」：用主色加粗（靠 `=` 标记 + 加粗 + 换行布局区分，不占用强调色） */
.is-free .label,
.is-free .value {
  color: var(--fg);
  font-weight: 600;
}

.is-free .marker {
  color: var(--fg);
  font-weight: 600;
}

/* 末行「剩下的空白」是结论：formula 独占第二行全宽，value 留在第一行右侧（桌面也生效）。
   1500px 下末行长算式不折在 flex 项内部，整串完整排一行。 */
.is-free .line-head {
  flex-wrap: wrap;
  row-gap: 4px;
}

.is-free .formula {
  flex-basis: 100%;
  order: 3;
  margin-left: 24px; /* 对齐到 label 之后，避开行首标记 */
}

.is-free .value {
  order: 2;
  margin-left: auto;
}

/* 移动端 375px：label + value 一行，formula 换行左对齐 */
@media (max-width: 640px) {
  .line-head {
    flex-wrap: wrap;
    row-gap: 4px;
  }
  .formula {
    flex-basis: 100%;
    order: 3;
    margin-left: 24px;
  }
  .value {
    margin-left: auto;
    order: 2;
  }
  .basis {
    margin-left: 24px;
  }
}
</style>
