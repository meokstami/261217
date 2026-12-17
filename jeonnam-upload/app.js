/**
 * 전남 다이어리 · 꼬미와 떠나는 촬영 여행 (모바일 앱형)
 * 기능: 월·테마·지역 필터, 검색, 축제/시장/관광지, 상세 기획 노트,
 *       코스 담기(순서·메모·복사·카카오맵 길찾기), 찜, 날씨, 카카오 지도
 */

// ---------- 1. 상태 ----------
const PAGE_SIZE = 20;
const state = {
  category: 'festival',                      // festival | market | tourist
  month: new Date().getMonth() + 1,          // 0 = 전체, 1~12
  theme: 'all',
  region: 'all',
  keyword: '',
  limit: PAGE_SIZE,
  course: [],
  favs: [],
  detailItem: null,
};

const REGIONS = [
  '강진군', '고흥군', '곡성군', '광양시', '구례군', '나주시',
  '담양군', '목포시', '무안군', '보성군', '순천시', '신안군',
  '여수시', '영광군', '영암군', '완도군', '장성군', '장흥군',
  '진도군', '함평군', '해남군', '화순군'
];
const THEMES = ['꽃/자연', '역사/전통/문화', '미식/먹방', '바다/섬/액티비티', '야경/불꽃/일출'];
const THEME_CLASS = {
  '꽃/자연': 't-nature', '미식/먹방': 't-food', '역사/전통/문화': 't-history',
  '바다/섬/액티비티': 't-sea', '야경/불꽃/일출': 't-night'
};
const TYPE_LABEL = { festival: '축제', market: '전통시장', tourist: '관광지' };
const STORE_COURSE = 'jeonnam_creator_course_v1';
const STORE_FAVS = 'jeonnam_creator_favs_v1';

// ---------- 2. 아이콘 ----------
const svg = (body, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const ICON = {
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7"/>'),
  up: svg('<path d="M6 15l6-6 6 6"/>'),
  down: svg('<path d="M6 9l6 6 6-6"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  market: svg('<path d="M3 10h18l-2 10H5L3 10z"/><path d="M8 10l3-6M16 10l-3-6"/><path d="M9 14v3M12 14v3M15 14v3"/>'),
  tourist: svg('<path d="M2 19l6-9 4 5 3-4 7 8H2z"/><circle cx="17" cy="6" r="2"/>'),
  festival: svg('<circle cx="12" cy="10" r="2.2"/><path d="M12 7.8c0-3 3.5-3.6 4-1.2.4 2-1.8 3.4-1.8 3.4s2.6-.2 2.8 2c.2 2.3-3 2.8-4.4.4M12 7.8c0-3-3.5-3.6-4-1.2-.4 2 1.8 3.4 1.8 3.4s-2.6-.2-2.8 2c-.2 2.3 3 2.8 4.4.4"/><path d="M12 12.4V21"/>'),
  sun: svg('<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>'),
  cloud: svg('<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>'),
  rain: svg('<path d="M7 15h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 6.5 4.3 4.3 0 0 0 7 15z"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>'),
  snow: svg('<path d="M7 14h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 5.5 4.3 4.3 0 0 0 7 14z"/><path d="M8 18h.01M12 20h.01M16 18h.01"/>'),
};

// ---------- 3. 시작 ----------
document.addEventListener('DOMContentLoaded', () => {
  state.course = loadStore(STORE_COURSE);
  state.favs = loadStore(STORE_FAVS);
  bindEvents();
  renderHome();
  renderCourse();
  renderFavs();
  updateBadges();
  loadWeather();
});

function loadStore(key) {
  try { return JSON.parse(localStorage.getItem(key)) || []; } catch (e) { return []; }
}
function saveStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 저장 공간 없음 */ }
}

// ---------- 4. 이벤트 ----------
function bindEvents() {
  // 하단 탭
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => showView(tab.dataset.view));
  });

  // 분류(축제/시장/관광지)
  document.querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.category = btn.dataset.cat;
      state.limit = PAGE_SIZE;
      renderHome();
    });
  });

  // 검색
  const input = document.getElementById('searchInput');
  const clear = document.getElementById('searchClearBtn');
  input.addEventListener('input', () => {
    state.keyword = input.value.trim().toLowerCase();
    state.limit = PAGE_SIZE;
    clear.classList.toggle('show', !!state.keyword);
    renderHome();
  });
  clear.addEventListener('click', () => {
    input.value = '';
    state.keyword = '';
    clear.classList.remove('show');
    renderHome();
    input.focus();
  });

  document.getElementById('loadMoreBtn').addEventListener('click', () => {
    state.limit += PAGE_SIZE;
    renderList();
  });

  // 목록 안 버튼들 (카드 열기 / 코스 담기) - 이벤트 위임
  ['resultList', 'favList', 'detailNearby'].forEach(id => {
    document.getElementById(id).addEventListener('click', onListClick);
  });

  // 상세 시트
  document.getElementById('sheetCloseBtn').addEventListener('click', closeDetail);
  document.getElementById('sheetBackdrop').addEventListener('click', e => {
    if (e.target.id === 'sheetBackdrop') closeDetail();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDetail(); });
  document.getElementById('btnFav').addEventListener('click', () => {
    if (state.detailItem) toggleFav(state.detailItem);
  });
  document.getElementById('btnDetailCourse').addEventListener('click', () => {
    if (state.detailItem) toggleCourse(state.detailItem);
  });
  document.getElementById('btnCopyGuide').addEventListener('click', () => {
    if (!state.detailItem) return;
    copyText(generateCreatorGuide(state.detailItem), '기획 노트를 복사했어요');
  });

  // 내 코스
  document.getElementById('courseList').addEventListener('click', onCourseClick);
  document.getElementById('courseList').addEventListener('change', e => {
    if (e.target.matches('.memo input')) {
      const i = Number(e.target.dataset.index);
      if (state.course[i]) { state.course[i].userMemo = e.target.value; saveStore(STORE_COURSE, state.course); }
    }
  });
  document.getElementById('btnExportText').addEventListener('click', exportCourseText);
  document.getElementById('btnCourseRoute').addEventListener('click', () => {
    if (!state.course.length) return showToast('먼저 코스에 장소를 담아주세요');
    window.open(kakaoCourseUrl(state.course), '_blank', 'noopener');
  });
  document.getElementById('btnClearCourse').addEventListener('click', () => {
    if (!state.course.length) return;
    if (confirm('담은 촬영 코스를 모두 비울까요?')) {
      state.course = [];
      afterCourseChange();
      showToast('코스를 비웠어요');
    }
  });
}

function showView(id) {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === id));
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.view === id));
  window.scrollTo(0, 0);
  if (id === 'viewCourse') renderCourseMap();
}

function onListClick(e) {
  const add = e.target.closest('[data-add]');
  if (add) {
    const item = findItemById(add.dataset.add);
    if (item) toggleCourse(item);
    return;
  }
  const open = e.target.closest('[data-open]');
  if (open) {
    const item = findItemById(open.dataset.open);
    if (item) openDetail(item);
  }
}

// ---------- 5. 필터 ----------
function matchesKeyword(item, kw) {
  if (!kw) return true;
  const fields = [item.name, item.region, item.location, item.address, item.theme, item.market_type];
  return fields.some(f => f && String(f).toLowerCase().includes(kw));
}

// opts.skipRegion: 지역 칩 숫자를 셀 때 지역 조건만 빼고 거름
function filterList(category, opts = {}) {
  const src = category === 'festival' ? FESTIVALS_DATA : category === 'market' ? MARKETS_DATA : TOURISTS_DATA;
  return src.filter(item => {
    if (category === 'festival') {
      if (state.month !== 0 && !(item.months || []).includes(state.month)) return false;
      if (state.theme !== 'all' && item.theme !== state.theme) return false;
    }
    if (!opts.skipRegion && state.region !== 'all' && item.region !== state.region) return false;
    return matchesKeyword(item, state.keyword);
  });
}

// ---------- 6. 홈 렌더링 ----------
function renderHome() {
  const isFest = state.category === 'festival';
  document.getElementById('headlineMonth').textContent =
    isFest ? (state.month === 0 ? '언제든,' : `${state.month}월,`) : (state.category === 'market' ? '장 보러,' : '인생샷 찍으러,');

  document.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('active', b.dataset.cat === state.category));
  document.getElementById('cntFestival').textContent = filterList('festival').length;
  document.getElementById('cntMarket').textContent = filterList('market').length;
  document.getElementById('cntTourist').textContent = filterList('tourist').length;

  document.getElementById('monthGroup').hidden = !isFest;
  document.getElementById('themeGroup').hidden = !isFest;

  // 월
  const months = [{ v: 0, label: '전체' }].concat(Array.from({ length: 12 }, (_, i) => ({ v: i + 1, label: `${i + 1}월` })));
  renderChips('monthTabs', months.map(m => ({
    html: m.label, active: state.month === m.v, cls: 'month',
    onClick: () => { state.month = m.v; state.limit = PAGE_SIZE; renderHome(); }
  })));

  // 지역 (조건에 맞는 개수 표시)
  const base = filterList(state.category, { skipRegion: true });
  const regions = [{ v: 'all', label: '전체 지역', n: base.length }]
    .concat(REGIONS.map(r => ({ v: r, label: r, n: base.filter(i => i.region === r).length })));
  renderChips('regionChips', regions.map(r => ({
    html: `${r.label}<span class="num">${r.n}</span>`,
    active: state.region === r.v, dim: r.n === 0,
    onClick: () => { state.region = r.v; state.limit = PAGE_SIZE; renderHome(); loadWeather(); }
  })));

  // 테마
  const themes = [{ v: 'all', label: '전체 테마' }].concat(THEMES.map(t => ({ v: t, label: t })));
  renderChips('themeChips', themes.map(t => ({
    html: t.label, active: state.theme === t.v,
    onClick: () => { state.theme = t.v; state.limit = PAGE_SIZE; renderHome(); }
  })));

  renderList();
}

function renderChips(containerId, chips) {
  const box = document.getElementById(containerId);
  const scroll = box.scrollLeft;
  box.innerHTML = '';
  chips.forEach(c => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `chip ${c.cls || ''} ${c.active ? 'active' : c.dim ? 'dim' : ''}`;
    b.innerHTML = c.html;
    b.setAttribute('aria-pressed', c.active ? 'true' : 'false');
    b.addEventListener('click', c.onClick);
    box.appendChild(b);
  });
  box.scrollLeft = scroll;
  // 처음 그릴 때 선택된 칩이 보이도록
  if (!renderChips.done?.[containerId]) {
    renderChips.done = { ...(renderChips.done || {}), [containerId]: true };
    const active = box.querySelector('.chip.active');
    if (active) box.scrollLeft = active.offsetLeft - box.firstElementChild.offsetLeft;
  }
}

function renderList() {
  const list = filterList(state.category);
  const label = TYPE_LABEL[state.category];
  const parts = [];
  if (state.category === 'festival') parts.push(state.month === 0 ? '전체 기간' : `${state.month}월`);
  if (state.region !== 'all') parts.push(state.region);
  if (state.category === 'festival' && state.theme !== 'all') parts.push(state.theme);
  document.getElementById('resultTitle').textContent = parts.length ? `${parts.join(' · ')} ${label}` : `전체 ${label}`;
  document.getElementById('resultCount').textContent = `${list.length}곳`;

  renderActiveChips();

  const box = document.getElementById('resultList');
  const more = document.getElementById('loadMoreBtn');
  if (!list.length) {
    box.innerHTML = emptyHTML('조건에 맞는 곳이 없어요', '다른 달이나 지역, 테마를 골라보세요.');
    more.hidden = true;
    return;
  }
  box.innerHTML = list.slice(0, state.limit).map(itemHTML).join('');
  more.hidden = list.length <= state.limit;
  more.textContent = `더 보기 (${Math.min(state.limit, list.length)} / ${list.length})`;
}

function renderActiveChips() {
  const tags = [];
  if (state.category === 'festival' && state.month !== 0) tags.push({ label: `${state.month}월`, clear: () => { state.month = 0; } });
  if (state.category === 'festival' && state.theme !== 'all') tags.push({ label: state.theme, clear: () => { state.theme = 'all'; } });
  if (state.region !== 'all') tags.push({ label: state.region, clear: () => { state.region = 'all'; loadWeather(); } });
  if (state.keyword) tags.push({
    label: `"${state.keyword}"`, clear: () => {
      state.keyword = '';
      document.getElementById('searchInput').value = '';
      document.getElementById('searchClearBtn').classList.remove('show');
    }
  });

  const box = document.getElementById('activeChips');
  box.innerHTML = '';
  tags.forEach(t => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'filter-tag';
    b.innerHTML = `${escapeHTML(t.label)}${ICON.x}`;
    b.setAttribute('aria-label', `${t.label} 조건 지우기`);
    b.addEventListener('click', () => { t.clear(); state.limit = PAGE_SIZE; renderHome(); });
    box.appendChild(b);
  });
}

// 목록 카드 한 개
function tileHTML(item) {
  if (item.type === 'festival') {
    const m = state.month && (item.months || []).includes(state.month) ? state.month : (item.months || [])[0];
    return `<div class="tile ${THEME_CLASS[item.theme] || 't-nature'}"><b>${m || ''}</b>월</div>`;
  }
  return `<div class="tile t-${item.type}">${ICON[item.type]}</div>`;
}

function metaText(item) {
  if (item.type === 'festival') return `${item.period} · ${item.region} · ${item.theme}`;
  if (item.type === 'market') return `${item.region} · ${item.market_day || item.market_type}`;
  return `${item.region} · ${shortAddress(item.address)}`;
}

function shortAddress(addr = '') {
  return addr.replace(/^전라남도\s*|^전남\s*/, '').split(' ').slice(1, 3).join(' ') || addr;
}

function itemHTML(item) {
  const added = inCourse(item.id);
  return `
    <div class="item">
      <button type="button" class="item-main" data-open="${item.id}">
        ${tileHTML(item)}
        <span class="item-text">
          <span class="item-name">${escapeHTML(item.name)}</span>
          <span class="item-meta">${escapeHTML(metaText(item))}</span>
        </span>
      </button>
      <button type="button" class="add-btn ${added ? 'added' : ''}" data-add="${item.id}"
        aria-label="${escapeHTML(item.name)} ${added ? '코스에서 빼기' : '코스에 담기'}">${added ? ICON.check : ICON.plus}</button>
    </div>`;
}

function emptyHTML(title, desc) {
  return `<div class="empty"><img src="assets/kkomi.webp" alt=""><strong>${title}</strong>${desc}</div>`;
}

// ---------- 7. 상세 시트 ----------
function openDetail(item) {
  state.detailItem = item;
  const themeCls = item.type === 'festival' ? (THEME_CLASS[item.theme] || 't-nature') : `t-${item.type}`;

  const hero = document.getElementById('detailHero');
  hero.className = `sheet-hero ${themeCls}`;
  document.getElementById('detailHeroIcon').innerHTML = ICON[item.type];

  const typeBadge = item.type === 'festival' ? `축제 · ${item.theme}`
    : item.type === 'market' ? `전통시장 · ${item.market_type}` : '관광지';
  document.getElementById('detailBadges').innerHTML =
    `<span class="badge">${escapeHTML(item.region)}</span><span class="badge ${themeCls}">${escapeHTML(typeBadge)}</span>`;
  document.getElementById('detailTitle').textContent = item.name;

  const rows = [];
  const tel = t => t ? `<a href="tel:${escapeHTML(t)}">${escapeHTML(t)}</a>` : '확인 필요';
  if (item.type === 'festival') {
    rows.push(['기간', `${item.period} (${item.timing})`], ['장소', item.location],
      ['담당', item.dept || '관련 부서'], ['문의', { html: tel(item.tel) }]);
  } else if (item.type === 'market') {
    rows.push(['장날', item.market_day], ['유형', `${item.market_type} (${item.gubun})`], ['주소', item.address],
      ['주차', item.parking_count ? `${item.parking_count}대${item.parking_note ? ` (${item.parking_note})` : ''}` : (item.parking_note || '확인 필요')],
      ['점포', `${item.stores || '-'}개`]);
  } else {
    rows.push(['주소', item.address], ['주차', item.parking || '방문 전 확인'], ['문의', { html: tel(item.tel) }]);
    if (item.homepage) rows.push(['홈페이지', { html: `<a href="${escapeHTML(item.homepage)}" target="_blank" rel="noopener">바로가기</a>` }]);
  }
  if (item.geo_approx) rows.push(['위치', '지도의 핀은 대략적인 위치예요']);
  document.getElementById('detailInfo').innerHTML = rows.map(([k, v]) =>
    `<dt>${k}</dt><dd>${typeof v === 'object' ? v.html : escapeHTML(v)}</dd>`).join('');

  // 링크 버튼
  const tag = encodeURIComponent(item.name.replace(/\s+/g, ''));
  const q = encodeURIComponent(`${item.region_short || item.region} ${item.name}`);
  document.getElementById('btnRoute').href = kakaoRouteUrl(item);
  document.getElementById('btnInsta').href = `https://www.instagram.com/explore/tags/${tag}/`;
  document.getElementById('btnBlog').href = `https://search.naver.com/search.naver?where=blog&query=${q}`;

  document.getElementById('detailGuide').textContent = generateCreatorGuide(item);
  renderNearby(item);
  updateDetailButtons();

  const backdrop = document.getElementById('sheetBackdrop');
  backdrop.classList.add('open');
  document.getElementById('sheet').scrollTop = 0;
  document.body.style.overflow = 'hidden';
  renderDetailMap(item);
}

function closeDetail() {
  const backdrop = document.getElementById('sheetBackdrop');
  if (!backdrop.classList.contains('open')) return;
  backdrop.classList.remove('open');
  document.body.style.overflow = '';
  state.detailItem = null;
}

function updateDetailButtons() {
  const item = state.detailItem;
  if (!item) return;
  const added = inCourse(item.id);
  const btn = document.getElementById('btnDetailCourse');
  btn.textContent = added ? '코스에서 빼기' : '코스에 담기';
  btn.classList.toggle('added', added);
  const fav = isFav(item.id);
  const favBtn = document.getElementById('btnFav');
  favBtn.setAttribute('aria-pressed', fav ? 'true' : 'false');
  favBtn.setAttribute('aria-label', fav ? '찜 해제' : '찜하기');
}

function renderNearby(current) {
  const same = arr => arr.filter(i => i.region === current.region && i.id !== current.id);
  const picks = [...same(FESTIVALS_DATA).slice(0, 1), ...same(MARKETS_DATA).slice(0, 2), ...same(TOURISTS_DATA).slice(0, 2)];
  document.getElementById('detailNearby').innerHTML = picks.length
    ? picks.map(itemHTML).join('')
    : '<p class="item-meta">같은 시·군에 등록된 다른 장소가 없어요.</p>';
}

// ---------- 8. 코스 ----------
function inCourse(id) { return state.course.some(c => c.id === id); }

function toggleCourse(item) {
  const i = state.course.findIndex(c => c.id === item.id);
  if (i >= 0) {
    state.course.splice(i, 1);
    showToast(`'${item.name}'을(를) 코스에서 뺐어요`);
  } else {
    state.course.push({ id: item.id, userMemo: '' });
    showToast(`'${item.name}'을(를) 코스에 담았어요`);
  }
  afterCourseChange();
}

function afterCourseChange() {
  saveStore(STORE_COURSE, state.course);
  renderList();
  renderCourse();
  renderFavs();
  updateBadges();
  if (state.detailItem) { updateDetailButtons(); renderNearby(state.detailItem); }
  if (document.getElementById('viewCourse').classList.contains('active')) renderCourseMap();
}

// 저장된 코스는 id만 믿고, 나머지 정보는 최신 데이터에서 가져옴
function courseItems() {
  return state.course.map(c => ({ ...(findItemById(c.id) || c), userMemo: c.userMemo || '' }))
    .filter(i => i && i.name);
}

function renderCourse() {
  const items = courseItems();
  const list = document.getElementById('courseList');
  const actions = document.getElementById('courseActions');
  document.getElementById('courseSub').textContent = items.length
    ? `${items.length}곳 · ${[...new Set(items.map(i => i.region_short || i.region))].join('–')} 코스`
    : '담은 장소가 순서대로 정리돼요';
  actions.hidden = !items.length;
  if (!items.length) {
    list.innerHTML = emptyHTML('아직 담은 곳이 없어요', '홈에서 + 버튼을 누르면 여기에 순서대로 모여요.');
    document.getElementById('courseMap').hidden = true;
    return;
  }
  list.innerHTML = items.map((item, i) => `
    <div class="item course-item">
      <div class="course-row">
        <span class="step">${i + 1}</span>
        <button type="button" class="item-main" data-open="${item.id}">
          <span class="item-text">
            <span class="item-name">${escapeHTML(item.name)}</span>
            <span class="item-meta">${TYPE_LABEL[item.type]} · ${escapeHTML(metaText(item))}</span>
          </span>
        </button>
        <span class="ctrls">
          ${i > 0 ? `<button type="button" class="ctrl" data-move="${i}" data-delta="-1" aria-label="위로">${ICON.up}</button>` : ''}
          ${i < items.length - 1 ? `<button type="button" class="ctrl" data-move="${i}" data-delta="1" aria-label="아래로">${ICON.down}</button>` : ''}
          <button type="button" class="ctrl remove" data-remove="${i}" aria-label="코스에서 빼기">${ICON.x}</button>
        </span>
      </div>
      <label class="memo"><span>메모</span>
        <input type="text" data-index="${i}" value="${escapeHTML(item.userMemo)}" placeholder="예: 오전 9시 도착, 드론 금지 구역 확인">
      </label>
    </div>`).join('');
}

function onCourseClick(e) {
  const move = e.target.closest('[data-move]');
  if (move) {
    const i = Number(move.dataset.move), j = i + Number(move.dataset.delta);
    [state.course[i], state.course[j]] = [state.course[j], state.course[i]];
    afterCourseChange();
    return;
  }
  const rm = e.target.closest('[data-remove]');
  if (rm) {
    state.course.splice(Number(rm.dataset.remove), 1);
    afterCourseChange();
    showToast('코스에서 뺐어요');
    return;
  }
  const open = e.target.closest('[data-open]');
  if (open) { const item = findItemById(open.dataset.open); if (item) openDetail(item); }
}

function exportCourseText() {
  const items = courseItems();
  if (!items.length) return showToast('코스에 담긴 장소가 없어요');
  let text = `[전남 다이어리 · 촬영 코스]\n총 ${items.length}곳\n------------------------------\n`;
  items.forEach((item, idx) => {
    text += `${idx + 1}. [${TYPE_LABEL[item.type]}] ${item.name} (${item.region})\n`;
    if (item.type === 'festival') {
      text += `   - 일정: ${item.period} (${item.timing})\n   - 장소: ${item.location}\n   - 문의: ${item.dept} ${item.tel}\n`;
    } else if (item.type === 'market') {
      text += `   - 장날: ${item.market_day}\n   - 주소: ${item.address}\n`;
    } else {
      text += `   - 주소: ${item.address}\n` + (item.tel ? `   - 문의: ${item.tel}\n` : '');
    }
    if (item.lat) text += `   - 지도: ${kakaoMapUrl(item)}\n`;
    if (item.userMemo) text += `   - 메모: ${item.userMemo}\n`;
  });
  text += `------------------------------\n길찾기: ${kakaoCourseUrl(state.course)}\n기획일: ${new Date().toLocaleDateString('ko-KR')}\n`;
  copyText(text, '코스 전체를 복사했어요');
}

// ---------- 9. 찜 ----------
function isFav(id) { return state.favs.includes(id); }

function toggleFav(item) {
  if (isFav(item.id)) {
    state.favs = state.favs.filter(id => id !== item.id);
    showToast('찜을 해제했어요');
  } else {
    state.favs.push(item.id);
    showToast('찜했어요');
  }
  saveStore(STORE_FAVS, state.favs);
  updateDetailButtons();
  renderFavs();
  updateBadges();
}

function renderFavs() {
  const items = state.favs.map(findItemById).filter(Boolean);
  document.getElementById('favSub').textContent = items.length ? `${items.length}곳을 찜했어요` : '마음에 드는 곳을 모아 두세요';
  document.getElementById('favList').innerHTML = items.length
    ? items.map(itemHTML).join('')
    : emptyHTML('찜한 곳이 없어요', '상세 화면의 하트를 눌러 보세요.');
}

function updateBadges() {
  document.getElementById('courseBadge').textContent = state.course.length || '';
  document.getElementById('favBadge').textContent = state.favs.length || '';
}

// ---------- 10. 날씨 (Open-Meteo, 키 필요 없음 / 30분 캐시) ----------
const WEATHER_CACHE = {};
function regionCenter(region) {
  const pts = [...TOURISTS_DATA, ...MARKETS_DATA].filter(i => i.region === region && i.lat && !i.geo_approx);
  if (!pts.length) return null;
  return { lat: pts.reduce((s, p) => s + p.lat, 0) / pts.length, lng: pts.reduce((s, p) => s + p.lng, 0) / pts.length };
}

function weatherInfo(code) {
  if (code === 0) return ['맑음', ICON.sun];
  if (code <= 3) return ['구름 조금', ICON.cloud];
  if (code <= 48) return ['안개', ICON.cloud];
  if (code <= 67 || (code >= 80 && code <= 82)) return ['비', ICON.rain];
  if (code <= 77 || code === 85 || code === 86) return ['눈', ICON.snow];
  return ['뇌우', ICON.rain];
}

async function loadWeather() {
  const region = state.region === 'all' ? '순천시' : state.region;
  const place = document.getElementById('weatherPlace');
  const main = document.getElementById('weatherMain');
  const icon = document.getElementById('weatherIcon');
  const c = regionCenter(region);
  if (!c) return;
  try {
    let data = WEATHER_CACHE[region];
    if (!data || Date.now() - data.at > 30 * 60 * 1000) {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${c.lat.toFixed(3)}&longitude=${c.lng.toFixed(3)}&current=temperature_2m,weather_code&timezone=Asia%2FSeoul`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status);
      const json = await res.json();
      data = { at: Date.now(), temp: json.current.temperature_2m, code: json.current.weather_code };
      WEATHER_CACHE[region] = data;
    }
    const [label, svgIcon] = weatherInfo(data.code);
    const good = data.code <= 3 ? '촬영하기 좋은 날' : data.code <= 48 ? '분위기 있는 촬영 가능' : '장비 방수 챙기기';
    place.textContent = `${region} · 지금 날씨`;
    main.textContent = `${label} ${Math.round(data.temp)}° · ${good}`;
    icon.innerHTML = svgIcon;
  } catch (e) {
    place.textContent = `${region} · 날씨`;
    main.textContent = '날씨 정보를 불러오지 못했어요';
    icon.innerHTML = ICON.cloud;
  }
}

// ---------- 11. 카카오 지도 (지도를 볼 때만 불러옴) ----------
let kakaoPromise = null;
function loadKakao() {
  if (window.kakao && window.kakao.maps && window.kakao.maps.LatLng) return Promise.resolve();
  if (!kakaoPromise) {
    kakaoPromise = new Promise((resolve, reject) => {
      const key = typeof APP_CONFIG !== 'undefined' && APP_CONFIG.KAKAO_JS_KEY;
      if (!key) return reject(new Error('no key'));
      const s = document.createElement('script');
      s.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${key}&autoload=false`;
      s.onload = () => (window.kakao && kakao.maps ? kakao.maps.load(resolve) : reject(new Error('sdk')));
      s.onerror = () => reject(new Error('sdk load'));
      document.head.appendChild(s);
      setTimeout(() => reject(new Error('timeout')), 6000);
    }).catch(err => { kakaoPromise = null; throw err; });
  }
  return kakaoPromise;
}

function mapFallback(box, item) {
  const link = item ? `<a class="btn-outline" style="display:flex;align-items:center;height:44px" href="${kakaoMapUrl(item)}" target="_blank" rel="noopener">카카오맵에서 보기</a>` : '';
  box.innerHTML = `<div class="map-fallback">지도를 불러오지 못했어요${link}</div>`;
}

function renderDetailMap(item) {
  const box = document.getElementById('detailMap');
  box.innerHTML = '';
  if (!item.lat) { box.hidden = true; return; }
  box.hidden = false;
  loadKakao().then(() => {
    if (state.detailItem !== item) return;
    const pos = new kakao.maps.LatLng(item.lat, item.lng);
    const map = new kakao.maps.Map(box, { center: pos, level: item.geo_approx ? 8 : 5, draggable: false });
    new kakao.maps.Marker({ position: pos, map });
    kakao.maps.event.addListener(map, 'click', () => window.open(kakaoMapUrl(item), '_blank', 'noopener'));
  }).catch(() => mapFallback(box, item));
}

function renderCourseMap() {
  const box = document.getElementById('courseMap');
  const pts = courseItems().filter(i => i.lat);
  if (!pts.length) { box.hidden = true; return; }
  box.hidden = false;
  box.innerHTML = '';
  loadKakao().then(() => {
    const map = new kakao.maps.Map(box, { center: new kakao.maps.LatLng(pts[0].lat, pts[0].lng), level: 9 });
    const bounds = new kakao.maps.LatLngBounds();
    const path = pts.map((p, i) => {
      const pos = new kakao.maps.LatLng(p.lat, p.lng);
      bounds.extend(pos);
      new kakao.maps.CustomOverlay({ position: pos, content: `<div class="map-pin">${i + 1}</div>`, map });
      return pos;
    });
    if (path.length > 1) {
      new kakao.maps.Polyline({ map, path, strokeWeight: 3, strokeColor: '#1B64DA', strokeOpacity: 0.9, strokeStyle: 'shortdash' });
      map.setBounds(bounds, 40, 40, 40, 40);
    }
  }).catch(() => mapFallback(box, null));
}

// ---------- 12. 카카오맵 링크 (좌표 기반, API 사용량 없음) ----------
function kakaoSafeName(item) {
  return encodeURIComponent((item.name || '').replace(/[,/]/g, ' ').trim());
}
function kakaoMapUrl(item) {
  if (item.lat && item.lng) return `https://map.kakao.com/link/map/${kakaoSafeName(item)},${item.lat},${item.lng}`;
  return `https://map.kakao.com/link/search/${encodeURIComponent(`${item.region_short || item.region} ${item.name}`)}`;
}
function kakaoRouteUrl(item) {
  if (item.lat && item.lng) return `https://map.kakao.com/link/to/${kakaoSafeName(item)},${item.lat},${item.lng}`;
  return kakaoMapUrl(item);
}
function kakaoCourseUrl(course) {
  const points = course.map(c => findItemById(c.id) || c).filter(p => p.lat && p.lng);
  if (!points.length) return course[0] ? kakaoMapUrl(findItemById(course[0].id) || course[0]) : 'https://map.kakao.com';
  if (points.length === 1) return kakaoMapUrl(points[0]);
  return `https://map.kakao.com/link/by/car/${points.map(p => `${kakaoSafeName(p)},${p.lat},${p.lng}`).join('/')}`;
}

// ---------- 13. 유틸 ----------
function findItemById(id) {
  if (!id) return null;
  if (id.startsWith('fest_')) return FESTIVALS_DATA.find(f => f.id === id);
  if (id.startsWith('mkt_')) return MARKETS_DATA.find(m => m.id === id);
  if (id.startsWith('spot_')) return TOURISTS_DATA.find(t => t.id === id);
  return null;
}

function escapeHTML(str) {
  if (str === undefined || str === null) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function copyText(text, msg) {
  const done = () => showToast(msg);
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
  } else {
    fallbackCopy(text, done);
  }
}
function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); done(); } catch (e) { showToast('복사하지 못했어요'); }
  ta.remove();
}

let toastTimer = null;
function showToast(message) {
  const toast = document.getElementById('toastMsg');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2000);
}

// ---------- 14. 크리에이터 기획 노트 ----------
// 영상 크리에이터 맞춤 기획 가이드 텍스트 자동 생성
function generateCreatorGuide(item) {
  const reg = item.region;
  const name = item.name;

  if (item.type === 'festival') {
    let hook = '';
    let shotIdea = '';
    let bgm = '감성 로파이(Lo-Fi) 비트 또는 밝은 어쿠스틱 기타';

    if (item.theme === '꽃/자연') {
      hook = `"지금 전남 ${reg}에 안 가면 1년을 후회하는 꽃의 향연! 🌸"`;
      shotIdea = `1. [0~3초] 꽃잎이 흩날리는 슬로우모션 매크로 샷 + 환호\n2. [4~15초] 드론 느낌의 와이드 패닝으로 펼쳐진 꽃밭 전경\n3. [16~25초] 인생샷 포토존 베스트 3 스팟 구도 및 촬영 꿀팁 전수\n4. [26~30초] 축제 기간(${item.period}) 자막과 함께 주차/방문 꿀팁 정리!`;
    } else if (item.theme === '미식/먹방') {
      hook = `"전라도 손맛 끝판왕! ${name}에서 꼭 먹어야 할 3가지 🍱"`;
      shotIdea = `1. [0~3초] 지글지글 부침개 & 신선한 해물 클로즈업 ASMR 사운드!\n2. [4~15초] 상인분들의 푸근한 덤과 활기찬 현장 분위기 스케치\n3. [16~25초] 한입 가득 먹방 리액션 + 가성비 메뉴 가격 공개\n4. [26~30초] "이 축제 놓치지 마세요!" 저장 유도 멘트`;
      bgm = '통통 튀는 업비트 펑키 리듬 / 먹방 챌린지 BGM';
    } else if (item.theme === '바다/섬/액티비티') {
      hook = `"시원한 바닷바람 맞으러 떠나는 전남 ${reg} 액티비티 투어! 🌊"`;
      shotIdea = `1. [0~3초] 파도 가르는 보트/선상 시점 고프로 액션캠 샷\n2. [4~15초] 에메랄드빛 해안선과 이색 체험 부스 릴레이 컷\n3. [16~25초] 노을 질 때 해변 실루엣 감성 컷 연출\n4. [26~30초] 배편/셔틀버스 및 촬영 장비 방수 팁 공유`;
      bgm = '청량한 트로피컬 하우스 / 드라이브 팝';
    } else if (item.theme === '야경/불꽃/일출') {
      hook = `"밤하늘을 수놓는 황홀한 순간! 전남 ${reg} 야경 명소 🌌"`;
      shotIdea = `1. [0~3초] 화려한 불꽃놀이 피날레 폭발 씬 (역동적 오프닝)\n2. [4~15초] 삼각대 고정 타임랩스로 담는 매직아워 하늘 색감 변화\n3. [16~25초] 연인/친구와 함께 담는 불빛 감성 인물 사진 구도\n4. [26~30초] 명당 자리 선점 시간대 & 셔터스피드 추천값!`;
      bgm = '웅장하고 벅차오르는 시네마틱 오케스트라 / 드림팝';
    } else {
      hook = `"천년의 숨결이 살아 숨 쉬는 전남 ${reg} 로컬 문화 탐방 🏛️"`;
      shotIdea = `1. [0~3초] 전통 북소리/풍물패의 박진감 넘치는 오프닝 트랜지션\n2. [4~15초] 장인의 손끝에서 탄생하는 전통 공예 과정 클로즈업\n3. [16~25초] 한복/전통의상 입고 타임슬립 인생샷 남기기\n4. [26~30초] 축제 부스 스탬프 투어 및 기념품 언박싱`;
      bgm = '퓨전 국악 크로스오버 / 잔잔한 가야금 선율';
    }

    return `🎬 [15~30초 릴스/쇼츠 촬영 훅 & 샷리스트]
• 훅(Hook): ${hook}
• 추천 샷 시퀀스:
${shotIdea}
• 추천 BGM 무드: ${bgm}

✍️ [블로그 / 유튜브 상세 기획안]
• 포스팅 제목 예시: [전남 ${reg}] 2026 ${name} 완벽 정복 가이드! 일정·주차·포토스팟 총정리
• 필수 해시태그: #${reg}여행 #${name} #${reg}축제 #전남가볼만한곳 #국내여행코스 #인생샷명소
• 촬영 체크포인트: 축제장(${item.location}), 행사 문의(${item.tel})`;
  } else if (item.type === 'market') {
    const is5Day = item.market_type.includes('5일');
    const parkingNotice = item.parking_count ? `주차장 ${item.parking_count}대 보유로 주차 쾌적!` : '인근 공영주차장 사전 파악 추천';

    return `🎬 [전통시장 로컬 바이브 릴스 기획안]
• 콘셉트: "만원 한 장 들고 전남 ${reg} 전통시장 털기! 🧺"
• 훅(Hook): "아직도 대형마트만 가시나요? 정이 넘쳐나는 ${name}의 매력!"
• 추천 샷 시퀀스:
1. [오프닝] 시장 입구 간판과 북적이는 장날 활기 담기
2. [메인 먹방] 갓 튀긴 도넛, 전, 국밥 등 김이 모락모락 나는 음식 클로즈업
3. [상인 토크] "이모님 덤 좀 더 주세요~" 따스한 남도 인심과 미소 담기
4. [엔딩] 푸짐하게 장본 양손 가득 봉투 흔들며 장날 일정(${item.market_day}) 안내!
• 주차 팁: ${parkingNotice}

✍️ [블로그 콘텐츠 태그]
#${reg}전통시장 #${name} #${reg}5일장 #전남시장투어 #로컬맛집탐방 #시장먹거리`;
  } else {
    return `🎬 [인생샷 & 여행 브이로그 촬영 가이드]
• 콘셉트: "카메라 들고 떠나는 전남 ${reg} 감성 산책 📸"
• 훅(Hook): "인스타 감성 제대로 터지는 ${name}, 나만 알고 싶은 비밀 스팟!"
• 구도 팁: 
- 3분할 그리드 중앙에 인물을 배치하고 하늘 여백을 60% 이상 확보하여 웅장한 느낌 연출
- 인물 걸어가는 뒷모습 팔로잉 샷 + 자연스러운 턴(Turn) 동작
• 주차 & 방문 정보: ${item.parking || '주차 가능'}, 문의: ${item.tel || '안내소 문의'}

✍️ [블로그 / SNS 공유 태그]
#${reg}핫플 #${name} #전남여행코스 #인생사진관 #힐링여행 #감성여행지`;
  }
}

