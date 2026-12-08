<script setup lang="ts">
// /settings：数据导出 / 导入 / 清空（§8.1「能导出」）。
// 导出与导入共用同一份 JSON 字符串 + 同一套 validateAppState 校验，不允许两条路径。
import { computed, inject, ref } from 'vue'
import { useRouter } from 'vue-router'
import { APP_STATE_KEY, makeDefaultState } from '../composables/useAppState'
import { validateAppState } from '../utils/validateAppState'
import type { AppState } from '../types'

const state = inject(APP_STATE_KEY)!
const router = useRouter()

// 导出内容：同一个字符串，下载 / 剪贴板两处都用它
const jsonString = computed(() => JSON.stringify(state, null, 2))

const copied = ref(false)
const message = ref('') // 成功提示（导入成功）
const error = ref('') // 失败提示（校验不过 / 剪贴板异常）
const fileInput = ref<HTMLInputElement | null>(null)
const pasteText = ref('') // 导入区手动粘贴的 JSON 文本

function today(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

// —— 导出 ——
function downloadJson() {
  const blob = new Blob([jsonString.value], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `hours-app-${today()}.json`
  a.click()
  URL.revokeObjectURL(url)
}

async function copyToClipboard() {
  try {
    await navigator.clipboard.writeText(jsonString.value)
    copied.value = true
    setTimeout(() => (copied.value = false), 2000)
  } catch (e) {
    error.value = `复制失败：${e instanceof Error ? e.message : String(e)}`
  }
}

// —— 导入（文件与手动粘贴共用 doImport，不许两条校验路径）——
function importFromFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = '' // 重置，允许连续选同一文件
  if (!file) return
  file.text().then(doImport).catch(() => {
    error.value = '读取文件失败'
  })
}

// 手动粘贴导入：不用 navigator.clipboard.readText()（iOS Safari 会拒绝），
// 用户自己 Cmd+V / 长按粘贴进 textarea，点导入走同一个 doImport。
function importFromPaste() {
  const text = pasteText.value.trim()
  if (!text) {
    error.value = '请先粘贴 JSON 内容'
    return
  }
  doImport(text)
}

function doImport(text: string) {
  const result = validateAppState(text)
  if (!result.ok) {
    error.value = result.error
    message.value = ''
    return
  }
  applyState(result.state)
  error.value = ''
  message.value = `已导入 ${result.state.courses.length} 门课程 · ${result.state.totalWeeksInSemester} 周`
  setTimeout(() => router.push('/report'), 1500)
}

// 把校验通过后的干净 state 整体写回单例（deep watch 会自动落 localStorage）
function applyState(imported: AppState) {
  state.version = imported.version
  state.semesterStartDate = imported.semesterStartDate
  state.totalWeeksInSemester = imported.totalWeeksInSemester
  state.courses = imported.courses
  state.weekPlans = imported.weekPlans
  state.assumptions = imported.assumptions
  if (imported.rawInput) {
    state.rawInput = imported.rawInput
  } else {
    delete state.rawInput
  }
}

// —— 清空 ——
function clearData() {
  if (!window.confirm('确定清空所有数据？此操作不可恢复，将恢复为默认状态')) return
  const fresh = makeDefaultState()
  state.version = fresh.version
  state.semesterStartDate = fresh.semesterStartDate
  state.totalWeeksInSemester = fresh.totalWeeksInSemester
  state.courses = fresh.courses
  state.weekPlans = fresh.weekPlans
  state.assumptions = fresh.assumptions
  delete state.rawInput
  router.push('/setup')
}
</script>

<template>
  <main class="page">
    <header class="page-head">
      <h1>设置</h1>
      <RouterLink to="/setup" class="back-link">← 回录入页</RouterLink>
    </header>

    <section class="block">
      <h2>导出数据</h2>
      <p class="hint">把课程、周计划、假设打包成一个 JSON 文件，方便备份或换设备</p>
      <div class="row">
        <button type="button" class="primary" @click="downloadJson">下载 .json</button>
        <button type="button" @click="copyToClipboard">{{ copied ? '已复制' : '复制到剪贴板' }}</button>
      </div>
    </section>

    <section class="block">
      <h2>导入数据</h2>
      <p class="hint">从之前导出的 JSON 恢复，会覆盖当前数据</p>
      <div class="row">
        <button type="button" @click="fileInput?.click()">选择文件</button>
        <input
          ref="fileInput"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="importFromFile"
        />
      </div>
      <textarea
        v-model="pasteText"
        class="paste-area"
        rows="6"
        placeholder="把 JSON 文本粘贴到这里（仅在跨设备复制时用）。同一台手机上备份恢复，请用上面的「选择文件」"
      />
      <button type="button" class="primary import-btn" @click="importFromPaste">导入</button>
    </section>

    <section class="block">
      <h2>清空数据</h2>
      <p class="hint">删除全部数据，恢复默认状态。此操作不可恢复，<span class="hint-accent">建议先导出一份备份。</span></p>
      <button type="button" class="danger" @click="clearData">清空数据</button>
    </section>

    <p v-if="message" class="message">
      {{ message }}
      <RouterLink to="/report" class="to-report-link">→ 查看报告 →</RouterLink>
    </p>
    <p v-if="error" class="error">{{ error }}</p>
  </main>
</template>

<style scoped>
.page {
  gap: 20px; /* 三个区块之间 20px（覆盖全局 .page 的 16px） */
}

.page-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
}

.back-link {
  font-size: 0.9em; /* 小一号 */
  color: var(--muted);
  text-decoration: none;
}

.back-link:hover {
  color: var(--accent);
}

.block {
  padding: 24px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
}

.block h2 {
  font-size: 15px;
  color: var(--muted);
  letter-spacing: 0.04em;
  margin: 0;
}

.hint {
  color: var(--muted);
  font-size: 14px;
  margin-top: 6px;
}

.hint-accent {
  color: var(--danger); /* 数据丢失警告，用 danger 不用 accent */
}

.row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 16px; /* 内容区离标题 16px */
}

button {
  padding: 10px 18px;
  font: inherit;
  font-size: 15px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: transparent;
  color: var(--fg);
  cursor: pointer;
}

/* 主操作：下载 / 导入 */
button.primary {
  border-color: var(--accent);
  color: var(--accent);
}

button.primary:hover {
  background: var(--accent);
  color: var(--bg);
}

/* 危险操作：清空数据 */
button.danger {
  border-color: var(--danger);
  color: var(--danger);
  margin-top: 16px;
}

button.danger:hover {
  background: var(--danger);
  color: var(--fg);
}

.hidden {
  display: none;
}

.paste-area {
  width: 100%;
  margin-top: 12px;
  padding: 12px;
  font: inherit;
  font-size: 14px;
  line-height: 1.6;
  color: var(--fg);
  background: var(--track);
  border: 1px solid var(--line);
  border-radius: 8px;
  resize: vertical;
}

.paste-area::placeholder {
  color: var(--muted);
}

.paste-area:focus {
  border-color: var(--accent);
  outline: none;
}

.import-btn {
  margin-top: 12px;
}

.message {
  color: var(--fg);
  font-weight: 600;
}

.message .to-report-link {
  margin-left: 8px;
  color: var(--accent);
  font-weight: 600;
  text-decoration: none;
}

.message .to-report-link:hover {
  text-decoration: underline;
}

.error {
  color: var(--muted-strong);
  font-size: 0.9em;
}
</style>
