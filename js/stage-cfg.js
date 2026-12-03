'use strict';
// ════════════════════════════════════════════
//  轉珠關卡制：所有可調數值都在這一個檔案
//  體力、轉珠規則、怪物、章節關卡、星級條件、獎勵、掃蕩
//  改完數字重新整理即可，不用動 puzzle.js／stage.js
// ════════════════════════════════════════════

// ───────── 體力 ─────────
const STA_CFG = {
  max: 60,          // 體力上限（自然回復只回到上限）
  regenMin: 5,      // 每幾分鐘回 1 點
  start: 60,        // 新存檔／舊存檔第一次升級時給的體力
  devRefill: true,  // 開發模式地圖上顯示「補滿體力」測試鈕
};

// ───────── 轉珠規則 ─────────
const PZ_CFG = {
  cols: 6, rows: 5,
  moveTime: 5,          // 轉珠秒數（第一次換位才開始計時）；網址加 &pzt=8 可改
  comboStep: 0.25,      // 每多 1 Combo 傷害 +25%
  extraOrb: 0.25,       // 一組超過 3 顆，每多 1 顆 +25%
  beat: 1.5, beaten: 0.5,   // 五行相剋倍率：剋 1.5、被剋 0.5
  comboGap: 450,        // 每個 Combo 消除之間的停頓（毫秒）
  skillStartHalf: true, // 開場技能冷卻只剩一半
  // 5 連珠：同屬性相連一組 min 顆以上（任意形狀）＝對全體敵人攻擊；該組傷害再 ×（1＋bonus＋多出顆數×per）
  // 心珠 5 連珠沒有全體攻擊，回復量套同一個加成
  five: { min: 5, bonus: 0.5, per: 0.1 },
};

// ───────── 隊伍 ─────────
// 角色、技能、陣營、星級、主角與道侶數值都在 js/roster-cfg.js

// ───────── 怪物 ─────────
// el 屬性、hp 血量、atk 攻擊、def 防禦、cd 出手倒數（回合）、img 立繪（沒有或載入失敗就顯示色塊＋名字）
// heavy：每第 every 次出手改放大招（mult 倍）；phases：血量低於 at 時換相（可改屬性 el、倒數 cd、減傷 dr、攻擊倍率 atk、吸血 leech、大招倍率 heavyMult，banner 換相字幕）
// boss: true 會放大顯示、換場景色調
const PZ_MONS = {
  lang:    { name: '妖化靈狼', el: 'wood',  hp: 1400, atk: 1040, def: 20, cd: 2, img: 'assets/mon/yaoshou.webp' },
  hun:     { name: '遊魂',     el: 'water', hp: 1100, atk: 1320, def: 10, cd: 2, img: 'assets/mon/youhun.webp' },
  jing:    { name: '山精',     el: 'earth', hp: 2200, atk: 960, def: 40, cd: 3, img: 'assets/mon/shanjing.webp' },
  kui:     { name: '屍傀',     el: 'metal', hp: 2600, atk: 1520, def: 50, cd: 3, img: 'assets/mon/shikui.webp',
    heavy: { every: 3, mult: 2, name: '屍毒爪' } },
  mo:      { name: '魔修',     el: 'fire',  hp: 2000, atk: 1680, def: 30, cd: 2, img: 'assets/mon/moxiu.webp' },
  // 前段關卡的小首領（boss: true＝放大顯示、標「首領」）
  lang_alpha: { name: '頭狼', el: 'wood', hp: 3200, atk: 1280, def: 20, cd: 2, img: 'assets/mon/yaoshou.webp', boss: true,
    heavy: { every: 3, mult: 1.8, name: '撕咬' } },
  hun_elite: { name: '怨魂', el: 'water', hp: 3800, atk: 1440, def: 15, cd: 2, img: 'assets/mon/youhun.webp', boss: true,
    heavy: { every: 3, mult: 1.8, name: '寒魄' } },
  jing_elite: { name: '山精首領', el: 'earth', hp: 5200, atk: 1320, def: 50, cd: 3, img: 'assets/mon/shanjing.webp', boss: true,
    heavy: { every: 2, mult: 1.8, name: '落石' } },
  kui_elite: { name: '屍傀王', el: 'metal', hp: 6200, atk: 1680, def: 60, cd: 3, img: 'assets/mon/kui_king.webp', boss: true,
    heavy: { every: 3, mult: 2.2, name: '屍毒爪' }, phases: [{ name: '' }, { at: 0.5, name: '屍化', dr: 0.2, banner: ['屍氣護體', '受傷減兩成'] }] },
  mo_elite: { name: '魔修護法', el: 'fire', hp: 6500, atk: 1920, def: 40, cd: 2, img: 'assets/mon/moxiu.webp', boss: true,
    heavy: { every: 3, mult: 2, name: '血焰' } },
  mo_boss: { name: '魔修頭目', el: 'fire',  hp: 9000, atk: 2600, def: 60, cd: 3, img: 'assets/mon/moxiu_boss.webp', boss: true,
    heavy: { every: 3, mult: 2.4, name: '焚心掌' },
    phases: [{ name: '' }, { at: 0.4, name: '狂怒', atk: 1.3, cd: 2, banner: ['魔修狂怒', '出手加快'] }] },
  lang_king: { name: '狼王', el: 'wood', hp: 7000, atk: 2080, def: 40, cd: 2, img: 'assets/mon/lang_king.webp', boss: true,
    heavy: { every: 3, mult: 2.2, name: '裂風嘯' } },
  jing_old: { name: '千年山精', el: 'earth', hp: 11000, atk: 2240, def: 80, cd: 3, img: 'assets/mon/jing_old.webp', boss: true,
    phases: [{ name: '' }, { at: 0.5, name: '石膚', dr: 0.3, banner: ['山石護體', '受傷減三成'] }] },
  // 平衡 1123 驗收：1-5～1-9 的 k 調高、首領血 50400→56000、攻擊 1520→2100（平均 3 Combo 自動玩家 20 輪：1-5～1-9 約 85～100%、首領約 50%）
  // 第一章首領：沿用血甲妖將三相（減傷、暴怒吸血），每第 3 次出手為「血刃斬」
  xuejia: { name: '血甲妖將・厲蒼', el: 'fire', hp: 56000, atk: 2100, def: 60, cd: 3, img: 'assets/mon/xuejia.webp', boss: true,
    heavy: { every: 3, mult: 2.8, name: '血刃斬' },
    aoe: { every: 3, mult: 1.5, name: '血煞橫掃' },   // 範圍攻擊：每 3 回合一次，不佔出手倒數
    phases: [
      { name: '第一相', el: 'fire', cd: 3, heavyMult: 2.8 },
      { at: 0.66, name: '第二相', el: 'earth', cd: 3, heavyMult: 2.8, dr: 0.25, banner: ['妖將祭陣', '血陣護身，減傷兩成五，屬性轉為土'] },
      { at: 0.33, name: '第三相', el: 'fire', cd: 2, heavyMult: 2.6, atk: 1.3, leech: 0.25, banner: ['血甲暴怒', '出手加快，以血養血'] },
    ] },

  // ── 第二章・靈脈深處（1202）：基礎數值＝第一章同定位怪 ×1.1 寫死（括號為基準），難度曲線只靠各關 k ──
  // 只有一相的 phases 用來給整場吸血 leech／減傷 dr（mkFoe 從第一相讀）
  ch2_fox:      { name: '霧影狐', el: 'water', hp: 1000, atk: 1000, def: 10, cd: 1, img: 'assets/mon/ch2_mon_mist_fox.webp' },   // 閃避型（遊魂）：血低、每回合出手但攻擊壓低
  ch2_dragon:   { name: '寒潭水蛟', el: 'water', hp: 2200, atk: 1850, def: 33, cd: 2, img: 'assets/mon/ch2_mon_water_dragon.webp' },   // 普通輸出（魔修）
  ch2_icefish:  { name: '冰鱗魚怪', el: 'water', hp: 2860, atk: 1670, def: 150, cd: 3, img: 'assets/mon/ch2_mon_ice_fish.webp' },   // 高防禦（屍傀，防 55→150）
  ch2_icefish_elite: { name: '寒潭精英', el: 'water', hp: 6820, atk: 1850, def: 160, cd: 3, img: 'assets/mon/ch2_mon_ice_fish.webp', boss: true,   // 屍傀王
    heavy: { every: 3, mult: 2.2, name: '冰鱗衝撞' } },
  ch2_soldier:  { name: '殘甲兵', el: 'metal', hp: 2860, atk: 1670, def: 55, cd: 3, img: 'assets/mon/ch2_mon_armor_soldier.webp' },   // 普通輸出（屍傀）
  ch2_horse:    { name: '骨馬', el: 'earth', hp: 1800, atk: 2200, def: 30, cd: 2, img: 'assets/mon/ch2_mon_bone_horse.webp' },   // 高攻低血（魔修）
  ch2_horse_elite: { name: '骨馬統領', el: 'earth', hp: 7150, atk: 2110, def: 44, cd: 2, img: 'assets/mon/ch2_mon_bone_horse.webp', boss: true,   // 魔修護法
    heavy: { every: 3, mult: 2.2, name: '骨蹄踐踏' } },
  ch2_bats:     { name: '礦道蝠群', el: 'wood', hp: 1300, atk: 900, def: 20, cd: 1, img: 'assets/mon/ch2_mon_mine_bats.webp', phases: [{ leech: 0.1 }] },   // 低血、每回合出手（妖化靈狼）
  ch2_guardian: { name: '舊宗門護山石獸', el: 'earth', hp: 4200, atk: 1400, def: 150, cd: 4, img: 'assets/mon/ch2_mon_stone_guardian.webp' },   // 高防高血、出手慢（山精）
  ch2_guardian_elite: { name: '護山石獸統領', el: 'earth', hp: 8000, atk: 1450, def: 160, cd: 4, img: 'assets/mon/ch2_mon_stone_guardian.webp', boss: true,   // 山精首領
    phases: [{ dr: 0.15 }] },
  ch2_puppet:   { name: '傀儡兵', el: 'wood', hp: 2200, atk: 1850, def: 33, cd: 2, img: 'assets/mon/ch2_mon_puppet_soldier.webp',   // 普通輸出（魔修）
    aoe: { every: 4, mult: 1.2, name: '傀絲亂舞' } },
  ch2_puppet_elite: { name: '傀儡精英', el: 'wood', hp: 7150, atk: 2110, def: 44, cd: 2, img: 'assets/mon/ch2_mon_puppet_soldier.webp', boss: true,   // 魔修護法
    heavy: { every: 3, mult: 2.4, name: '絲牽重擊' } },
  // 2-5 小首領：血量＝1-5 狼王 7000 ×1.5、攻擊 ×1.1
  ch2_boss_armor: { name: '殘甲將軍', el: 'metal', hp: 10500, atk: 2290, def: 80, cd: 3, img: 'assets/mon/ch2_boss_armor_general.webp', boss: true,
    heavy: { every: 3, mult: 2.6, name: '斷戟橫掃' },
    phases: [
      { name: '第一相', el: 'metal', cd: 3 },
      { at: 0.5, name: '殘甲重整', dr: 0.25, banner: ['殘甲重整', '甲片重新咬合，減傷兩成五'] },
      { at: 0.25, name: '困獸', cd: 2, atk: 1.25, banner: ['困獸之鬥', '出手加快，攻勢更猛'] },
    ] },
  // 第二章首領：厲蒼（56000／2100）×1.8
  ch2_boss_puppet: { name: '傀儡師', el: 'wood', hp: 100800, atk: 3780, def: 60, cd: 3, img: 'assets/mon/ch2_boss_puppet_master.webp', boss: true,
    heavy: { every: 3, mult: 2.0, name: '絲牽萬象' },
    aoe: { every: 3, mult: 0.6, name: '傀絲橫掃' },
    phases: [
      { name: '第一相', el: 'wood', cd: 3 },
      { at: 0.66, name: '傀儡換身', el: 'metal', cd: 3, dr: 0.2, banner: ['傀儡換身', '絲線纏身，減傷兩成，屬性轉為金'] },
      { at: 0.33, name: '傀儡反噬', el: 'wood', cd: 3, atk: 1.0, leech: 0.2, banner: ['傀儡反噬', '絲線暴走，出手加快，以血養絲'] },
    ] },
};

// ───────── 星級條件（預設，每關可用 stars 覆寫）─────────
// t：clear 通關；turns 在 n 回合內通關；combo 單回合最高 Combo 達 n；hp 通關時隊伍氣血不低於 n（0～1）
// 星星分開累計：某次達成就永久亮起；三顆都亮才能掃蕩
const STAR_DEFAULT = [{ t: 'clear' }, { t: 'turns', n: 10 }, { t: 'combo', n: 5 }];

// ───────── 掃蕩 ─────────
const SWEEP_CFG = {
  needStars: 3,      // 幾星才能掃蕩
  costMult: 1,       // 掃蕩體力＝關卡體力 × 這個倍率
  dailyPerStage: 10, // 每關每日可掃蕩次數（0＝不限）
  batch: 5,          // 「掃蕩 ×N」的 N
};

// ───────── 章節與關卡 ─────────
// waves：每波 1～3 隻（怪物 id），最後一波要有首領（boss: true 的怪，可帶小怪）；k 這關怪物血量與攻擊倍率
// big 地圖上畫成大節點（章節重點關）；cost 進場體力；stone 靈石；expSec 修為（＝當下修煉速度幾秒的修為，跟著境界成長）
// loseRefund 戰敗時退還進場體力的比例（0～1，沒填＝不退；撤退不退）。退還量無條件捨去，最多回到體力上限
// first 首次通關額外獎勵（stone、expSec、items: { 物品 id: 數量 }）
// tip 關卡說明裡多顯示的一行提醒
// bossBgm: true 進到首領波就切首領曲 bgm_pz_boss（循環，換相不重播）；bgm 指定整關曲目（王關 1-10 從進場就是 pz_boss）
// 體力 1123 驗收：1-1～1-4 每關 4／4／5／5 → 3（第一章一輪 60 → 54 點）
// 劇情流程 1124（開局只有主角，1-3／1-6／1-10 首通招募）：k 依「當下人數」重算，見 js/pz-story-cfg.js；1-1、1-2 體力 3 → 2（第一章一輪 52 點）
const PZ_CHAPTERS = [
  { id: 1, name: '第一章・青石山道', bg: ['assets/bg/pz_day.webp', 'assets/bg/pz_dusk.webp', 'assets/bg/pz_night.webp'],
    stages: [
      { id: '1-1', name: '村口狼嚎', cost: 2, k: 0.45, waves: [['lang'], ['lang', 'lang_alpha']], stone: 30, expSec: 60,
        first: { stone: 60, items: { herb_q: 2 } }, stars: [{ t: 'clear' }, { t: 'turns', n: 6 }, { t: 'combo', n: 3 }] },
      { id: '1-2', name: '山徑遊魂', cost: 2, k: 0.36, waves: [['hun', 'hun'], ['hun_elite']], stone: 35, expSec: 70,
        first: { stone: 60, items: { herb_c: 2 } }, stars: [{ t: 'clear' }, { t: 'turns', n: 6 }, { t: 'combo', n: 4 }] },
      { id: '1-3', name: '山精出沒', cost: 3, k: 0.46, waves: [['lang', 'hun'], ['jing_elite']], stone: 40, expSec: 80,
        first: { stone: 80, items: { p_qi: 1 } }, stars: [{ t: 'clear' }, { t: 'turns', n: 7 }, { t: 'hp', n: 0.6 }] },
      { id: '1-4', bossBgm: true, name: '古道夜行', cost: 3, k: 0.28, waves: [['hun', 'hun', 'hun'], ['kui_elite']], stone: 45, expSec: 90,
        first: { stone: 80, items: { herb_q: 3 } } },
      { id: '1-5', big: true, name: '狼王巢穴', cost: 6, k: 0.8, waves: [['lang', 'lang'], ['jing', 'lang'], ['lang_king']], stone: 60, expSec: 120,
        first: { stone: 150, items: { scroll: 3 } } },
      { id: '1-6', name: '魔修伏擊', cost: 6, k: 0.72, waves: [['mo'], ['mo', 'hun'], ['mo_elite']], stone: 55, expSec: 110,
        first: { stone: 100, items: { herb_c: 3 } } },
      { id: '1-7', name: '落霞嶺', cost: 6, k: 1.05, waves: [['kui', 'jing'], ['mo', 'mo'], ['mo', 'kui_elite']], stone: 60, expSec: 120,
        first: { stone: 100, items: { ore: 5 } } },
      { id: '1-8', bossBgm: true, big: true, name: '魔修頭目', cost: 7, k: 1, waves: [['mo', 'hun'], ['mo', 'kui'], ['mo_boss']], stone: 80, expSec: 160,
        first: { stone: 200, items: { p_qi: 2 } } },
      { id: '1-9', bossBgm: true, name: '千年山精', cost: 7, k: 1.12, waves: [['jing', 'jing'], ['kui', 'lang', 'hun'], ['jing_old']], stone: 85, expSec: 170,
        first: { stone: 200, items: { ore: 8 } } },
      { id: '1-10', big: true, bgm: 'pz_boss', name: '血甲妖將', tip: '建議先突破到築基再挑戰', cost: 10, k: 0.48, loseRefund: 0.5, waves: [['mo', 'kui'], ['mo', 'mo', 'jing'], ['xuejia']], stone: 150, expSec: 300,
        first: { stone: 500, items: { p_break: 1, scroll: 5 } }, stars: [{ t: 'clear' }, { t: 'turns', n: 14 }, { t: 'hp', n: 0.3 }] },
    ] },
  // 第二章（1202）：1-10 通關後自動開放（關卡依序解鎖）。cover 章節地圖底圖；hue 地圖節點色相偏移（度）；各關 bg 指定戰鬥背景（沒填用章節 bg）
  // k 由自動玩家（束搜尋、平均 3 Combo）校準 1202：A 第一章畢業隊 2-1 全勝、2-5 約 65%；2-10 要結丹（minLv 6）：結丹完整隊沒道侶約 80%、有道侶全勝、結丹＋狼夜約 90%；2-6～2-10 有紅綾臨時助戰（js/pz-story-cfg.js 的 guest）
  { id: 2, name: '第二章・靈脈深處', cover: 'assets/map/ch2_cover.webp', hue: 200,
    bg: ['assets/bg/bg_ch2_mist.webp', 'assets/bg/bg_ch2_pool.webp', 'assets/bg/bg_ch2_sect.webp'],
    stages: [
      { id: '2-1', name: '霧隱山道', bg: 'assets/bg/bg_ch2_mist.webp', cost: 7, k: 1.6, waves: [['ch2_fox'], ['ch2_fox', 'ch2_fox'], ['ch2_fox', 'ch2_soldier']], stone: 60, expSec: 120,
        first: { stone: 120, items: { herb_c: 3 } } },
      { id: '2-2', name: '寒潭外岸', bg: 'assets/bg/bg_ch2_pool.webp', cost: 7, k: 1.7, waves: [['ch2_dragon'], ['ch2_icefish', 'ch2_dragon'], ['ch2_icefish', 'ch2_icefish', 'ch2_fox']], stone: 65, expSec: 130,
        first: { stone: 130 } },
      { id: '2-3', name: '寒潭深處', bg: 'assets/bg/bg_ch2_pool.webp', cost: 7, k: 1.8, waves: [['ch2_icefish', 'ch2_dragon'], ['ch2_dragon', 'ch2_dragon', 'ch2_icefish'], ['ch2_icefish_elite']], stone: 70, expSec: 140,
        first: { stone: 140, items: { herb_c: 3 } } },
      { id: '2-4', name: '斷橋古道', bg: 'assets/bg/bg_ch2_mist.webp', cost: 8, k: 1.9, waves: [['ch2_soldier', 'ch2_fox'], ['ch2_soldier', 'ch2_horse'], ['ch2_horse', 'ch2_soldier', 'ch2_soldier'], ['ch2_horse_elite']], stone: 80, expSec: 160,
        first: { stone: 160 } },
      { id: '2-5', big: true, bossBgm: true, name: '古戰場入口', tip: '殘甲將軍破甲後減傷，抓時機爆發', bg: 'assets/bg/bg_ch2_battlefield.webp', cost: 8, k: 2.7, waves: [['ch2_soldier', 'ch2_soldier'], ['ch2_horse', 'ch2_soldier'], ['ch2_boss_armor']], stone: 100, expSec: 200,
        first: { stone: 300, items: { scroll: 3 } }, stars: [{ t: 'clear' }, { t: 'turns', n: 14 }, { t: 'hp', n: 0.3 }] },
      { id: '2-6', name: '荒原營地', bg: 'assets/bg/bg_ch2_battlefield.webp', cost: 9, k: 1.9, waves: [['ch2_soldier', 'ch2_horse'], ['ch2_horse', 'ch2_horse'], ['ch2_soldier', 'ch2_horse', 'ch2_puppet']], stone: 90, expSec: 180,
        first: { stone: 200 } },
      { id: '2-7', name: '廢棄靈礦道', bg: 'assets/bg/bg_ch2_mine.webp', cost: 9, k: 2.0, waves: [['ch2_bats'], ['ch2_bats', 'ch2_guardian'], ['ch2_guardian', 'ch2_bats', 'ch2_bats']], stone: 95, expSec: 190,
        first: { stone: 200 } },
      { id: '2-8', name: '礦道深處', bg: 'assets/bg/bg_ch2_mine.webp', cost: 9, k: 1.9, waves: [['ch2_guardian', 'ch2_bats'], ['ch2_puppet', 'ch2_guardian'], ['ch2_puppet', 'ch2_puppet', 'ch2_bats'], ['ch2_guardian_elite']], stone: 105, expSec: 220,
        first: { stone: 220 } },
      { id: '2-9', name: '舊宗門山門', bg: 'assets/bg/bg_ch2_sect.webp', cost: 9, k: 2.0, waves: [['ch2_puppet', 'ch2_puppet'], ['ch2_guardian', 'ch2_puppet', 'ch2_puppet'], ['ch2_puppet_elite']], stone: 115, expSec: 250,
        first: { stone: 250 } },
      { id: '2-10', big: true, bgm: 'pz_boss', name: '舊宗門祭壇', tip: '建議先突破到結丹再挑戰', minLv: 6, bg: 'assets/bg/bg_ch2_sect.webp', cost: 12, k: 0.8, loseRefund: 0.5, waves: [['ch2_puppet', 'ch2_guardian'], ['ch2_puppet', 'ch2_puppet', 'ch2_guardian'], ['ch2_boss_puppet']], stone: 170, expSec: 330,
        first: { stone: 800, items: { p_break: 1, scroll: 8 } }, stars: [{ t: 'clear' }, { t: 'turns', n: 14 }, { t: 'hp', n: 0.3 }] },
    ] },
];
