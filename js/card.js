'use strict';
// ════════════════════════════════════════════
//  卡片升級：抽卡角色的等級、突破、技能等級。數值全在 js/card-cfg.js
//  數值在 Roster.fromChar 套用（Card.stats／Card.skill／Card.lead），隊長技、陣營、道侶、主動技傷害、畫面顯示自動跟上
//  存檔欄位 S.d.pz.ro.own[id]：star 星級、lv 等級、bk 突破次數、sl 主動技等級、ll 隊長技等級（舊存檔由 Roster.fix 經 Card.fixOwn 補 1／0）
//  畫面：編組畫面點已擁有的角色 →「升級」「突破」「技能」開 Stage.panel 面板
// ════════════════════════════════════════════

const Card = {
  maxLv() { return CARD_CFG.cap[CARD_CFG.cap.length - 1]; },
  maxBk() { return CARD_CFG.bk.cost.length; },
  cap(star) { return CARD_CFG.cap[U.clamp(star || 1, 1, CARD_CFG.cap.length - 1)]; },

  // ───────── 存檔 ─────────
  // 一筆 own 的合法版本：缺的補預設，lv 夾在星數上限內，bk 不超過已到過的突破點
  fixOwn(v, star) {
    const n = (x, lo, hi) => U.clamp(Math.floor(Number(x)) || lo, lo, hi), o = v && typeof v === 'object' ? v : {};
    const lv = n(o.lv, 1, this.cap(star));
    return { star, lv, bk: n(o.bk, 0, Math.min(this.maxBk(), Math.floor(lv / CARD_CFG.bk.every))), sl: n(o.sl, 1, CARD_CFG.sk.max), ll: n(o.ll, 1, CARD_CFG.sk.max) };
  },
  // 取已擁有角色的 own 並就地補齊（抽卡新給的只有 star）
  own(id) { const o = Roster.d.own[id]; if (!o) return null; Object.assign(o, this.fixOwn(o, o.star || 1)); return o; },

  // ───────── 數值 ─────────
  mult(o) {
    const G = CARD_CFG.grow, l = ((o && o.lv) || 1) - 1, b = 1 + ((o && o.bk) || 0) * CARD_CFG.bk.step;
    return { atk: (1 + G.atk * l) * b, hp: (1 + G.hp * l) * b, rcv: (1 + G.rcv * l) * b };
  },
  // 角色 C 在 o（star、lv、bk）下的攻血回：1 星基礎 × 星倍率 × 等級 × 突破
  stats(C, o) {
    const k = 1 + (((o && o.star) || 1) - 1) * PZ_STAR.step, M = this.mult(o);
    return { atk: Math.round(C.atk * k * M.atk), hp: Math.round(C.hp * k * M.hp), rcv: Math.round(C.rcv * k * M.rcv) };
  },
  // 主動技：傷害型倍率放大，Lv 3／5 各減 1 回合冷卻（最低 cdMin）；Lv 1 回傳原物件
  skill(S1, sl) {
    if (!S1 || !(sl > 1)) return S1;
    const K = CARD_CFG.sk, f = Math.pow(1 + K.nuke, sl - 1), cut = K.cdAt.filter((x) => sl >= x).length, dmg = S1.fx.some((e) => e.t === 'nuke');
    const fx = S1.fx.map((e) => (e.t === 'nuke' ? { ...e, mult: Math.round((e.mult || 10) * f * 100) / 100 } : e));
    const cd = Math.max(Math.min(S1.cd, K.cdMin), S1.cd - cut);
    return { ...S1, fx, cd, lv: sl, desc: `${S1.desc}（技能 Lv ${sl}${dmg ? `：傷害 ×${f.toFixed(2)}` : ''}）` };
  },
  // 隊長技：只放大加成段；整數效果（combo、delay）不變
  lead(L, ll) {
    if (!L || !(ll > 1)) return L;
    const f = Math.pow(CARD_CFG.sk.lead, ll - 1), r = (v) => Math.round(v * 1e4) / 1e4;
    const fx = L.fx.map((e) => {
      const x = { ...e };
      if (e.mult) x.mult = r(1 + (e.mult - 1) * f);
      if (e.sec) x.sec = r(e.sec * f);
      if (e.add) x.add = r(e.add * f);
      if (e.pct) x.pct = r(e.pct * f);
      return x;
    });
    return { ...L, fx, lv: ll, desc: `${L.desc}（技能 Lv ${ll}：加成 ×${f.toFixed(2)}）` };
  },

  // ───────── 規則 ─────────
  lvCost(lv) { const L = CARD_CFG.lv; return { stone: L.stone * lv, core: lv > L.coreFrom ? Math.ceil(lv * L.core) : 0 }; },
  bkCost(o) { return CARD_CFG.bk.cost[o.bk]; },
  skCost(lv) { return CARD_CFG.sk.cost[lv - 1]; },
  needBk(o) { const E = CARD_CFG.bk.every; return o.lv % E === 0 && o.bk < o.lv / E && o.bk < this.maxBk(); },
  // 下一步：'bk' 要突破、'lv' 可升級、'cap' 到星數上限、'max' 滿級
  next(o) { return this.needBk(o) ? 'bk' : o.lv >= this.maxLv() ? 'max' : o.lv >= this.cap(o.star) ? 'cap' : 'lv'; },
  has(c) { return !!c && S.has('stone', c.stone) && (!c.core || S.has('core', c.core)); },
  pay(c) { S.take('stone', c.stone); if (c.core) S.take('core', c.core); },
  // 資源夠做下一步（升級或突破）；紅點用
  can(id) { const o = this.own(id); if (!o) return false; const n = this.next(o); return n === 'lv' ? this.has(this.lvCost(o.lv)) : n === 'bk' ? this.has(this.bkCost(o)) : false; },
  dot() { return !!(S.d && S.d.pz && S.d.pz.ro) && Roster.d.team.some((id) => id && this.can(id)); },

  // ───────── 動作（成功回傳花費，失敗回傳 null）─────────
  lvUp(id, batch) {
    const o = this.own(id); if (!o || this.next(o) !== 'lv') return null;
    const c = this.lvCost(o.lv); if (!this.has(c)) return null;
    this.pay(c); o.lv++; if (!batch) S.save(); return c;
  },
  // 一鍵：連升到突破點、上限或資源不足
  auto(id) {
    const o = this.own(id), from = o.lv, sum = { n: 0, stone: 0, core: 0 };
    for (let c; (c = this.lvUp(id, true));) { sum.n++; sum.stone += c.stone; sum.core += c.core; }
    S.save();
    const n = this.next(o);
    return { ...sum, from, to: o.lv, why: n === 'bk' ? '遇到突破點' : n === 'cap' ? `已達 ${o.star} 星等級上限` : n === 'max' ? '已滿級' : '資源不足' };
  },
  bkUp(id) {
    const o = this.own(id); if (!o || !this.needBk(o)) return null;
    const c = this.bkCost(o); if (!this.has(c)) return null;
    this.pay(c); o.bk++; S.save(); return c;
  },
  skUp(id, k) {   // k：'sl' 主動技、'll' 隊長技
    const o = this.own(id); if (!o || o[k] >= CARD_CFG.sk.max) return null;
    const c = this.skCost(o[k]); if (!this.has(c)) return null;
    this.pay(c); o[k]++; S.save(); return c;
  },

  // ───────── 畫面 ─────────
  costText(c) { return `${gIco('item', 'stone')}靈石 ${U.fmt(c.stone)}${c.core ? `・${gIco('item', 'core')}靈核 ${U.fmt(c.core)}` : ''}`; },
  res() { return `<p class="c card-res">${gIco('item', 'stone')}靈石 <b>${U.fmt(S.d.inv.stone || 0)}</b>　${gIco('item', 'core')}靈核 <b>${U.fmt(S.d.inv.core || 0)}</b></p>`; },
  cmp(a, b) {
    const row = (t, k) => `<tr><th>${t}</th><td>${U.fmt(a[k])}</td>${b ? `<td>→</td><td class="up">${U.fmt(b[k])}</td>` : ''}</tr>`;
    return `<table class="card-cmp">${row('攻擊', 'atk')}${row('氣血', 'hp')}${row('回復', 'rcv')}</table>`;
  },
  ok(msg) { if (typeof Audio2 !== 'undefined') Audio2.play('star_up'); Stage.toast(msg); },
  bad() { if (typeof Audio2 !== 'undefined') Audio2.play('ui_error'); Stage.toast('資源不足'); },
  // 升級／突破面板
  panel(id, back) {
    const o = this.own(id), C = pzChar(id), n = this.next(o), cap = this.cap(o.star), now = this.stats(C, o);
    const after = n === 'lv' ? this.stats(C, { ...o, lv: o.lv + 1 }) : n === 'bk' ? this.stats(C, { ...o, bk: o.bk + 1 }) : null;
    const c = n === 'lv' ? this.lvCost(o.lv) : n === 'bk' ? this.bkCost(o) : null, ok = this.has(c);
    const what = n === 'lv' ? `升到 Lv ${o.lv + 1}` : n === 'bk' ? `第 ${o.bk + 1} 次突破（每次攻血回 +${Math.round(CARD_CFG.bk.step * 100)}%）` : n === 'cap' ? `已達 ${o.star} 星等級上限` : '已滿級';
    const hint = cap < this.maxLv() ? `<p class="c note card-hint">${o.star} 星上限 Lv ${cap}・升星可提高等級上限</p>` : '';
    const html = `<h3>${C.name.split('・').pop()}・升級</h3>${this.res()}
      <p class="c card-lv">Lv <b>${o.lv}</b> / ${cap}<small>・突破 ${o.bk} / ${this.maxBk()}</small></p>
      ${this.cmp(now, after)}
      <p class="c card-next"><b>${what}</b>${c ? `<br>${this.costText(c)}${ok ? '' : '<span class="card-lack">・不足</span>'}` : ''}</p>${hint}`;
    const re = () => this.panel(id, back);
    const btns = n === 'bk'
      ? [['突破', () => { if (this.bkUp(id)) { this.ok(`突破成功：${o.bk} / ${this.maxBk()}`); } else this.bad(); re(); }, 'go', !ok]]
      : [['升級 ×1', () => { if (this.lvUp(id)) this.ok(`升到 Lv ${o.lv}`); else this.bad(); re(); }, 'go', n !== 'lv' || !ok],
        ['一鍵升級', () => this.autoDone(id, back), '', n !== 'lv' || !ok]];
    Stage.panel(html, [...btns, ['技能', () => this.skPanel(id, back)], ['返回', back]]);
  },
  autoDone(id, back) {
    const r = this.auto(id);
    if (r.n && typeof Audio2 !== 'undefined') Audio2.play('star_up');
    Stage.panel(`<h3>一鍵升級</h3><p class="c">Lv ${r.from} → <b>${r.to}</b>（升 ${r.n} 級）</p>
      <p class="c">花費 ${this.costText(r)}</p><p class="c note">停止原因：${r.why}</p>${this.res()}`, [['好', () => this.panel(id, back), 'go']]);
  },
  // 效果數值文字（前後比較用）
  fxText(S1) {
    const who =(e) => (e.el ? (Array.isArray(e.el) ? e.el : [e.el]).map((x) => PZ_EL[x] ? PZ_EL[x].ch : '').join('') + '屬性' : e.fac ? PZ_FACS[e.fac].name : '全隊');
    const t = S1.fx.map((e) => ({
      atk: () => `${who(e)}攻擊 ×${+e.mult.toFixed(3)}`, hp: () => `${who(e)}氣血 ×${+e.mult.toFixed(3)}`, rcv: () => `${who(e)}回復 ×${+e.mult.toFixed(3)}`,
      nuke: () => `傷害 ${+(e.mult || 10).toFixed(2)} 倍`, time: () => `轉珠 +${+e.sec.toFixed(2)} 秒`, comboUp: () => `Combo 加成 +${+(e.add * 100).toFixed(1)}%`,
      regen: () => `回血 ${+(e.pct * 100).toFixed(1)}%`, guard: () => `減傷 ${+(e.pct * 100).toFixed(1)}%`,
      heal: () => `回復 ${Math.round(e.pct * 100)}% 氣血`, leech: () => `吸血 ${Math.round(e.pct * 100)}%`, combo: () => `Combo +${e.n}`, delay: () => `倒數 +${e.n}`,
    }[e.t] || (() => ''))()).filter(Boolean);
    if (S1.cd) t.push(`冷卻 ${S1.cd}`);
    return t.join('・') || '效果不隨等級變化';
  },
  skPanel(id, back) {
    const o = this.own(id), C = pzChar(id), K = CARD_CFG.sk;
    const one = (k, base, fn, lab) => {
      const lv = o[k], now = fn(base, lv), nx = lv < K.max ? fn(base, lv + 1) : null, c = nx ? this.skCost(lv) : null;
      return `<div class="card-sk"><p><em>${lab}</em>「${base.name}」Lv <b>${lv}</b> / ${K.max}</p><p class="note">${base.desc}${base.cd ? `（冷卻 ${base.cd}）` : ''}</p>
        <p>目前：${this.fxText(now)}</p>${nx ? `<p class="up">下一級：${this.fxText(nx)}</p><p>${this.costText(c)}${this.has(c) ? '' : '<span class="card-lack">・不足</span>'}</p>` : '<p class="up">已滿級</p>'}</div>`;
    };
    const sk = pzSk(C.sk), ld = pzSk(C.lead), can = (k) => o[k] < K.max && this.has(this.skCost(o[k]));
    const up = (k, lab) => () => { if (this.skUp(id, k)) this.ok(`${lab}升到 Lv ${o[k]}`); else this.bad(); this.skPanel(id, back); };
    Stage.panel(`<h3>${C.name.split('・').pop()}・技能</h3>${this.res()}${one('sl', sk, (s, l) => this.skill(s, l), '主動技')}${one('ll', ld, (s, l) => this.lead(s, l), '隊長技')}`,
      [['升主動技', up('sl', '主動技'), 'go', !can('sl')], ['升隊長技', up('ll', '隊長技'), 'go', !can('ll')], ['升級', () => this.panel(id, back)], ['返回', back]]);
  },
};

// ════════ 接到存檔：舊存檔補靈核（等級欄位在 Roster.fix 補）════════
(() => {
  const fix0 = Stage.fix.bind(Stage);
  Stage.fix = (d) => { fix0(d); if (d.inv && typeof d.inv === 'object') d.inv.core = Math.max(0, Math.floor(Number(d.inv.core)) || 0); };
  if (S.d && S.d.inv && S.d.inv.core == null) S.d.inv.core = 0;   // 這個檔案載入前就已讀檔
})();
ICON_BALL.core = ['核', '#7fe0d0'];
