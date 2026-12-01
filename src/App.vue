<script setup lang="ts">
import { provide } from 'vue'
import { useAppState, APP_STATE_KEY } from './composables/useAppState'

provide(APP_STATE_KEY, useAppState()) // 只在 App 调一次，子页 inject
</script>

<template>
  <router-view />
</template>
