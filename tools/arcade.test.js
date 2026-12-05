// Тест игровой логики аркады: прогоняем кадры в мини-DOM без браузера.
// Проверяем спавн/попадания, потерю жизней, конец игры, перезарядку и рестарт.
const fs = require('fs');
const path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const src = html.split('<script>')[1].split('</script>')[0];

const handlers = {};
const texts = [];
function makeEl(id) {
  const ctx = {
    fillText(t) { texts.push(String(t)); },
    createLinearGradient() { return { addColorStop() {} }; },
  };
  for (const m of ['clearRect', 'fillRect', 'beginPath', 'closePath', 'moveTo', 'lineTo',
    'stroke', 'fill', 'arc', 'ellipse', 'save', 'restore', 'translate', 'rotate']) ctx[m] = () => {};
  return {
    id, textContent: '', value: '', hidden: true, disabled: false,
    width: 800, height: 600, style: {}, children: [], scrollTop: 0, scrollHeight: 100,
    classList: { toggle() {}, add() {}, remove() {} },
    listeners: {},
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); handlers[id + ':' + type] = fn; },
    setAttribute() {}, appendChild(c) { this.children.push(c); }, replaceChildren() { this.children = []; },
    focus() {}, setSelectionRange() {}, getContext() { return ctx; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; },
    get firstElementChild() { return makeEl(id + '-child'); },
  };
}

const cache = {};
const document = {
  title: '',
  getElementById(id) { return cache[id] || (cache[id] = makeEl(id)); },
  createElement(tag) { return makeEl(tag); },
};

const frames = [];
let frameId = 0;
const window = {
  location: { protocol: 'http:' },
  matchMedia: () => ({ matches: false }),
  requestAnimationFrame(fn) { frames.push(fn); return ++frameId; },
  cancelAnimationFrame() {},
  addEventListener(type, fn) { handlers['window:' + type] = fn; },
};

const state = { mission: 1, total: 13, title: 'Брифинг', brief: '...', goal: '...',
  hint: '...', done: 0, step_done: 0, step_total: 1, score: 0,
  cwd: '/home/analyst', completed: false };
const fetch = async () => ({ ok: true, status: 200, json: async () => state,
  body: { getReader() {} } });

// Детерминированные враги: метеоры летят точно в центр, где стоит кораблик.
const deterministicMath = Object.create(Math);
deterministicMath.random = () => 0.5;

new Function('document', 'window', 'fetch', 'setTimeout', 'clearTimeout',
  'setInterval', 'clearInterval', 'AbortController', 'Math', src)(
  document, window, fetch,
  () => 1, () => {}, () => 1, () => {}, AbortController, deterministicMath
);

let now = 0;
function tick(ms = 100) {
  now += ms;
  const pending = frames.splice(0);
  for (const fn of pending) fn(now);
}

if (!handlers['arcade-btn:click']) throw new Error('нет обработчика кнопки аркады');
handlers['arcade-btn:click']();
if (cache['arcade-overlay'].hidden) throw new Error('аркада не открылась');
if (!cache['arcade-lives'].textContent.includes('♥')) throw new Error('не показаны жизни');
if (!cache['arcade-ammo'].textContent.includes('6 / 6')) throw new Error('магазин не полон: ' + cache['arcade-ammo'].textContent);

// Стреляем: патроны тратятся, затем R запускает перезарядку.
handlers['window:keydown']({ key: ' ', preventDefault() {} });
tick(100); tick(100);
handlers['window:keyup']({ key: ' ', preventDefault() {} });
if (cache['arcade-ammo'].textContent.includes('6 / 6')) throw new Error('выстрел не израсходовал патрон');
handlers['arcade-reload:click']();
if (!cache['arcade-ammo'].textContent.includes('Перезарядка')) throw new Error('перезарядка не началась');
for (let i = 0; i < 20; i++) tick(100);
if (!cache['arcade-ammo'].textContent.includes('6 / 6')) throw new Error('перезарядка не завершилась');

// Без стрельбы враги добивают кораблик: три попадания — «КОНЕЦ ИГРЫ».
let over = false;
for (let i = 0; i < 600; i++) {
  tick(100);
  if (texts.includes('КОНЕЦ ИГРЫ')) { over = true; break; }
}
if (!over) throw new Error('игра не закончилась после попаданий');
if (!cache['arcade-lives'].textContent.includes('—') && cache['arcade-lives'].textContent !== '') {
  throw new Error('жизни не обнулились: ' + JSON.stringify(cache['arcade-lives'].textContent));
}

// «Заново» возвращает три жизни и первый кадр уже не показывает проигрыш.
texts.length = 0;
handlers['arcade-restart:click']();
tick(100);
if (texts.includes('КОНЕЦ ИГРЫ')) throw new Error('рестарт не сбросил проигрыш');
if (!cache['arcade-lives'].textContent.includes('♥ ♥ ♥')) throw new Error('рестарт не вернул жизни');
if (!cache['arcade-kills'].textContent.includes('волна 1')) throw new Error('рестарт не сбросил волну');

console.log('OK arcade: shoot / reload / damage / game over / restart');
