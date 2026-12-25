'use strict';
// ════════════════════════════════════════════
//  卡片升級（抽卡角色的等級、突破、技能等級）：所有可調數值都在這一個檔案，邏輯在 js/card.js
//  數值＝1 星基礎值 × 星倍率（roster-cfg 的 PZ_STAR）× 等級倍率 × 突破倍率；套用在 Roster.fromChar
//  存檔：S.d.pz.ro.own[id] 的 lv 等級、bk 突破次數、sl 主動技等級、ll 隊長技等級；靈核在 S.d.inv.core
//  主角、道侶不吃這套（主角有境界）；道侶看到的快照只有星數，不含等級（heroes 規則不動）
// ════════════════════════════════════════════
const CARD_CFG = {
  // 等級上限依星數：1 星 30、2 星 40、3 星 50、4 星以上 60（R 最高 3 星＝Lv 50）
  cap: [0, 30, 40, 50, 60, 60],
  // 每升 1 級的加成（線性）：攻擊、氣血 +1.5%，回復 +1%
  grow: { atk: 0.015, hp: 0.015, rcv: 0.010 },
  // 升級 Lv n → n+1：靈石 stone × n；n 大於 coreFrom 時另要靈核 ceil(n × core)
  lv: { stone: 100, coreFrom: 30, core: 0.25 },
  // 突破：Lv 10、20…50 時各一次，沒突破就不能再升；每次攻血回 +3%
  bk: { every: 10, step: 0.03, cost: [
    { stone: 3000, core: 10 }, { stone: 6000, core: 25 }, { stone: 12000, core: 50 }, { stone: 24000, core: 100 }, { stone: 48000, core: 200 },
  ] },
  // 技能等級 1～5（所有抽卡角色通用，沒有星數或等級門檻）
  //   主動技：傷害型（nuke）倍率每級 ×(1 + nuke)；Lv 3、Lv 5 各減 1 回合冷卻，最低 cdMin（原本就低於 cdMin 的不動）
  //   隊長技：只放大加成段（例：×1.6 的 0.6），每級 ×lead；轉珠秒數、Combo 傷害加成、回血、減傷同樣放大；Combo +1、倒數 +1 這類整數不變
  sk: { max: 5, nuke: 0.04, cdAt: [3, 5], cdMin: 3, lead: 1.03, cost: [
    { stone: 3000, core: 5 }, { stone: 6000, core: 10 }, { stone: 12000, core: 20 }, { stone: 24000, core: 40 },
  ] },
  // 靈核來源：日課寶箱（daily-cfg 的 boxes[].core）、礦脈每次破關（不吃放送）、星塵兌換
  core: { mine: 3, dust: 5 },
};
