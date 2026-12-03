'use strict';
// ════════════════════════════════════════════
//  每日任務（洞府「日課」）：數值在 js/daily-cfg.js 的 DAILY_TASK_CFG
//  狀態只存本機 DAILY_KEY（不進 S.d、不上雲端）：{ day 台北日序, n {事件: 次數}, got [已領任務 id], box [已開寶箱分數] }
//  換日（台北 0 點）整份重置，前一天沒領的獎勵作廢；時間被調回去（Bonus.back）時不重置、也不給領
//  接法：包住既有函式（Battle.end、Stage.onWin／sweep、Mine.onWin、Gacha.pull、S.draw、S.breakthrough／usePill／upArt、S.forge／wEnhance、UI.hud／homeRefresh），不改原本邏輯
// ════════════════════════════════════════════

const DAILY_KEY = 'staging_wendao_daily_v1';
Object.assign(ICON_BALL, {
  daily_main: ['課', '#ffcf5a'], daily_chest_1: ['寶', '#c98a2a'], daily_chest_2: ['寶', '#9fe8ff'], daily_chest_3: ['寶', '#ffcf5a'],
  daily_login: ['安', '#9fe8d8'], daily_stage: ['戰', '#ff9a7a'], daily_mine: ['礦', '#3aa58a'],
  daily_summon: ['召', '#c9a6ff'], daily_cultivate: ['修', '#f2dc94'], daily_forge: ['器', '#a9b4c2'],
});

const Daily = {
  d: null,
  fresh(day) { return { day, n: {}, got: [], box: [] }; },
  load() {
    let p = null; try { p = JSON.parse(localStorage.getItem(DAILY_KEY)); } catch (e) {}
    const f = this.fresh(-1);
    if (p && typeof p === 'object') {
      if (Number.isInteger(p.day)) f.day = p.day;
      for (const t of DAILY_TASK_CFG.tasks) { const v = Math.floor(Number(p.n && p.n[t.ev])); if (v > 0) f.n[t.ev] = Math.min(v, 999); }
      if (Array.isArray(p.got)) f.got = p.got.filter((id) => DAILY_TASK_CFG.tasks.some((t) => t.id === id));
      if (Array.isArray(p.box)) f.box = p.box.filter((a) => DAILY_TASK_CFG.boxes.some((b) => b.at === a));
    }
    this.d = f; this.roll();
  },
  save() { try { localStorage.setItem(DAILY_KEY, JSON.stringify(this.d)); } catch (e) {} },
  reset() { try { localStorage.removeItem(DAILY_KEY); } catch (e) {} this.d = null; },
  // 換日：整份重置並自動完成「洞府請安」
  roll() {
    if (!this.d) this.load();
    const t = Bonus.dayNo(Date.now());
    if (this.d.day !== t && !Bonus.back()) { this.d = this.fresh(t); this.d.n.login = 1; this.save(); }
    return this.d;
  },
  hit(ev, k = 1) { if (!(k > 0)) return; const d = this.roll(); d.n[ev] = Math.min(999, (d.n[ev] || 0) + k); this.save(); UI.hud(); },

  // ───────── 查詢 ─────────
  prog(t) { return Math.min(t.need, this.roll().n[t.ev] || 0); },
  state(t) { return this.roll().got.includes(t.id) ? 'got' : this.prog(t) >= t.need ? 'done' : 'todo'; },
  act() { const d = this.roll(); return DAILY_TASK_CFG.tasks.reduce((a, t) => a + (d.got.includes(t.id) ? t.act : 0), 0); },
  boxState(b) { return this.roll().box.includes(b.at) ? 'got' : this.act() >= b.at ? 'done' : 'todo'; },
  ready() { return !!S.d.root && (DAILY_TASK_CFG.tasks.some((t) => this.state(t) === 'done') || DAILY_TASK_CFG.boxes.some((b) => this.boxState(b) === 'done')); },

  // ───────── 領取（同步檢查已領旗標，連點第二下直接失敗）─────────
  claim(id) {
    const t = DAILY_TASK_CFG.tasks.find((x) => x.id === id);
    if (!t || Bonus.back() || this.state(t) !== 'done') return null;
    this.d.got.push(id); this.save();
    S.add('stone', t.stone); S.save();
    return { stone: t.stone };
  },
  open(at) {
    const b = DAILY_TASK_CFG.boxes.find((x) => x.at === at);
    if (!b || Bonus.back() || this.boxState(b) !== 'done') return null;
    this.d.box.push(at); this.save();
    if (b.stone) S.add('stone', b.stone);
    if (b.ticket) Gacha.d.ticket += b.ticket;
    if (b.fang) { Bonus.d.tk += b.fang; Bonus.save(); }
    if (b.core) S.add('core', b.core);
    S.save();
    return b;
  },
  rwText(r) { return [r.stone && `靈石 +${U.fmt(r.stone)}`, r.ticket && `仙緣券 +${r.ticket}`, r.fang && `放送券 +${r.fang}`, r.core && `靈核 +${r.core}`].filter(Boolean).join('、'); },

  // ───────── 面板 ─────────
  panel() {
    const C = DAILY_TASK_CFG, act = this.act(), max = C.boxes[C.boxes.length - 1].at;
    const boxes = C.boxes.map((b) => {
      const s = this.boxState(b);
      return `<button class="dly-box ${s}" data-box="${b.at}" style="left:${(100 * b.at / max).toFixed(1)}%" ${s === 'done' ? '' : 'disabled'} aria-label="${b.at} 活躍寶箱：${this.rwText(b)}">${gIco('ui', b.ico)}<small>${b.at}</small></button>`;
    }).join('');
    const rows = C.tasks.map((t) => {
      const s = this.state(t), p = this.prog(t);
      const btn = s === 'got' ? '<span class="dly-got">已領</span>' : `<button class="seal sm ${s === 'done' ? '' : 'ghost'}" data-t="${t.id}" ${s === 'done' ? '' : 'disabled'}>${s === 'done' ? '領取' : `${p}/${t.need}`}</button>`;
      return `<div class="li dly-${s}">${gIco('ui', t.ico)}<div><h4>${t.name}</h4><p>${t.desc}<br><span class="dly-rw">靈石 ${U.fmt(t.stone)}・活躍 +${t.act}</span></p></div>${btn}</div>`;
    }).join('');
    const tips = C.boxes.map((b) => `${b.at} 分：${this.rwText(b).replace(/\+/g, '')}`).join('<br>');
    UI.modal('日課', `<div class="dly-act"><b>活躍 ${act}</b><div class="dly-track"><i style="width:${Math.min(100, 100 * act / max)}%"></i>${boxes}</div></div>
      <div class="list">${rows}</div><p class="note dly-note">${tips}<br>台北時間 0 點換日，未領的獎勵當日作廢</p>`, {});
    document.querySelectorAll('#modal [data-t]').forEach((b) => (b.onclick = () => { b.disabled = true; this.done(this.claim(b.dataset.t)); }));
    document.querySelectorAll('#modal [data-box]').forEach((b) => (b.onclick = () => { b.disabled = true; this.done(this.open(+b.dataset.box)); }));
  },
  done(r) {
    if (r) { Audio2.play('reward_get'); UI.toast(this.rwText(r), '#ffe7a0'); } else Audio2.play('ui_error');
    UI.hud(); if (UI.tab === 'home') UI.homeRefresh(true);
    this.panel();
  },
};

// ════════ 接到既有流程 ════════
(() => {
  // 歷練：舊戰鬥勝利、轉珠過關（含礦脈）、掃蕩 n 場
  const end0 = Battle.end.bind(Battle);
  Battle.end = (win, fled) => { const on = Battle.on; end0(win, fled); if (on && win && !fled) Daily.hit('battle'); };
  const win0 = Stage.onWin.bind(Stage), sweep0 = Stage.sweep.bind(Stage), mine0 = Mine.onWin.bind(Mine);
  Stage.onWin = (id, r) => { const W = win0(id, r); Daily.hit('battle'); return W; };
  Stage.sweep = (id, n) => { const r = sweep0(id, n); if (r && r.ok) Daily.hit('battle', r.n); return r; };
  Mine.onWin = (r) => { const W = mine0(r); Daily.hit('mine'); return W; };
  // 召喚：轉珠仙緣召喚與舊機緣
  const pull0 = Gacha.pull.bind(Gacha), draw0 = S.draw.bind(S);
  Gacha.pull = (n) => { const r = pull0(n); if (r && !r.err) Daily.hit('summon', n); return r; };
  S.draw = (pool, n) => { const r = draw0(pool, n); if (r) Daily.hit('summon', n); return r; };
  // 修為精進：突破（成敗都算）、服聚氣丹、參悟／精進功法
  const brk0 = S.breakthrough.bind(S), pill0 = S.usePill.bind(S), art0 = S.upArt.bind(S);
  S.breakthrough = (...a) => { const r = brk0(...a); if (r) Daily.hit('cult'); return r; };
  S.usePill = (id) => { const r = pill0(id); if (r === true && id === 'p_qi') Daily.hit('cult'); return r; };
  S.upArt = (A) => { const r = art0(A); if (r) Daily.hit('cult'); return r; };
  // 煉器：煉器成功或兵器強化成功
  const forge0 = S.forge.bind(S), enh0 = S.wEnhance.bind(S);
  S.forge = (f) => { const r = forge0(f); if (r === true) Daily.hit('forge'); return r; };
  S.wEnhance = (id) => { const r = enh0(id); if (r && r.ok) Daily.hit('forge'); return r; };
  // 刪檔一併清掉
  const reset0 = S.reset.bind(S);
  S.reset = () => { reset0(); Daily.reset(); };

  // 洞府入口紅點（底部「洞」）＋洞府畫面「日課」鈕
  const hud0 = UI.hud.bind(UI), hr0 = UI.homeRefresh.bind(UI);
  UI.hud = () => {
    hud0();
    const ready = Daily.ready(), n = document.querySelector('#nav button[data-tab="home"]'); if (n) n.classList.toggle('badge', ready);
    const e = document.getElementById('dlyEntry'); if (e) e.classList.toggle('dot', ready);
  };
  UI.homeRefresh = (force) => {
    hr0(force);
    const z = document.getElementById('sceneContent');
    if (!z || !document.getElementById('hAct') || !S.d.root || UI.tab !== 'home' || Battle.on || document.getElementById('dlyEntry')) return;
    z.insertAdjacentHTML('beforeend', `<button class="dly-entry${Daily.ready() ? ' dot' : ''}" id="dlyEntry" aria-label="日課">${gIco('ui', 'daily_main')}<b>日課</b></button>`);
    document.getElementById('dlyEntry').onclick = () => { Audio2.play('page'); Daily.panel(); };
  };
  // 開著遊戲跨過 0 點：每分鐘檢查一次，換日就重置並刷新紅點
  setInterval(() => { if (S.d && Daily.d && Daily.d.day !== Bonus.dayNo(Date.now())) { Daily.roll(); UI.hud(); } }, 60e3);
})();
