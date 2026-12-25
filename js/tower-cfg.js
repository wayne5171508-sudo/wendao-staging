'use strict';
// ════════════════════════════════════════════
//  輪迴試煉（1202）：50 層線性推進，所有可調數值都在這一個檔案，產生關卡與介面在 js/tower.js
//  關卡 id 為 lh-1～lh-50，接在 PZ_STAGES 最後面（2-10 通關後 lh-1 自動開放）；進度、星數、掃蕩沿用 S.d.pz.st
//  之後加第三章時，要把第三章插在輪迴之前（tower.js 是 push 到最後）
// ════════════════════════════════════════════
const TOWER_CFG = {
  floors: 50,
  unlock: '2-10',
  // 難度：k(n) = k1 × growth^(n−1)，套在該層所有怪物的血量與攻擊（同章節關卡的 k）
  // 校準 1202：自動玩家（束搜尋、平均 3 Combo）不帶道侶，見 PR 說明的勝率表
  k1: 1.23, growth: 1.025,
  lastHp: 35000,      // 第三波（精英／層主）基礎血量一律換成這個值再乘 k（各怪原本血量差太多，攻擊與機制照原本）
  lastAtk: 1800,     // 非層主層第三波精英：基礎攻擊一律換成這個值（重擊倍率照原本）
  bossK: { 10: 0.72, 20: 1.65, 30: 0.65, 40: 1.1, 50: 0.4 },   // 層主層第三波另乘的倍率（血量與攻擊），模擬校準；各首領原攻擊差很多（傀儡師 3780、屍傀王 1680），所以倍率差很大
  // 門檻與體力（to＝到第幾層為止）
  minLv: [{ to: 25, n: 6 }, { to: 50, n: 9 }],        // 結丹 6、元嬰 9
  cost: [{ to: 20, n: 10 }, { to: 40, n: 12 }, { to: 50, n: 15 }],
  loseRefund: 0.5,
  turns: (n) => 12 + Math.floor(n / 10),               // 二星：幾回合內通關
  // 獎勵：每次通關（含掃蕩）、首通靈核、掃蕩靈核（不吃放送：靈核本來就不在放送加成內）
  stone: (n) => 200 + n * 15,
  expSec: [{ to: 25, n: 330 }, { to: 50, n: 360 }],   // 實際修為＝秒數 × 當下境界修為速度；元嬰比照 1-10→2-10 每境界 +10%
  firstCore: [{ to: 10, n: 2 }, { to: 20, n: 3 }, { to: 30, n: 4 }, { to: 50, n: 5 }],
  sweepCore: [{ to: 20, n: 1 }, { to: 40, n: 2 }, { to: 50, n: 3 }],
  // 里程碑首通（層主那層，一次性，與首通靈核相加）：ticket 仙緣券、core 靈核、p_break 破障丹、scroll 功法殘卷
  milestone: {
    10: { ticket: 3, core: 20 },
    20: { p_break: 1, core: 30 },
    30: { scroll: 10, core: 40 },
    40: { ticket: 5, core: 50 },
    50: { ticket: 10, scroll: 20, core: 100 },   // 沒有稱號系統，「輪迴行者」略過
  },
  // 詞綴：第 5 層起每 5 層換一個，依序循環；1～4 層沒有詞綴
  affixes: [
    { id: 'feng', name: '疾風', desc: '怪物出手倒數 −1（最低 2）' },
    { id: 'jia',  name: '堅甲', desc: '怪物減傷 +10%' },
    { id: 'xue',  name: '嗜血', desc: '怪物吸血 +10%' },
    { id: 'bao',  name: '狂暴', desc: '怪物攻擊 ×1.15' },
    { id: 'tu',   name: '厚土', desc: '怪物氣血 ×1.15' },
  ],
  // 怪物池（第一、二章既有怪物，圖與機制重用）：前兩波各 2～3 隻小怪，非層主層第三波為精英
  mobs: ['lang', 'hun', 'jing', 'kui', 'mo', 'ch2_fox', 'ch2_dragon', 'ch2_icefish', 'ch2_soldier', 'ch2_horse', 'ch2_puppet', 'ch2_guardian'],
  // 精英只用每 2 回合出手的四種（不放水系、不放 3～4 回合出手的）：第三波血量大，出手間隔或屬性差太多時單層勝率會從個位數跳到全勝
  elites: ['lang_alpha', 'mo_elite', 'ch2_horse_elite', 'ch2_puppet_elite'],
  // 層主：既有首領＋「輪迴相」，只用既有欄位；hp 為血量倍率（50 層傀儡師攻擊壓低、血量 ×2.2，免得一記重擊就超過全隊氣血），phases 依序改原本各相（add 新增一相）
  bosses: {
    10: { id: 'lang_king', hp: 1.2, phases: [{ name: '' }, { at: 0.5, name: '輪迴相', cdCut: 1, banner: ['輪迴之相', '狼王嘯月，出手加快'] }] },
    20: { id: 'kui_elite', edit: { 1: { leech: 0.15, banner: ['屍氣護體', '受傷減兩成，以血養屍'] } } },
    30: { id: 'jing_old', edit: { 1: { dr: 0.3 } }, add: { at: 0.25, name: '山崩', dr: 0.3, atk: 1.2, banner: ['山崩地裂', '石膚不退，攻勢更猛'] } },
    40: { id: 'ch2_boss_armor', edit: { 2: { cdCut: 1, atkMul: 1.25, banner: ['困獸之鬥', '出手再快，攻勢更猛'] } } },
    50: { id: 'ch2_boss_puppet', hp: 2.2, add: { at: 0.15, name: '輪迴之相', el: 'metal', atk: 1.3, cdCut: 1, leech: 0.2, banner: ['輪迴之相', '萬線歸一，出手加快，以血養絲'] } },
  },
  bg: 'assets/bg/bg_ch2_sect.webp',      // 戰鬥與入口卡底圖
  page: 'assets/bg/bg_tower.webp',       // 塔頁（層列表）背景；不在素材清單就退回 bg
  end: '化神未開，敬請期待',
};
