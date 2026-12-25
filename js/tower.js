'use strict';
// ════════════════════════════════════════════
//  輪迴試煉（1202）：依 js/tower-cfg.js 產生 lh-1～lh-50，當成隱藏章節 'lh' 接在 PZ_STAGES 最後
//  體力、星級、掃蕩、首通、戰敗退體力、日課「歷練三場」都走既有 Stage／Puzzle 流程
//  這裡只多做：怪物套詞綴與輪迴相、首通靈核與里程碑、掃蕩靈核、歷練頁入口、地圖標示、50 層通關結語、?dev 工具
// ════════════════════════════════════════════
const Tower = {
  by: (list, n) => list.find((x) => n <= x.to).n,
  affix(n) { const A = TOWER_CFG.affixes; return n < 5 ? null : A[(Math.floor(n / 5) - 1) % A.length]; },
  isBoss: (n) => !!TOWER_CFG.bosses[n],
  k(n) { return +(TOWER_CFG.k1 * Math.pow(TOWER_CFG.growth, n - 1)).toFixed(3); },
  // 複製一隻既有怪物成本層專用（id lh<層>_<原 id>），套層主輪迴相、第三波血量、詞綴
  mon(n, id, last) {
    const B = last && TOWER_CFG.bosses[n], src = PZ_MONS[B ? B.id : id], M = { ...src, phases: (src.phases || [{}]).map((p) => ({ ...p })) };
    const cut = (p) => { if (p.cdCut) { p.cd = Math.max(1, (p.cd || M.cd) - p.cdCut); delete p.cdCut; } if (p.atkMul) { p.atk = (p.atk || 1) * p.atkMul; delete p.atkMul; } };
    if (B) {
      M.name = src.name + '（輪迴）'; M.boss = true;
      if (B.phases) M.phases = B.phases.map((p) => ({ ...p }));
      Object.entries(B.edit || {}).forEach(([i, e]) => Object.assign(M.phases[i], e));
      if (B.add) M.phases.push({ ...M.phases[M.phases.length - 1], ...B.add });
      M.phases.forEach(cut);
    }
    if (last) {
      const bk = B ? TOWER_CFG.bossK[n] || 1 : 1;
      M.hp = TOWER_CFG.lastHp * bk * (B && B.hp || 1);
      M.atk = B ? M.atk * bk : TOWER_CFG.lastAtk;
    }
    const A = this.affix(n);
    if (A) ({
      feng: () => { const f = (c) => Math.min(c, Math.max(2, c - 1)); M.cd = f(M.cd); M.phases.forEach((p) => { if (p.cd) p.cd = f(p.cd); }); },
      jia: () => M.phases.forEach((p) => (p.dr = +((p.dr || 0) + 0.1).toFixed(2))),
      xue: () => M.phases.forEach((p) => (p.leech = +((p.leech || 0) + 0.1).toFixed(2))),
      bao: () => (M.atk = M.atk * 1.15),
      tu: () => (M.hp = M.hp * 1.15),
    })[A.id]();
    M.hp = Math.round(M.hp); M.atk = Math.round(M.atk);
    const key = `lh${n}_${B ? 'boss' : id}`; PZ_MONS[key] = M; return key;
  },
  floor(n) {
    const C = TOWER_CFG, mob = (w, j) => C.mobs[(n * 5 + w * 3 + j * 7) % C.mobs.length];
    const sz = [2 + (n % 3 === 0 ? 1 : 0), 2 + (n % 2)];
    const waves = [0, 1].map((w) => [...Array(sz[w])].map((_, j) => this.mon(n, mob(w, j)))).concat([[this.mon(n, C.elites[n % C.elites.length], true)]]);
    const boss = this.isBoss(n), ms = C.milestone[n] || {}, items = { ...ms, core: this.by(C.firstCore, n) + (ms.core || 0) };   // 里程碑靈核與首通靈核相加
    return { id: `lh-${n}`, name: `第 ${n} 層`, floor: n, big: boss, bossBgm: boss, bg: C.bg, cost: this.by(C.cost, n), k: this.k(n), minLv: this.by(C.minLv, n), loseRefund: C.loseRefund,
      waves, stone: C.stone(n), expSec: this.by(C.expSec, n), first: { items }, stars: [{ t: 'clear' }, { t: 'turns', n: C.turns(n) }, { t: 'hp', n: 0.3 }] };
  },
  build() {
    const C = { id: 'lh', tower: true, name: '輪迴試煉・五十層', cover: typeof ASSET_LIST !== 'undefined' && ASSET_LIST.includes(TOWER_CFG.page) ? TOWER_CFG.page : TOWER_CFG.bg, hue: 0, bg: [TOWER_CFG.bg, TOWER_CFG.bg, TOWER_CFG.bg], stages: [] };
    for (let n = 1; n <= TOWER_CFG.floors; n++) C.stages.push(this.floor(n));
    PZ_CHAPTERS.push(C);
    C.stages.forEach((s, i) => PZ_STAGES.push({ ...s, ch: C, idx: i }));
    this.C = C;
  },
  open() { return Stage.cleared(TOWER_CFG.unlock); },
  // 目前要打的層（全部通關＝0）
  cur() { const s = this.C.stages.find((x) => !Stage.cleared(x.id)); return s ? s.floor : 0; },
  afxText(n) { const A = this.affix(n); return A ? `詞綴「${A.name}」：${A.desc}` : '無詞綴'; },
};
Tower.build();
if (!ITEMS.ticket) ITEMS.ticket = { name: '仙緣券', color: '#ffd76a', desc: '1 張＝轉珠召喚單抽 1 次。' };   // 只供獎勵列顯示名稱；實際存在 Gacha.d.ticket
if (!ICON_BALL.ticket) ICON_BALL.ticket = ['券', '#ffd76a'];
if (!ICON_BALL.tower_entry) ICON_BALL.tower_entry = ['輪', '#b48cff'];

(() => {
  // 仙緣券不進背包：從獎勵 items 拿出來加到抽卡券
  const give0 = Stage.give;
  Stage.give = function (rw) {
    const t = rw.items && rw.items.ticket; if (!t) return give0.call(this, rw);
    const { ticket, ...items } = rw.items, o = give0.call(this, { ...rw, items });
    Gacha.d.ticket = (Gacha.d.ticket || 0) + t; o.items.ticket = t; return o;
  };
  // 掃蕩靈核：每次掃蕩另發（不走放送加成）
  const sw0 = Stage.sweep;
  Stage.sweep = function (id, n) {
    const r = sw0.call(this, id, n), st = stageById(id);
    if (r && r.ok && st.ch.tower) { const c = Tower.by(TOWER_CFG.sweepCore, st.floor) * r.n; S.add('core', c); r.rw.items.core = (r.rw.items.core || 0) + c; S.save(); }
    return r;
  };
  // 自動選章不跳進輪迴（輪迴只從歷練頁入口進）
  Stage.latestCh = function () { const s = [...PZ_STAGES].reverse().find((x) => !x.ch.tower && this.open(x)); return s ? s.ch.id : 1; };
  // 50 層首通：取代「第 N 章完成」
  const cc0 = Puzzle.chapterClear;
  Puzzle.chapterClear = function (C, then) {
    if (!C.tower) return cc0.call(this, C, then);
    this.endPanel(`<div class="pz-chap"><b>輪迴五十層 盡破</b><small>${TOWER_CFG.end}</small></div>`, [['繼續', then, 'go']]);
    this.sfx('reward_get');
  };
  // 關卡說明：標題、詞綴、層主
  const dt0 = Stage.detail;
  Stage.detail = function (id) {
    dt0.call(this, id);
    const st = stageById(id), P = this.el && this.el.querySelector('#pzmPanel');
    if (!st || !st.ch.tower || !P || P.classList.contains('hidden')) return;
    const h = P.querySelector('h3'); if (!h) return;
    h.textContent = `輪迴・第 ${st.floor} 層`;   // 320 寬一行放得下
    const B = TOWER_CFG.bosses[st.floor];
    h.insertAdjacentHTML('afterend', `<p class="c lh-afx-line">${Tower.afxText(st.floor)}${B ? `<br><b class="lh-boss-tag">層主</b>${PZ_MONS[B.id].name}（輪迴）` : ''}</p>`);
  };
  // 地圖：節點標詞綴、層主頭像；頂部顯示目前層與下一層詞綴、50 層通關結語；?dev 多兩個鈕
  const rm0 = Stage.renderMap;
  Stage.renderMap = function () {
    rm0.call(this);
    this.el.classList.toggle('lh-map', !!this.ch.tower);   // 切回一般章節要拿掉，否則節點會留著輪迴的紫色
    this.el.classList.toggle('lh-page', !!this.ch.tower && this.ch.cover === TOWER_CFG.page);
    if (!this.ch.tower) return;
    this.el.querySelectorAll('.pzm-node').forEach((b) => {
      const st = stageById(b.dataset.st), A = Tower.affix(st.floor), B = TOWER_CFG.bosses[st.floor], sm = b.querySelector('small');
      if (sm) sm.textContent = A ? A.name : '';
      if (B) b.insertAdjacentHTML('beforeend', `<img class="lh-face" src="${PZ_MONS[B.id].img}" alt="" onerror="this.remove()">`);
    });
    const n = Tower.cur(), nx = n && TOWER_CFG.affixes && Tower.affix(n);
    const boss = n && Object.keys(TOWER_CFG.bosses).map(Number).find((f) => f >= n);
    const top = this.el.querySelector('.pzm-top');
    top.insertAdjacentHTML('afterend', `<div class="lh-head">${n ? `<b>目前 第 ${n} 層</b><span>${nx ? `詞綴 ${nx.name}` : '無詞綴'}${boss ? `・第 ${boss} 層層主 ${PZ_MONS[TOWER_CFG.bosses[boss].id].name}` : ''}</span>` : `<b>五十層盡破</b><span>${TOWER_CFG.end}</span>`}</div>`);
    if (!n) this.el.querySelector('#pzmScroll').insertAdjacentHTML('afterbegin', `<div class="lh-end">${TOWER_CFG.end}</div>`);
    const dm = DEV && this.el.querySelector('.pzm-devm');
    if (dm) dm.insertAdjacentHTML('beforeend', '<button data-dev="lhall">解鎖輪迴全部層</button><button data-dev="yy">設成元嬰</button>');
  };
  const dv0 = Stage.devTool;
  Stage.devTool = function (k, box) {
    if (!DEV) return;
    if (k === 'lhall') {   // 2-10 之前與輪迴 1～49 層標成已通關（保留星數），第 50 層可打
      for (const st of PZ_STAGES) { if (st.id === 'lh-50') break; const r = this.rec(st.id); this.d.st[st.id] = { ...r, s: r.s | 1, c: Math.max(1, r.c) }; }
      PzStory.fix(S.d); S.save(); this.showMap('lh'); this.toast('輪迴已解鎖到第 50 層'); return;
    }
    if (k === 'yy') { S.d.lv = 9; S.save(); this.showMap(this.ch.id); this.toast('境界：' + lvName(S.d.lv)); return; }
    return dv0.call(this, k, box);
  };
  // 歷練頁入口：轉珠／礦脈入口下方；未通關 2-10 灰掉
  const map0 = UI.map;
  UI.map = function () {
    map0.apply(this, arguments);
    const at = document.getElementById('mineEntry') || document.getElementById('pzEntry'); if (!at) return;
    const b = document.createElement('button'), open = Tower.open(), n = open ? Tower.cur() : 0;
    b.className = `region lh-entry${open ? '' : ' locked'}`; b.id = 'lhEntry';
    b.style.backgroundImage = `linear-gradient(90deg,rgba(5,8,14,.75),rgba(5,8,14,.2) 75%),url(${TOWER_CFG.bg})`;
    b.innerHTML = `${gIco('ui', 'tower_entry', 'lh-ball')}<h4>輪迴試煉</h4><p>${open ? (n ? `第 ${n} 層・${Tower.affix(n) ? Tower.affix(n).name : '無詞綴'}` : TOWER_CFG.end) : '通關 2-10 解鎖'}</p><span class="prog">${open ? `${n ? n - 1 : TOWER_CFG.floors} / ${TOWER_CFG.floors}` : ''}</span>`;
    b.onclick = () => { if (!open) { UI.toast('通關 2-10 解鎖', '#ffe7a0'); return; } Stage.showMap('lh'); };
    at.after(b);
  };
})();
