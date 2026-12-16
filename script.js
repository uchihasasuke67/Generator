// ===== Настройки API =====
// Случайная цитата (без ключа)
const API_RANDOM = 'https://dummyjson.com/quotes/random';
// Все цитаты одним запросом (нужны для категорий, поиска и цитаты дня)
const API_ALL = 'https://dummyjson.com/quotes?limit=0';

const KEY_FAVORITES = 'quotes_favorites';
const KEY_THEME = 'quotes_theme';

// ===== Темы оформления =====
const THEMES = ['auto', 'light', 'dark', 'sepia', 'ocean'];
const THEME_INFO = {
  auto:  { icon: '🌗', label: 'Как в системе' },
  light: { icon: '☀️', label: 'Светлая' },
  dark:  { icon: '🌙', label: 'Тёмная' },
  sepia: { icon: '📜', label: 'Сепия' },
  ocean: { icon: '🌊', label: 'Морская' },
};

// API не отдаёт категории, поэтому категория определяется по ключевым словам в тексте (на английском)
const CATEGORIES = {
  'Мотивация': ['never', 'try', 'dare', 'start', 'courage', 'believe', 'effort', 'step', 'keep going', 'brave', 'action', 'strong'],
  'Любовь': ['love', 'heart', 'kiss', 'romance', 'together', 'friend', 'beloved'],
  'Жизнь': ['life', 'live', 'living', 'time', 'today', 'moment', 'born', 'world', 'death'],
  'Успех': ['success', 'win', 'goal', 'achieve', 'victory', 'dream', 'work', 'fail', 'best', 'great'],
  'Философия': ['truth', 'wisdom', 'mind', 'thought', 'exist', 'meaning', 'know', 'soul', 'nature', 'freedom'],
};
const ALL_CATEGORY = 'Все';

// ===== Состояние =====
const state = {
  all: [],              // все цитаты: { id, quote, author, category }
  favorites: [],        // { id, quote, author }
  category: ALL_CATEGORY,
  current: null,        // текущая отображаемая цитата
  theme: 'auto',        // текущая тема оформления
};

// ===== Элементы =====
const $ = (id) => document.getElementById(id);
const els = {
  status: $('status'),
  themeBtn: $('themeBtn'),
  dailyText: $('dailyText'),
  dailyAuthor: $('dailyAuthor'),
  categories: $('categories'),
  quoteCard: $('quoteCard'),
  quoteText: $('quoteText'),
  quoteAuthor: $('quoteAuthor'),
  newQuote: $('newQuote'),
  favBtn: $('favBtn'),
  shareBtn: $('shareBtn'),
  shareMenu: $('shareMenu'),
  shareTelegram: $('shareTelegram'),
  shareWhatsapp: $('shareWhatsapp'),
  shareX: $('shareX'),
  shareVk: $('shareVk'),
  copyBtn: $('copyBtn'),
  search: $('search'),
  searchResults: $('searchResults'),
  favList: $('favList'),
  clearFav: $('clearFav'),
};

// ===== Утилиты =====
function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    return fallback;
  }
}

function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    /* хранилище недоступно — приложение работает и без него */
  }
}

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function setStatus(text, isError = false) {
  els.status.textContent = text;
  els.status.classList.toggle('error', isError);
}

function debounce(fn, ms) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

function detectCategory(text) {
  const t = text.toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const [name, words] of Object.entries(CATEGORIES)) {
    const score = words.reduce((sum, w) => sum + (t.includes(w) ? 1 : 0), 0);
    if (score > bestScore) {
      best = name;
      bestScore = score;
    }
  }
  return best; // null — цитата подходит только к категории «Все»
}

function shareText(q) {
  return `«${q.quote}» — ${q.author}`;
}

// ===== Тема оформления =====
function applyTheme(theme) {
  if (!THEME_INFO[theme]) theme = 'auto';
  state.theme = theme;

  const root = document.documentElement;
  if (theme === 'auto') {
    root.removeAttribute('data-theme');
  } else {
    root.setAttribute('data-theme', theme);
  }

  const info = THEME_INFO[theme];
  els.themeBtn.textContent = info.icon;
  els.themeBtn.setAttribute('aria-label', `Тема: ${info.label}. Нажмите, чтобы сменить.`);
  els.themeBtn.title = `Тема: ${info.label}`;
}

function cycleTheme() {
  const idx = THEMES.indexOf(state.theme);
  const next = THEMES[(idx + 1) % THEMES.length];
  applyTheme(next);
  saveJSON(KEY_THEME, next);
}

// ===== Загрузка данных =====
async function loadAllQuotes() {
  const data = await fetchJSON(API_ALL);
  state.all = data.quotes.map((q) => ({
    id: q.id,
    quote: q.quote,
    author: q.author,
    category: detectCategory(q.quote),
  }));
}

async function loadRandomFromApi() {
  const data = await fetchJSON(API_RANDOM);
  return { id: data.id, quote: data.quote, author: data.author };
}

// ===== Отображение =====
function setCurrent(q) {
  state.current = q;
  els.quoteText.textContent = `«${q.quote}»`;
  els.quoteAuthor.textContent = `— ${q.author}`;

  // Перезапуск анимации появления
  els.quoteCard.classList.remove('fade');
  void els.quoteCard.offsetWidth;
  els.quoteCard.classList.add('fade');

  updateFavButton();
}

function renderCategories() {
  els.categories.innerHTML = '';
  [ALL_CATEGORY, ...Object.keys(CATEGORIES)].forEach((name) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = name;
    btn.dataset.category = name;
    btn.setAttribute('aria-pressed', String(name === state.category));
    els.categories.append(btn);
  });
}

function renderDaily() {
  if (!state.all.length) {
    els.dailyText.textContent = 'Цитата дня недоступна';
    return;
  }
  // Один и тот же индекс в течение суток, меняется каждый день
  const d = new Date();
  const dayNumber = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const q = state.all[dayNumber % state.all.length];

  els.dailyText.textContent = `«${q.quote}»`;
  els.dailyAuthor.textContent = `— ${q.author}`;
}

function updateFavButton() {
  const q = state.current;
  const on = !!q && state.favorites.some((f) => f.id === q.id);
  els.favBtn.textContent = on ? '♥' : '♡';
  els.favBtn.classList.toggle('active', on);
  els.favBtn.setAttribute('aria-label', on ? 'Убрать из избранного' : 'Добавить в избранное');
}

// ===== Случайная цитата =====
async function showRandom() {
  els.newQuote.disabled = true;
  try {
    if (state.category === ALL_CATEGORY) {
      // Без категории берём случайную цитату из API
      const q = await loadRandomFromApi();
      setCurrent(q);
      setStatus('');
    } else {
      // С категорией выбираем из уже загруженных цитат
      const pool = state.all.filter((q) => q.category === state.category);
      if (!pool.length) {
        setStatus(`В категории «${state.category}» пока нет цитат`, true);
        return;
      }
      let pick = pool[Math.floor(Math.random() * pool.length)];
      if (pool.length > 1 && state.current) {
        // Не показывать ту же цитату подряд
        while (pick.id === state.current.id) {
          pick = pool[Math.floor(Math.random() * pool.length)];
        }
      }
      setCurrent(pick);
      setStatus('');
    }
  } catch (err) {
    setStatus('Не удалось получить цитату. Проверьте интернет и попробуйте ещё раз.', true);
  } finally {
    els.newQuote.disabled = false;
  }
}

function setCategory(name) {
  state.category = name;
  renderCategories();
  showRandom();
}

// ===== Избранное =====
function toggleFavorite(q) {
  if (!q) return;
  const exists = state.favorites.some((f) => f.id === q.id);
  state.favorites = exists
    ? state.favorites.filter((f) => f.id !== q.id)
    : [...state.favorites, { id: q.id, quote: q.quote, author: q.author }];
  saveJSON(KEY_FAVORITES, state.favorites);
  renderFavorites();
  updateFavButton();
}

function renderFavorites() {
  els.favList.innerHTML = '';

  if (!state.favorites.length) {
    const empty = document.createElement('li');
    empty.className = 'muted';
    empty.textContent = 'Пока пусто. Нажмите ♡, чтобы сохранить цитату.';
    els.favList.append(empty);
    return;
  }

  state.favorites.forEach((f) => {
    const li = document.createElement('li');
    li.className = 'item';

    const text = document.createElement('button');
    text.type = 'button';
    text.className = 'item-text';
    text.dataset.open = f.id;
    text.textContent = `«${f.quote}» — ${f.author}`;

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.dataset.remove = f.id;
    remove.textContent = 'Удалить';

    actions.append(remove);
    li.append(text, actions);
    els.favList.append(li);
  });
}

// ===== Поиск =====
function runSearch() {
  const query = els.search.value.trim().toLowerCase();
  els.searchResults.innerHTML = '';

  if (!query) return;
  if (!state.all.length) {
    const msg = document.createElement('li');
    msg.className = 'muted';
    msg.textContent = 'Цитаты ещё не загружены.';
    els.searchResults.append(msg);
    return;
  }

  const found = state.all
    .filter((q) => q.author.toLowerCase().includes(query) || q.quote.toLowerCase().includes(query))
    .slice(0, 10);

  if (!found.length) {
    const msg = document.createElement('li');
    msg.className = 'muted';
    msg.textContent = 'Ничего не найдено.';
    els.searchResults.append(msg);
    return;
  }

  found.forEach((q) => {
    const li = document.createElement('li');
    li.className = 'item';

    const text = document.createElement('button');
    text.type = 'button';
    text.className = 'item-text';
    text.dataset.open = q.id;
    text.dataset.source = 'search';
    text.textContent = `«${q.quote}» — ${q.author}`;

    li.append(text);
    els.searchResults.append(li);
  });
}

// ===== Поделиться =====
async function share() {
  const q = state.current;
  if (!q) return;

  if (navigator.share) {
    try {
      await navigator.share({ text: shareText(q) });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return; // пользователь закрыл окно
    }
  }
  // Без нативного меню показываем ссылки
  els.shareMenu.hidden = !els.shareMenu.hidden;
  updateShareLinks();
}

function updateShareLinks() {
  const q = state.current;
  if (!q) return;
  const text = encodeURIComponent(shareText(q));
  const url = encodeURIComponent(location.href);

  els.shareTelegram.href = `https://t.me/share/url?url=${url}&text=${text}`;
  els.shareWhatsapp.href = `https://wa.me/?text=${text}`;
  els.shareX.href = `https://twitter.com/intent/tweet?text=${text}`;
  els.shareVk.href = `https://vk.com/share.php?url=${url}&title=${text}`;
}

async function copyQuote() {
  const q = state.current;
  if (!q) return;
  try {
    await navigator.clipboard.writeText(shareText(q));
    setStatus('Цитата скопирована');
  } catch (e) {
    setStatus('Не удалось скопировать. Выделите текст вручную.', true);
  }
}

// ===== События =====
function bindEvents() {
  els.themeBtn.addEventListener('click', cycleTheme);

  els.newQuote.addEventListener('click', showRandom);

  els.favBtn.addEventListener('click', () => toggleFavorite(state.current));

  els.shareBtn.addEventListener('click', share);
  els.copyBtn.addEventListener('click', copyQuote);

  els.categories.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-category]');
    if (btn && btn.dataset.category !== state.category) setCategory(btn.dataset.category);
  });

  els.search.addEventListener('input', debounce(runSearch, 250));

  // Открыть цитату из поиска
  els.searchResults.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open]');
    if (!btn) return;
    const q = state.all.find((x) => String(x.id) === btn.dataset.open);
    if (q) setCurrent(q);
  });

  // Открыть или удалить сохранённую цитату
  els.favList.addEventListener('click', (e) => {
    const remove = e.target.closest('[data-remove]');
    if (remove) {
      state.favorites = state.favorites.filter((f) => String(f.id) !== remove.dataset.remove);
      saveJSON(KEY_FAVORITES, state.favorites);
      renderFavorites();
      updateFavButton();
      return;
    }
    const open = e.target.closest('[data-open]');
    if (open) {
      const f = state.favorites.find((x) => String(x.id) === open.dataset.open);
      if (f) setCurrent(f);
    }
  });

  els.clearFav.addEventListener('click', () => {
    if (!state.favorites.length) return;
    if (confirm('Удалить все цитаты из избранного?')) {
      state.favorites = [];
      saveJSON(KEY_FAVORITES, state.favorites);
      renderFavorites();
      updateFavButton();
    }
  });
}

// ===== Запуск =====
async function init() {
  // Тема — до всего остального, чтобы не мигало
  state.theme = loadJSON(KEY_THEME, 'auto');
  applyTheme(state.theme);

  state.favorites = loadJSON(KEY_FAVORITES, []);
  renderCategories();
  renderFavorites();
  bindEvents();

  setStatus('Загрузка цитат…');
  const [allResult, randomResult] = await Promise.allSettled([
    loadAllQuotes(),
    loadRandomFromApi(),
  ]);

  if (allResult.status === 'fulfilled') {
    renderDaily();
  } else {
    els.dailyText.textContent = 'Цитата дня недоступна';
  }

  if (randomResult.status === 'fulfilled') {
    setCurrent(randomResult.value);
    setStatus('');
  } else {
    els.quoteText.textContent = 'Не удалось загрузить цитату.';
    setStatus('Проверьте интернет и обновите страницу.', true);
  }

  if (allResult.status === 'rejected' && randomResult.status === 'rejected') {
    setStatus('Не удалось загрузить данные. Проверьте интернет и обновите страницу.', true);
  }
}

init();