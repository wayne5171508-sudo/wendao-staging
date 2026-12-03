'use strict';
// ════════════════════════════════════════════
//  每日登入獎勵（轉珠地圖左下「簽到」）：所有可調數值都在這裡，邏輯在 js/stage.js 的 Stage.daily*
//  換日以台北時間為準（UTC+8，台灣沒有日光節約），不看手機時區；斷簽從第 1 天重算
// ════════════════════════════════════════════
const DAILY_CFG = {
  ticket: 1,             // 每天送仙緣券張數
  cycle: 7,              // 連續天數一輪幾天：第 7、14、21…天加送 bonus
  bonus: { stone: 300 }, // 每輪最後一天加送的靈石
  tzOffsetH: 8,          // 換日時區：台北 UTC+8
};

// ════════════════════════════════════════════
//  每日任務（洞府「日課」）：數值在這裡，邏輯在 js/daily.js；換日沿用上面的 tzOffsetH（台北 0 點）
//  ev＝js/daily.js 掛 hook 時記的事件名；need＝要達成幾次；act＝活躍度；ico＝assets/ui/<ico>.webp（沒圖退回文字圓球）
// ════════════════════════════════════════════
const DAILY_TASK_CFG = {
  tasks: [
    { id: 'login',  name: '洞府請安', desc: '今日登入',               ev: 'login',  need: 1, stone: 500, act: 10, ico: 'daily_login' },
    { id: 'battle', name: '歷練三場', desc: '戰鬥、轉珠或掃蕩', ev: 'battle', need: 3, stone: 800, act: 20, ico: 'daily_stage' },
    { id: 'mine',   name: '靈石礦脈', desc: '礦脈破關 1 次',           ev: 'mine',   need: 1, stone: 600, act: 20, ico: 'daily_mine' },
    { id: 'summon', name: '仙緣召喚', desc: '任一召喚 1 次',           ev: 'summon', need: 1, stone: 500, act: 15, ico: 'daily_summon' },
    { id: 'cult',   name: '修為精進', desc: '突破、聚氣丹或功法精進', ev: 'cult',   need: 1, stone: 500, act: 15, ico: 'daily_cultivate' },
    { id: 'forge',  name: '煉器有成', desc: '煉器或兵器強化成功',  ev: 'forge',  need: 1, stone: 600, act: 20, ico: 'daily_forge' },
  ],
  // 活躍度寶箱（ico 同上規則）：ticket＝仙緣券（1 張＝單抽 1 次，值 160 靈石）、fang＝放送券
  boxes: [
    { at: 40,  stone: 1000, ico: 'daily_chest_1' },
    { at: 70,  ticket: 1, ico: 'daily_chest_2' },
    { at: 100, stone: 2000, fang: 1, core: 10, ico: 'daily_chest_3' },   // core＝靈核（卡片升級，js/card-cfg.js）
  ],
};
