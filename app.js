// 当番表: a weekly duty roster for one galaxy. The roster is kept for everyone, each member's note for themself.
// The SDK in vendor/ is a copy of packages/app from the freverse repository, built with `pnpm build`.
import { AppError, connect } from './vendor/freverse-app/index.js'

const WEEK = 7 * 86_400_000
const AHEAD = 6
const $ = (id) => document.getElementById(id)
const el = (tag, text, className) => {
  const node = document.createElement(tag)
  if (text !== undefined) node.textContent = text
  if (className !== undefined) node.className = className
  return node
}

const status = $('status')
const say = (text, error = false) => {
  status.textContent = text
  status.classList.toggle('error', error)
}
const explain = (error) => {
  if (!(error instanceof AppError)) return '思わぬエラーが起きました。'
  const words = {
    needs_click: 'もう一度ボタンを押してください。',
    cancelled: 'やめました。',
    limit: '今日はこれ以上できません。明日また試してください。',
    permission: 'このアプリにはその許可がありません。管理者に頼んでください。',
    conflict: 'ほかの人が先に保存しました。もう一度試してください。',
    stopped: 'このアプリは止められています。',
  }
  return words[error.code] ?? error.message
}

/** Monday 00:00 of the week `at` is in, local time. */
const mondayOf = (at) => {
  const day = new Date(at)
  day.setHours(0, 0, 0, 0)
  day.setDate(day.getDate() - ((day.getDay() + 6) % 7))
  return day.getTime()
}
const short = (at) => new Date(at).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' })
const range = (monday) => `${short(monday)}〜${short(monday + WEEK - 86_400_000)}`

let app
let roster = { people: [], start: mondayOf(Date.now()) }
let notes = new Map()
let members = []
let membersNext = null

/** Who is on duty in the week starting at `monday`. */
const dutyOf = (monday) => {
  if (roster.people.length === 0) return null
  const weeks = Math.round((monday - roster.start) / WEEK)
  const n = roster.people.length
  return roster.people[((weeks % n) + n) % n]
}

function drawNow() {
  const monday = mondayOf(Date.now())
  const who = dutyOf(monday)
  $('duty').textContent = who ?? 'まだ決まっていません'
  $('week').textContent = range(monday)
  $('duty-note').textContent = who !== null && notes.get(who) ? `${who}さんの都合: ${notes.get(who)}` : ''
  $('announce').disabled = who === null || !app.can('write') || $('planet').options.length === 0
  $('now').hidden = false

  const list = $('upcoming')
  list.replaceChildren()
  for (let i = 1; i <= AHEAD && roster.people.length > 0; i++) {
    const start = monday + i * WEEK
    const who = dutyOf(start)
    const row = el('li')
    row.append(el('span', range(start), 'when'), el('span', who, 'who'))
    if (notes.get(who)) row.append(el('span', notes.get(who), 'note'))
    list.append(row)
  }
  $('next').hidden = roster.people.length === 0
}

function drawPeople() {
  const list = $('people')
  list.replaceChildren()
  const order = roster.people
  // Those on the roster first, in its order, then everyone else.
  const names = [...order, ...members.filter((m) => !order.includes(m))]
  for (const name of names) {
    const row = el('li')
    const label = el('label')
    const box = el('input')
    box.type = 'checkbox'
    box.name = 'person'
    box.value = name
    box.checked = order.includes(name)
    const place = order.indexOf(name)
    label.append(box, el('span', place >= 0 ? String(place + 1) : '', 'order'), el('span', name, 'who'))
    row.append(label)
    if (notes.get(name)) row.append(el('span', notes.get(name), 'note'))
    list.append(row)
  }
  $('more-people').hidden = membersNext === null
  $('roster').hidden = !app.can('members')
}

async function loadMembers() {
  if (!app.can('members')) return
  const page = await app.call('members', membersNext === null ? {} : { cursor: membersNext })
  members = [...members, ...page.members.map((m) => m.username)]
  membersNext = page.next
}

async function loadNotes() {
  if (!app.can('keep')) return
  notes = new Map()
  let cursor
  do {
    const page = await app.everyone(cursor)
    for (const { username, value } of page.values) if (typeof value?.note === 'string' && value.note !== '') notes.set(username, value.note)
    cursor = page.next ?? undefined
  } while (cursor !== undefined)
  $('note').value = notes.get(app.hello.user.username) ?? ''
  $('mine').hidden = false
}

async function loadPosts() {
  const planet = $('planet').value || app.hello.planets[0]?.name
  if (planet === undefined) return
  const { posts } = await app.call('posts', { planet, sort: 'new' })
  const list = $('posts')
  list.replaceChildren()
  for (const post of posts.slice(0, 5)) {
    const row = el('li')
    const link = el('a', undefined, 'post')
    link.href = '#'
    link.addEventListener('click', (e) => {
      e.preventDefault()
      app.call('go', { post: post.id }).catch((error) => say(explain(error), true))
    })
    const by = post.anonymous || post.author === null ? '匿名' : post.author
    link.append(el('span', post.title, 'title'), el('span', `${by}・${short(post.createdAt)}${post.app ? `・${post.app.name}から` : ''}`, 'by'))
    row.append(link)
    list.append(row)
  }
  if (posts.length === 0) list.append(el('li', 'まだ投稿はありません。', 'muted'))
  $('recent').hidden = false
}

async function loadRoster() {
  const { value } = await app.shared()
  if (value && Array.isArray(value.people) && typeof value.start === 'number') roster = value
}

/** Runs one action from a tap, saying what happened. */
const act = (button, work, done) => async (event) => {
  event.preventDefault()
  button.disabled = true
  say('')
  try {
    await work()
    if (done) say(done)
  } catch (error) {
    say(explain(error), true)
  } finally {
    button.disabled = false
    drawNow()
  }
}

async function main() {
  app = await connect({ needs: ['write', 'keep', 'members'] })
  for (const planet of app.hello.planets.filter((p) => p.posts)) $('planet').append(new Option(planet.title || planet.name, planet.name))
  $('planet').hidden = $('planet').options.length < 2
  await Promise.all([loadRoster(), loadNotes(), loadMembers()])
  drawNow()
  drawPeople()
  say('')
  await loadPosts()

  $('planet').addEventListener('change', () => loadPosts().catch((error) => say(explain(error), true)))

  $('announce').addEventListener('click', act($('announce'), async () => {
    const monday = mondayOf(Date.now())
    const who = dutyOf(monday)
    const lines = [`${range(monday)} の当番は **${who}** さんです。`, '']
    for (let i = 1; i <= 3; i++) lines.push(`- ${range(monday + i * WEEK)}: ${dutyOf(monday + i * WEEK)}`)
    await app.call('createPost', { planet: $('planet').value, kind: 'text', title: `今週の当番: ${who}`, body: lines.join('\n') })
    await loadPosts()
  }, 'チャンネルに投稿しました。'))

  $('note-form').addEventListener('submit', act($('note-form').querySelector('button'), async () => {
    const note = $('note').value.trim()
    await app.keep(note === '' ? null : { note })
    await loadNotes()
    drawPeople()
  }, '都合を保存しました。'))

  $('roster-form').addEventListener('submit', act($('roster-form').querySelector('button[type="submit"]'), async () => {
    const ticked = [...document.querySelectorAll('input[name="person"]:checked')].map((box) => box.value)
    // Keep the order people already had, and add the newly ticked at the end.
    const people = [...roster.people.filter((p) => ticked.includes(p)), ...ticked.filter((p) => !roster.people.includes(p))]
    roster = await app.update((old) => ({ people, start: old?.start ?? mondayOf(Date.now()) }))
    drawPeople()
  }, '当番表を保存しました。'))

  $('more-people').addEventListener('click', act($('more-people'), async () => {
    await loadMembers()
    drawPeople()
  }))
}

main().catch((error) => say(explain(error), true))
