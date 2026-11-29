const KEY = 'artifearcia:ai-engravings'
export function readEngravings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '[[],[]]')
    return [0, 1].map(index => Array.isArray(saved?.[index]) ? saved[index]
      .filter(Array.isArray).map(stroke => stroke.filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.y))) : [])
  } catch { return [[], []] }
}
export function renderEngravings(graphics, x, y, width, height) {
  for (const drawing of readEngravings()) for (const stroke of drawing) {
    graphics.lineStyle(3, 0x263746, 1)
    if (stroke.length === 1) graphics.fillStyle(0x263746, 1).fillCircle(x + stroke[0].x * width, y + stroke[0].y * height, 2)
    for (let i = 1; i < stroke.length; i++) graphics.lineBetween(x + stroke[i - 1].x * width, y + stroke[i - 1].y * height, x + stroke[i].x * width, y + stroke[i].y * height)
  }
}
export function openEngravings(scene) {
  const drawings = readEngravings(); while (drawings.length < 2) drawings.push([])
  let slot = 0, stroke = null
  const panel = document.createElement('div')
  panel.style.cssText = 'position:fixed;inset:0;z-index:10000;background:#151820f5;color:white;display:flex;align-items:center;justify-content:center;flex-direction:column;font-family:Arial'
  const title = document.createElement('h2'); title.textContent = 'Engrave AI output'; panel.append(title)
  const hint = document.createElement('p'); hint.textContent = 'Save two drawings. Both appear at these positions on every AI output.'; panel.append(hint)
  const canvas = document.createElement('canvas'); canvas.width = 442; canvas.height = 285
  canvas.style.cssText = 'background:#f4f0e6;width:min(80vw,663px);touch-action:none'; panel.append(canvas)
  const ctx = canvas.getContext('2d'), buttons = document.createElement('div'); panel.append(buttons)
  document.body.append(panel); scene.input.enabled = false; scene.input.keyboard.enabled = false
  const draw = () => {
    ctx.clearRect(0, 0, 442, 285); ctx.lineWidth = 3; ctx.lineCap = 'round'
    drawings.forEach((drawing, index) => { ctx.strokeStyle = index === slot ? '#263746' : '#a4a4a4'; for (const line of drawing) {
      ctx.beginPath(); line.forEach((p, i) => i ? ctx.lineTo(p.x * 442, p.y * 285) : ctx.moveTo(p.x * 442, p.y * 285)); ctx.stroke()
      if (line.length === 1) { ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.arc(line[0].x * 442, line[0].y * 285, 2, 0, Math.PI * 2); ctx.fill() }
    } })
    title.textContent = 'Engrave AI output: drawing ' + (slot + 1)
  }
  const point = e => { const r = canvas.getBoundingClientRect(); return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) } }
  canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); stroke = [point(e)]; drawings[slot].push(stroke); draw() }
  canvas.onpointermove = e => { if (stroke) { stroke.push(point(e)); draw() } }
  canvas.onpointerup = canvas.onpointercancel = () => { stroke = null; draw() }
  const close = () => { panel.remove(); scene.input.enabled = true; scene.input.keyboard.enabled = true; scene.events.off('shutdown', close) }
  scene.events.once('shutdown', close)
  for (const [label, action] of [['Drawing 1', () => { slot = 0; draw() }], ['Drawing 2', () => { slot = 1; draw() }], ['Clear selected', () => { drawings[slot] = []; draw() }], ['Done', () => { localStorage.setItem(KEY, JSON.stringify(drawings)); close() }], ['Cancel', close]]) {
    const button = document.createElement('button'); button.textContent = label; button.style.cssText = 'padding:12px;margin:8px;cursor:pointer'; button.onclick = action; buttons.append(button)
  }
  draw()
}
