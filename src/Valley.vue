<script setup>
import { computed, ref } from 'vue'
import { Eye, EyeOff, ZoomIn, ZoomOut, Hammer, PencilLine } from '@lucide/vue'
import { FIELDS } from '../game/rules.js'
import { label } from './useVillage.js'

const props = defineProps({ village: Object, selected: Number })
const emit = defineEmits(['choose', 'profile'])
// Anchors in percentages of the painting. Hit boxes and art scale together.
const anchors = [
  [20, 31],
  [31, 15],
  [10, 14],
  [15, 51],
  [80, 59],
  [92, 52],
  [68, 75],
  [84, 84],
  [87, 14],
  [73, 27],
  [90, 35],
  [65, 12],
  [45, 16],
  [56, 20],
  [26, 69],
  [37, 74],
  [24, 86],
  [47, 85],
]
const hidden = ref(false)
const zoom = ref(false)
const frame = ref(null)
const layer = ref(null)
const shift = ref([0, 0])
const drag = ref(null)
let moved = false
const transform = computed(() =>
  zoom.value ? 'translate(' + shift.value[0] + 'px,' + shift.value[1] + 'px) scale(1.65)' : 'none',
)
function pan(x, y) {
  const clamp = (a, b) => Math.max(-b, Math.min(b, a))
  shift.value = [clamp(x, frame.value.clientWidth * 0.325), clamp(y, frame.value.clientHeight * 0.325)]
}
function toggleZoom() {
  zoom.value = !zoom.value
  const [x, y] = anchors[props.selected]
  pan((50 - x) * frame.value.clientWidth * 0.0165, (50 - y) * frame.value.clientHeight * 0.0165)
}
function down(e) {
  moved = false
  if (!zoom.value) return
  drag.value = { x: e.clientX, y: e.clientY, start: shift.value, pointer: e.pointerId }
}
function move(e) {
  const d = drag.value
  if (!d || d.pointer !== e.pointerId) return
  const x = e.clientX - d.x,
    y = e.clientY - d.y
  if (Math.abs(x) + Math.abs(y) < 6 && !moved) return
  if (!moved) layer.value.setPointerCapture(d.pointer)
  moved = true
  pan(d.start[0] + x, d.start[1] + y)
}
function choose(e, id) {
  if (moved && e.detail) return
  emit('choose', id)
}
function focus(id) {
  if (!zoom.value) return
  const [x, y] = anchors[id]
  pan((50 - x) * frame.value.clientWidth * 0.0165, (50 - y) * frame.value.clientHeight * 0.0165)
}
defineExpose({ focus })
</script>

<template>
  <section ref="frame" class="valley" aria-label="村莊資源田地圖">
    <div
      class="terrain"
      ref="layer"
      :class="{ zoom, dragging: drag }"
      :style="{ transform }"
      @pointerdown="down"
      @pointermove="move"
      @pointerup="drag = null"
      @pointercancel="drag = null"
    >
      <img class="painting" alt="" src="/art/village.webp" draggable="false" />
      <div class="specks" aria-hidden="true">
        <i
          v-for="i in 16"
          :key="i"
          :style="{
            left: ((i * 37) % 97) + '%',
            top: ((i * 29) % 94) + '%',
            animationDelay: -i * 1.9 + 's',
          }"
        ></i>
      </div>
      <template v-if="!hidden">
        <button class="town" @click="emit('profile')" aria-label="編輯村名與領主">
          <span>{{ village.name }}</span><PencilLine :size="14" />
        </button>
        <button
          v-for="(field, id) in FIELDS"
          :key="id"
          class="spot"
          :class="{ selected: id === selected, working: village.job?.id === id }"
          :style="{ left: anchors[id][0] + '%', top: anchors[id][1] + '%' }"
          :aria-pressed="id === selected"
          :aria-label="
            label(id) + '，等級 ' + village.levels[id] + (village.job?.id === id ? '，施工中' : '')
          "
          @click="choose($event, id)"
          @focus="$event.target.matches(':focus-visible') && focus(id)"
        >
          <span class="coin"
            ><i class="item" :data-kind="field.type"></i>
            <b v-if="village.job?.id === id"><Hammer :size="14" /></b
            ><b v-else>{{ village.levels[id] }}</b>
          </span>
          <span class="maplabel" :class="{ below: anchors[id][1] < 24 }">{{ label(id) }}</span>
        </button>
      </template>
    </div>
    <div class="maptools">
      <button
        :aria-label="hidden ? '顯示地圖標記' : '隱藏地圖標記'"
        :title="hidden ? '顯示地圖標記' : '隱藏地圖標記'"
        @click="hidden = !hidden"
      >
        <EyeOff v-if="hidden" /><Eye v-else />
      </button>
      <button
        :aria-label="zoom ? '縮回全景' : '放大地圖'"
        :title="zoom ? '縮回全景' : '放大地圖'"
        @click="toggleZoom"
      >
        <ZoomOut v-if="zoom" /><ZoomIn v-else />
      </button>
    </div>
    <div class="map-hint" v-if="zoom">拖曳移動地圖</div>
  </section>
</template>
