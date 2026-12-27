<script setup>
import { ref, computed, nextTick } from 'vue'
import {
  ArrowRight,
  BookOpen,
  Castle,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Hammer,
  History,
  Layers3,
  Leaf,
  MapPinned,
  Pickaxe,
  Play,
  Timer,
  UserRound,
  X,
  Check,
  Hourglass,
  Wheat,
  Trees,
  Mountain,
  Box,
  Sparkles,
  CircleAlert,
  Share2,
  Trophy,
  ExternalLink,
} from '@lucide/vue'
import {
  RACE,
  FIELDS,
  KINDS,
  OUTPUT,
  HOUR,
  rates,
  quote,
  boost,
  canAfford,
  MOCK_SECONDS,
  PER_BUILD,
  PER_DAY,
} from '../game/rules.js'
import { useVillage, clock, label } from './useVillage.js'
import Valley from './Valley.vue'
import { invitation, readGoal } from '../game/challenge.js'

const { village: v, ready, busy, simulation, failure, message, send, connect, notify } = useVillage()
const selected = ref(0)
const mode = ref('field')
const map = ref()
const field = computed(() => FIELDS[selected.value])
const kind = computed(() => KINDS[field.value.type])
const level = computed(() => v.value.levels[selected.value])
const next = computed(() => quote(selected.value, level.value))
const production = computed(() => rates(v.value.levels))
const page = new URL(window.location.href)
const goal = readGoal(page)
const hourly = computed(() => production.value.reduce((sum, n) => sum + n, 0))
const draft = computed(() => invitation(v.value.name, hourly.value, page))
const amounts = computed(() => v.value.stock.map((x) => Math.floor(x / HOUR)))
const job = computed(() => v.value.job)
const remaining = computed(() => (job.value ? job.value.end - v.value.at : 0))
const percent = computed(() =>
  job.value ? 100 * (1 - remaining.value / (job.value.end - job.value.start)) : 0,
)
const enough = computed(() => next.value && canAfford(v.value.stock, next.value.cost))
const disabled = computed(() => !ready.value || busy.value || !!failure.value)
const jobHere = computed(() => job.value?.id === selected.value)
const locked = computed(
  () =>
    job.value?.boosts >= PER_BUILD ||
    v.value.rewarded >= PER_DAY ||
    remaining.value <= MOCK_SECONDS * 1000,
)
const reward = computed(() =>
  remaining.value <= 300000 ? '立即完工' : '縮短 ' + clock(boost(remaining.value)),
)
const fmt = (n) => n.toLocaleString('en-US')
const icons = [Trees, Box, Mountain, Wheat]
const view = ref('')
const modal = ref()
const lord = ref(''),
  name = ref('')
const watching = ref(null)
const adLeft = computed(() => Math.max(0, (watching.value?.ready ?? 0) - v.value.at))
const actLabel = computed(() => {
  if (!ready.value) return '載入村莊中…'
  if (!next.value) return '已達最高等級'
  if (job.value) return jobHere.value ? '升級進行中' : '工人忙碌中'
  if (!enough.value) {
    const wait = Math.max(
      ...next.value.cost.map((cost, t) => (cost * HOUR - v.value.stock[t]) / production.value[t]),
    )
    return '資源備齊還需 ' + clock(wait)
  }
  return '升級至 Lv. ' + next.value.level
})

function select(id, center = false) {
  selected.value = id
  mode.value = 'field'
  if (center) map.value.focus(id)
}
function overview(type) {
  mode.value = 'list'
  if (type !== undefined) {
    const id = FIELDS.findIndex((f) => f.type === type)
    selected.value = id
    map.value.focus(id)
    nextTick(() => document.getElementById('list-' + type)?.scrollIntoView({ block: 'nearest' }))
  }
}
function open(what) {
  message.value = ''
  view.value = what
  if (what === 'profile') {
    lord.value = v.value.lord
    name.value = v.value.name
  }
  nextTick(() => modal.value.showModal())
}
function close() {
  modal.value.close()
  view.value = ''
  watching.value = null
}
async function profile() {
  if (await send('rename', { lord: lord.value, name: name.value })) {
    close()
    notify('已儲存領主資料')
  }
}
async function copyInvite() {
  const { text, link } = draft.value
  try {
    await navigator.clipboard.writeText([text, link].filter(Boolean).join('\n'))
    notify('已複製戰帖')
  } catch {
    notify('請長按或選取上面的內容來複製')
  }
}
async function build() {
  const id = selected.value
  if (await send('build', { id, level: level.value })) notify(label(id) + ' 開始升級')
}
async function watch() {
  const { id, start } = job.value
  if (await send('watch', { id, start })) {
    watching.value = { ...job.value.mock, id, start }
    open('ad')
  }
}
async function claim() {
  const { id, start, token } = watching.value
  const prev = job.value?.end
  const ok = await send('claim', { id, start, token })
  if (!failure.value) close()
  if (ok) notify(job.value ? '已縮短 ' + clock(prev - job.value.end) : label(id) + ' 升級完成！')
}
function doneAt(t) {
  return new Date(t).toLocaleString('zh-TW', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}
</script>

<template>
  <div class="game">
    <header class="mast">
      <div class="top">
        <div class="brand">
          <img src="/crest.svg" alt="" />
          <div>脆上建國<small>WARGAMES</small></div>
        </div>
        <div class="stores" aria-label="村莊庫存">
          <button
            v-for="(k, t) in KINDS"
            :key="k.name"
            @click="overview(t)"
            :aria-label="k.resource + ' ' + amounts[t] + '，每小時 ' + production[t] + '，查看資源田'"
          >
            <i class="item" :data-kind="t"></i>
            <span
              ><b>{{ ready ? fmt(amounts[t]) : '—' }}</b
              ><small>+{{ fmt(production[t]) }}<span> /時</span></small></span
            >
          </button>
        </div>
        <div class="actions">
          <button class="account" @click="open('profile')" aria-label="領主資料">
            <span class="portrait"><UserRound :size="21" /></span>
            <span class="who"
              >{{ v.lord }}<small>{{ RACE.name }} · 訪客</small></span
            >
            <ChevronDown :size="14" />
          </button>
          <button class="help" @click="open('help')" aria-label="遊戲說明" title="遊戲說明">
            <CircleHelp :size="22" />
          </button>
        </div>
      </div>
      <button v-if="ready && goal" class="goal" @click="open('invite')">
        <Trophy :size="17" />{{ hourly >= goal ? '挑戰成功！換你下戰帖' : '好友挑戰 · 全村時產' }}
        <b>{{ hourly }} / {{ goal }}</b
        ><ChevronRight :size="16" />
      </button>
    </header>

    <main>
      <Valley ref="map" :village="v" :selected="selected" @choose="select" @profile="open('profile')" />
      <aside class="panel" aria-label="村莊管理">
        <nav class="tabs" aria-label="管理分頁">
          <button :aria-pressed="mode === 'field'" @click="mode = 'field'"><Leaf />資源田</button>
          <button :aria-pressed="mode === 'list'" @click="overview()"><Layers3 />村莊總覽</button>
        </nav>

        <section v-if="mode === 'field'" class="details" :class="{ building: jobHere }">
          <div class="feature">
            <div class="glow"><i class="item" :data-kind="field.type"></i></div>
            <div class="identity">
              <div class="eyebrow">
                地塊 {{ String(selected + 1).padStart(2, '0') }} <span>／</span> 18
              </div>
              <h1>
                {{ field.name }}<span>Lv. {{ level }}</span>
              </h1>
              <div class="yield">
                {{ kind.resource }}時產 <b>{{ OUTPUT[level] }}</b><template v-if="next"
                  ><ArrowRight :size="15" /><strong>{{ OUTPUT[level + 1] }}</strong></template
                >
              </div>
            </div>
          </div>
          <div class="ornament"><i></i></div>
          <div v-if="next" class="upgrade">
            <h2>{{ jobHere ? '本次升級用量' : '升級所需資源' }}</h2>
            <div class="costs">
              <div
                v-for="(k, t) in KINDS"
                :key="k.name"
                :class="{ short: !jobHere && next.cost[t] > amounts[t] }"
              >
                <i class="item" :data-kind="t"></i>
                <small>{{ k.resource }}</small><b>{{ fmt(next.cost[t]) }}</b>
              </div>
            </div>
            <div class="duration">
              <Clock3 :size="16" />建造時間<b>{{ clock(next.duration) }}</b>
            </div>
          </div>
          <div class="maxed" v-else><Sparkles />這塊田已達最高等級</div>
          <button class="cta" data-test="build" :disabled="disabled || !!job || !enough" @click="build">
            <Hammer :size="20" />{{ actLabel }}
          </button>
        </section>

        <section v-else class="overview">
          <div v-for="(k, t) in KINDS" :key="k.name" :id="'list-' + t" class="sector">
            <div class="section-title">
              <component :is="icons[t]" :size="18" />
              <h2>{{ k.name }}</h2>
              <strong>+{{ fmt(production[t]) }} /時</strong>
            </div>
            <div class="fieldList">
              <template v-for="(f, id) in FIELDS" :key="id">
                <button
                  v-if="f.type === t"
                  :class="{ current: id === selected }"
                  @click="select(id, true)"
                  :aria-label="label(id) + '，等級 ' + v.levels[id]"
                >
                  <i class="item" :data-kind="t"></i><span>{{ String(f.number).padStart(2, '0') }}</span>
                  <Hammer v-if="job?.id === id" :size="14" /><b v-else>Lv.{{ v.levels[id] }}</b>
                </button>
              </template>
            </div>
          </div>
        </section>

        <section class="queue" :class="{ active: job }" aria-label="建造佇列">
          <div class="section-title">
            <Hammer :size="18" />
            <h2>建造佇列</h2>
            <small>{{ job ? 1 : 0 }} / 1</small>
            <button class="history" title="完工紀錄" aria-label="完工紀錄" @click="open('history')">
              <History :size="18" />
            </button>
          </div>
          <div class="empty" v-if="!job"><Hourglass :size="17" />目前沒有施工中的建築</div>
          <template v-else>
            <button class="ongoing" @click="select(job.id, true)">
              <i class="item" :data-kind="FIELDS[job.id].type"></i>
              <span
                >{{ label(job.id) }} <small>Lv. {{ v.levels[job.id] + 1 }}</small></span
              >
              <b>{{ clock(remaining) }}</b><ChevronRight :size="15" />
            </button>
            <div
              class="track"
              role="progressbar"
              aria-label="施工進度"
              :aria-valuenow="Math.round(percent)"
              aria-valuemin="0"
              aria-valuemax="100"
            >
              <div :style="{ width: percent + '%' }"></div>
            </div>
            <button
              v-if="simulation"
              class="ad"
              data-test="watch"
              :disabled="disabled || locked"
              @click="watch"
            >
              <Play fill="currentColor" :size="15" />
              {{
                locked
                  ? remaining <= MOCK_SECONDS * 1000
                    ? '即將完工'
                    : '已達加速上限'
                  : '模擬看廣告 · ' + reward
              }}
            </button>
          </template>
        </section>
      </aside>
    </main>
    <footer>
      <span
        ><span class="signal" :class="{ bad: failure }"></span
        >{{ failure ? '連線中斷' : ready ? '已自動儲存' : '連線中…' }}</span
      >
      <button class="share" @click="open('invite')" :disabled="!ready">
        <Share2 :size="15" />脆上下戰帖
      </button>
      <button @click="open('help')"><BookOpen :size="15" />新手指南</button>
    </footer>

    <div v-if="failure && !view" class="toast problem" role="alert">
      <CircleAlert :size="18" />{{ failure }}<button @click="connect" :disabled="busy">重新連線</button>
    </div>
    <div v-else-if="message && !view" class="toast" role="status">{{ message }}</div>
    <dialog ref="modal" aria-labelledby="dialog-title" @cancel.prevent="close" @click.self="close">
      <div class="paper">
        <button class="close" aria-label="關閉" @click="close"><X :size="20" /></button>
        <form v-if="view === 'profile'" @submit.prevent="profile">
          <h2 id="dialog-title"><Castle />領主資料</h2>
          <label
            >領主名稱<input v-model.trim="lord" required maxlength="12" placeholder="請輸入領主名稱"
          /></label>
          <label
            >村莊名稱<input v-model.trim="name" required maxlength="12" placeholder="請輸入村莊名稱"
          /></label>
          <p>種族 · {{ RACE.name }}　／　訪客存檔</p>
          <p>進度會存到伺服器。請用同一個瀏覽器回來，清除網站資料後將無法找回這座村莊。</p>
          <button class="cta" :disabled="disabled || !name || !lord">
            <Check :size="18" />儲存名稱
          </button>
        </form>
        <template v-if="view === 'invite'">
          <h2 id="dialog-title"><Trophy />時產挑戰</h2>
          <p v-if="goal">
            好友的目標是每小時 {{ goal }} 份。你目前每小時產出 {{ hourly }} 份，{{
              hourly >= goal ? '已達成挑戰！' : '還差 ' + (goal - hourly) + ' 份。'
            }}
          </p>
          <p class="invite-text">
            {{ draft.text }}<template v-if="draft.link"><br />{{ draft.link }}</template>
          </p>
          <p>
            {{
              draft.link
                ? '朋友點連結後，能在自己的村莊挑戰這個目標。'
                : '本機試玩只分享文字，上線後才會附上挑戰連結。'
            }}發文前可以在 Threads 編輯內容。
          </p>
          <a class="cta" :href="draft.intent" target="_blank" rel="noreferrer noopener"
            ><ExternalLink :size="18" />前往 Threads 撰寫</a
          >
          <button class="skip" @click="copyInvite">複製戰帖</button>
          <p role="status" v-if="message">{{ message }}</p>
        </template>
        <template v-if="view === 'history'">
          <h2 id="dialog-title"><History />完工紀錄</h2>
          <p v-if="!v.history.length">第一塊田升級完成後，會在這裡顯示最近 12 筆紀錄。</p>
          <div class="record" v-for="h in v.history" :key="h.at">
            <i class="item" :data-kind="FIELDS[h.id].type"></i>
            {{ label(h.id) }} · Lv. {{ h.level }} <small>{{ doneAt(h.at) }}</small>
          </div>
        </template>
        <template v-if="view === 'help'">
          <h2 id="dialog-title"><BookOpen />新手指南</h2>
          <h3><MapPinned />從一塊田開始</h3>
          <p>
            點選地圖標記或從村莊總覽選田。村裡有 4 座伐木場、4 座黏土坑、4 座鐵礦場和 6 塊農田，最高 10
            級。數字代表這塊田目前的等級。
          </p>
          <h3><Pickaxe />建造與生產</h3>
          <p>
            每種資源起始
            500。升級時扣除材料，一次可施工一塊田。上方綠色數字是每小時產量。離開後照常生產，工程完成後自動提高產量。
          </p>
          <template v-if="simulation">
            <h3><Timer />模擬廣告加速</h3>
            <p>
              完成 {{ MOCK_SECONDS }} 秒模擬可縮短剩餘工時 20%，最少 5 分鐘、最多 1 小時，不足 5
              分鐘直接完工。每項工程限 {{ PER_BUILD }} 次，每日限 {{ PER_DAY }} 次，台灣時間午夜重置。
            </p>
          </template>
          <h3><UserRound />保留村莊</h3>
          <p>
            點村名可以改名。目前為訪客存檔，請保留此瀏覽器的網站資料。從 Threads
            切換到其他瀏覽器會建立獨立村莊。
          </p>
        </template>
        <template v-if="view === 'ad'">
          <h2 id="dialog-title"><Play />模擬獎勵廣告</h2>
          <div class="mock">
            <i class="item" :data-kind="FIELDS[watching.id].type"></i>
            <strong>{{ label(watching.id) }} · {{ job ? reward : '工程已完成' }}</strong>
            <div class="track">
              <div :style="{ width: 100 - Math.min(100, adLeft / (MOCK_SECONDS * 10)) + '%' }"></div>
            </div>
            <small
              >此工程剩 {{ PER_BUILD - (job?.boosts || 0) }} 次　今日剩
              {{ PER_DAY - v.rewarded }} 次</small
            >
          </div>
          <button class="cta" :disabled="disabled || !!adLeft || !job" @click="claim">
            {{ adLeft ? '模擬播放中 ' + Math.ceil(adLeft / 1000) + ' 秒' : '領取加速' }}
          </button>
          <button class="skip" @click="close">{{ job ? '略過，不領取獎勵' : '關閉' }}</button>
        </template>
        <p v-if="failure" role="alert" class="short">
          {{ failure }} <button @click="connect">重新連線</button>
        </p>
        <p v-else-if="message && view === 'profile'" role="status">{{ message }}</p>
      </div>
    </dialog>
  </div>
</template>
