'use strict';
// ════════════════════════════════════════════
//  AudioManager（Web Audio API）
//  ・兩條音量匯流：BGM、SFX，各自可調，設定存在 localStorage（wendao_audio）
//  ・BGM：洞府、戰鬥、精英／頭目、抽卡、雷劫；切換交叉淡入淡出約 1 秒，同時只播一首
//    長曲用 <audio> 串流（解碼成 PCM 一首就要幾十 MB），先 fetch 成 blob（離線由 service worker 提供）
//    抽卡沒有音檔，用原本的古琴竹笛即時合成；任何音檔載入失敗也退回合成，不影響遊戲
//  ・SFX：短音效預先解碼；同一音效最多同時 4 個；沒有素材的音效用即時合成
//  ・第一次點擊畫面才啟動；切到背景或鎖屏時暫停
// ════════════════════════════════════════════

const AUDIO_KEY = 'staging_wendao_audio';
const BGM_SRC = { home: 'assets/audio/bgm_home.mp3', battle: 'assets/audio/bgm_battle.mp3', boss: 'assets/audio/bgm_boss.mp3', gacha: 'assets/audio/bgm_gacha.mp3', trib: 'assets/audio/bgm_trib.mp3', tribIntro: 'assets/audio/bgm_trib_intro.mp3', pz_battle: 'assets/audio/bgm_pz_battle.mp3', pz_boss: 'assets/audio/bgm_pz_boss.mp3', pz_mine: 'assets/audio/bgm_mine.mp3', dual: 'assets/audio/bgm_dual.mp3' };   // 1129：轉珠首領改 bgm_pz_boss（王關全程、所有首領換相）；礦脈 bgm_mine
// 短音效：assets/audio/sfx_<key>.mp3
const SFX_SRC = { slash: 'slash', crit: 'crit', hurt: 'hurt', cast: 'cast', thunder: 'thunder', gather: 'gather', divine: 'divine', meditate: 'meditate',
  reveal_fan: 'reveal_fan', reveal_ling: 'reveal_ling', reveal_xuan: 'reveal_xuan', reveal_xian: 'reveal_xian', reveal_shen: 'reveal_shen' };
// 揭曉音效依品階：凡、靈、玄、仙、神
const REVEAL_SFX = ['reveal_fan', 'reveal_ling', 'reveal_xuan', 'reveal_xian', 'reveal_shen'];
// 舊的場景名稱對應到 BGM
const MOOD_BGM = { title: 'home', village: 'home', sect: 'home', wild: 'home', dungeon: 'battle', battle: 'battle', boss: 'boss', gacha: 'gacha', trib: 'trib', dual: 'dual' };
// 遊戲內音效名稱 → 素材（含音量、音高隨機）；沒有列在這裡的只用合成
const SFX_MAP = { swing1: ['slash', 0.8, 0.06], swing2: ['slash', 0.8, 0.06], swing3: ['slash', 0.9, 0.04], hitHeavy: ['crit', 0.9, 0.04], hurt: ['hurt', 0.9, 0.05], thunder: ['thunder', 0.85, 0.04], cast: ['cast', 0.7, 0.03], gather: ['gather', 0.8, 0], divine: ['divine', 1, 0], meditate: ['meditate', 0.3, 0] };
// 個別 BGM 音量（相對其他曲，1＝原音量）：轉珠戰鬥曲偏大聲，壓到 45%
const BGM_VOL = { pz_battle: 0.45, pz_boss: 0.30, pz_mine: 0.27, dual: 0.44 };   // 雙修曲 -16.2 LUFS（50 秒循環版）；1129 實測：轉珠戰鬥曲 -16.3、首領曲 -12.9、礦脈曲 -12.0 LUFS，依響度差壓到與戰鬥曲同樣大聲   // 首領曲響度已對齊轉珠戰鬥曲（-16 LUFS），用同樣倍率
// 個別 BGM 淡入秒數（沒列的用 FADE）；首領曲進場 0.5 秒淡入
const BGM_FADE_IN = { pz_boss: 0.5 };
// 轉珠音效音量表（相對值，之後只改這裡）：master＝整體倍率，其餘為各音效倍率；
// 消除音量隨 Combo 遞增：每多 1 Combo +clearStep，最多 clearMax 倍
const PZ_SFX_VOL = { master: 2.5, pz_pick: 1, pz_drag: 0.8, pz_land: 1, pz_heal: 1, sk_open: 1,
  pz_combo_hi: 1, stage_select: 1, stage_start: 1, stage_next_walk: 1, stage_next_door: 1,
  pz_win: 1, pz_lose: 1, pz_leech: 1, monster_death: 1, mine_stone: 1, mine_rockfall: 1, break_ok: 1, break_fail: 1, daily_get: 1, reward_get: 1, fang_on: 1,
  gacha_ten: 1, gacha_sr: 1, shentong_get: 1, star_up: 1, ui_error: 1, page: 1,
  equip: 1, buy: 1, enhance_ok: 1, craft_fail: 1, alch_fire: 1, forge_start: 1, forge_ok: 1, story_gong: 1, qi: 1, enemy_charge: 1,
  atk_wood: 1, atk_water: 1, atk_fire: 1, atk_light: 1, atk_dark: 1, gacha_draw: 1, gacha_ssr_pre: 1, gacha_ssr: 1, pz_clear: 1, pz_cast: 1.1, pz_hit: 1, pz_hurt: 1.1, pz_five: 1.3, clearStep: 0.06, clearMax: 1.5 };
// 轉珠音檔（之後只改這裡）：assets/audio/<file>_<n>.mp3（n 從 1 起）或 <file>.mp3；只載入 js/asset-list.js 有列的檔（缺檔不請求、不 404），一個都沒有就用合成音
//   檔名開頭 pz_／atk_／fx_／sk_ 第一次點畫面就載；gacha_ 進轉珠地圖才載（Audio2.loadLazy）
//   random：每次隨機播一個；combo：每 perFile 個 Combo 換高一階的檔（2 檔時 1～2→第 1 檔、3～4→第 2 檔），超出最高那檔的範圍後每多 1 Combo 音高 +rateStep，最高 maxRate 倍
//   vol：音檔基準音量（再乘上 PZ_SFX_VOL；master 2.5 是給偏小聲的合成音調的）；jitter：音高隨機 ±（0.05＝0.95～1.05 倍）
//   minGap：同一音效最短間隔（秒），太密的直接略過；max：同時最多幾個（1＝新的蓋掉舊的，不疊音）
const PZ_SFX_FILES = {
  pz_drag: { file: 'pz_drag', pick: 'random', vol: 0.86, jitter: 0.05, minGap: 0.045, max: 1 },   // 換珠與拖曳經過每一格；放開即停。音檔是 60ms 短點擊，vol 0.86＝有聲段 RMS 對齊 pz_hit_1，尖峰交給音效軟削波
  pz_land: { file: 'pz_hit', pick: 'random', vol: 0.4, max: 1 },   // 放開後珠子落定；事件名不用 pz_hit（那是打到怪物的音效）
  pz_clear: { file: 'pz_cast', pick: 'combo', vol: 0.4, perFile: 1, rateStep: 0.06, maxRate: 1.5 },   // 只有 1 檔：每多 1 Combo 音高 +rateStep，最高 maxRate 倍
  pz_combo_hi: { file: 'pz_combo_hi', vol: 0.4, at: 8 },   // 高連擊：Combo 達到 at 時疊在消除音上（每回合一次）
  stage_select: { files: ['stage_enter_1', 'stage_enter_2'], pick: 'random', vol: 0.4 },   // 地圖選關、打開關卡詳情：1、2 隨機一個
  stage_start: { file: 'stage_enter_3', vol: 0.4 },   // 按「開始挑戰」、戰鬥畫面載入、第一波開始前播一次（不在隨機池）
  stage_next_walk: { file: 'stage_next_walk', vol: 0.4 },   // 同一關換波（1→2、2→3 含首領波）：先走路
  stage_next_door: { file: 'stage_next_door', vol: 0.4 },   //   走路播完立刻接開門，開門播完才出下一波
  pz_five: { file: 'pz_five', vol: 0.4 },          // 5 連珠（取代消除音）
  pz_heal: { file: 'fx_heal', vol: 0.4 },          // 回血
  pz_hurt: { file: 'fx_enemy_atk', vol: 0.4 },     // 敵人攻擊
  pz_cast: { file: 'sk_open', pick: 'random', vol: 0.4 },   // 確認開技能
  atk_wood: { file: 'atk_wood', vol: 0.4 }, atk_water: { file: 'atk_water', vol: 0.4 }, atk_fire: { file: 'atk_fire', vol: 0.4 },
  atk_light: { file: 'atk_light', vol: 0.4 }, atk_dark: { file: 'atk_dark', vol: 0.4 },
  gacha_draw: { file: 'gacha_draw', vol: 0.4 }, gacha_ssr_pre: { file: 'gacha_ssr_pre', vol: 0.4 }, gacha_ssr: { file: 'gacha_ssr', vol: 0.4 },
  // 1129 音效（vol 依實測響度對齊 -17.7 LUFS 的轉場音：0.4 ×10^((−17.7 − 該檔 LUFS) ÷ 20)；命中類每回合響多次再壓低）
  pz_hit: { file: 'pz_hit_foe', vol: 0.11, minGap: 0.08, max: 1 },   // 攻擊命中敵人（事件名沿用 pz_hit）
  mine_stone: { file: 'mine_stone', vol: 0.18, minGap: 0.08, max: 1 },   // 礦脈命中礦石怪（取代 pz_hit）
  monster_death: { file: 'monster_death', vol: 0.44, max: 2 },       // 怪物倒下
  pz_leech: { file: 'pz_leech', vol: 0.32, max: 1 },                 // 吸血（隊伍吸血、首領吸血）
  mine_rockfall: { file: 'mine_rockfall', vol: 0.31, max: 1 },       // 礦脈首領大招「礦石崩落」（取代該次 pz_hurt）
  pz_win: { file: 'pz_win', vol: 0.28, max: 1 }, pz_lose: { file: 'pz_lose', vol: 0.26, max: 1 },   // 轉珠通關／失敗（含礦脈）
  break_ok: { file: 'break_ok', vol: 0.24, max: 1 }, break_fail: { file: 'break_fail', vol: 0.3, max: 1 },   // 突破成功／失敗
  daily_get: { file: 'daily_get', vol: 0.58, max: 1 },              // 簽到領取（原檔 -40.6 LUFS：檔案已 +26dB 加限幅補到 -21.0 LUFS，峰值 -0.8 dBTP，其餘用 vol 補）
  reward_get: { file: 'reward_get', vol: 0.5, max: 1 },             // 獎勵入帳：掃蕩完成、星塵兌換、章節完成、招募
  fang_on: { file: 'fang_on', vol: 0.28, max: 1 },                  // 放送開始：首通放送觸發、使用放送券
  gacha_ten: { file: 'gacha_ten', vol: 0.16, max: 1 }, gacha_sr: { file: 'gacha_sr', vol: 0.25, max: 2 },   // 十連開抽／翻出 SR
  shentong_get: { file: 'shentong_get', vol: 0.22, max: 1 }, star_up: { file: 'star_up', vol: 0.28, max: 1 },   // 神通領悟／角色升星
  ui_error: { file: 'ui_error', vol: 0.38, minGap: 0.3, max: 1 },   // 錯誤提示：體力、靈石、次數不足
  page: { file: 'ui_tap', vol: 0.6, minGap: 0.06, max: 1 },         // 點擊、翻頁（取代合成 page 的 10 處）
  // 1129 第二批（取代合成 pickup／up／fail／craft／gong／qi／array；vol 同上公式，用裁切後實測響度）
  equip: { file: 'equip', vol: 0.63, max: 1 },         // 換主手、裝備法器、佩法寶（原檔太小聲：檔案已 +14dB 加限幅）
  buy: { file: 'buy', vol: 0.27, max: 1 },             // 商店購買、贈禮、更名、劇情得劍
  enhance_ok: { file: 'enhance_ok', vol: 0.67, max: 1 },            // 煉丹成功、強化成功、功法精進
  craft_fail: { file: 'craft_fail', vol: 0.25, max: 1 },            // 煉丹炸爐、煉器失敗、強化失敗
  alch_fire: { file: 'alch_fire', vol: 0.54, max: 1 },              // 煉丹開爐
  forge_start: { file: 'forge_start', vol: 0.20, max: 1 },          // 煉器開始（從原檔 1.5 秒起剪 1.5 秒，含打擊聲；-4dB 防削波）
  forge_ok: { file: 'forge_ok', vol: 0.28, max: 1 },                // 煉器成功、法寶突破
  story_gong: { file: 'story_gong', vol: 0.14, max: 1 },            // 章節卡、測靈根、靈根確認（檔案已 -4dB 防削波）
  qi: { file: 'qi', vol: 0.30, max: 1 },                            // 4 秒、尾淡出 0.5 秒；服修為丹、道侶閉關、劇情靈氣（事件名沿用合成 qi，5 處自動換檔）
  enemy_charge: { file: 'enemy_charge', vol: 0.24, max: 1 },        // 放置敵人蓄力、雷劫落雷預警
};
// 隊員攻擊音：遊戲屬性 → 音檔（遊戲沒有光、闇：金→光、土→闇；改這裡就好）
//   metalLayer：攻擊起音疊一個 0.1 秒內的合成金屬敲擊，音量為主音的 metalVol 倍；主音檔缺時不疊
// 換波走路聲尾端疊一個合成破風聲（whoosh）：開關、音量（相對走路聲）、長度（秒）
const NEXT_SFX = { whoosh: true, whooshVol: 0.2, whooshLen: 0.25 };
const ATK_SFX = { map: { wood: 'atk_wood', water: 'atk_water', fire: 'atk_fire', metal: 'atk_light', earth: 'atk_dark' }, metalLayer: true, metalVol: 0.3 };
const FADE = 0.7, FADE_IN_DELAY = 0.4, SFX_MAX = 4, MEDITATE_VOL = 0.16;   // 先淡出、0.4 秒後再淡入：總長約 1.1 秒，兩首只重疊約 0.3 秒

const Audio2 = {
  ctx: null, bgmBus: null, sfxBus: null, synthOut: null, verb: null,
  set: { bgm: 0.5, sfx: 0.8, mute: false },   // 1129：BGM 預設 0.7 → 0.5（只影響沒拉過音量的玩家，見 loadSet）
  mood: 'title', cur: null, want: 'home', tracks: {}, buffers: {}, active: {}, loops: {}, nextT: 0, beat: 0, drone: null,
  get musOn() { return !this.set.mute && this.set.bgm > 0; },
  get sfxOn() { return !this.set.mute && this.set.sfx > 0; },

  loadSet() { try { const s = JSON.parse(localStorage.getItem(AUDIO_KEY) || '{}'); if (!s.bgmUser) delete s.bgm; Object.assign(this.set, s); } catch (e) {} },   // 沒手動拉過 BGM（bgmUser）就用新預設
  saveSet() { try { localStorage.setItem(AUDIO_KEY, JSON.stringify(this.set)); } catch (e) {} },
  applyVol() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, m = this.set.mute ? 0 : 1;
    this.bgmBus.gain.setTargetAtTime(m * this.set.bgm * 0.8, t, 0.08);
    this.sfxBus.gain.setTargetAtTime(m * this.set.sfx * 0.9, t, 0.05);
    document.querySelectorAll('#btnMute').forEach((b) => { b.textContent = this.set.mute ? '靜' : '聲'; b.classList.toggle('off', this.set.mute); });
  },
  setVol(kind, v) { this.set[kind] = U.clamp(v, 0, 1); if (kind === 'bgm') this.set.bgmUser = true; this.saveSet(); this.applyVol(); },
  toggleMute() { this.set.mute = !this.set.mute; this.saveSet(); this.unlock(); this.applyVol(); },

  // 第一次點擊畫面時呼叫（瀏覽器自動播放限制）
  unlock() {
    // iPhone：音訊工作階段設成 ambient＝跟著實體靜音鍵、不打斷其他 App 的音樂（Safari 16.4+ 才有 navigator.audioSession；不支援就略過）
    if (!this._sess) { this._sess = true; try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {} }
    // iOS：切背景、鎖屏、來電後是 suspended 或 interrupted，而且只有 touchend／click 當下 resume 才有效；
    //   背景音樂 <audio> 在部分 iOS 不經過 AudioContext，所以會出現「只有背景音樂、音效全無」。每次點擊都檢查並喚醒，順便播一個無聲緩衝完成解鎖
    if (this.ctx) { if (this.ctx.state !== 'running' && !document.hidden) { this.ctx.resume().catch(() => {}); this.kick(); } return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    this.bgmBus = c.createGain(); this.bgmBus.connect(c.destination);
    // 音效最後過一個限幅器：多個音效疊在一起（5 連珠＋消除、抽卡演出）也不會削波爆音
    //   軟削波：0.8 以下完全線性（一般音效不受影響），超過的部分用 tanh 柔和壓到 1 以內；不像壓縮器會自動補增益
    //   WaveShaper 只吃 -1～1 的輸入，所以先乘 0.5（可處理到 ±2 的訊號），曲線用 2u 畫回原比例
    this.sfxBus = c.createGain(); const half = c.createGain(), lim = (this.sfxLim = c.createWaveShaper()), N = 4096, cv = new Float32Array(N), K = 0.8;
    for (let i = 0; i < N; i++) { const x = ((i / (N - 1)) * 2 - 1) * 2, a = Math.abs(x); cv[i] = Math.sign(x) * (a <= K ? a : K + (1 - K) * Math.tanh((a - K) / (1 - K))); }
    half.gain.value = 0.5; lim.curve = cv; lim.oversample = 'none';
    this.sfxBus.connect(half); half.connect(lim); lim.connect(c.destination);
    // 合成配樂（抽卡 BGM）當成一條 BGM 軌
    this.synthOut = c.createGain(); this.synthOut.gain.value = 0; this.synthOut.connect(this.bgmBus);
    this.verb = c.createConvolver();
    const len = c.sampleRate * 3.8, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb.buffer = ir;
    const wet = c.createGain(); wet.gain.value = 0.55; this.verb.connect(wet); wet.connect(this.synthOut);
    this.tracks.synth = { gain: this.synthOut, synth: true };   // 任何 BGM 檔缺少時的備援
    // iOS：在使用者點擊當下先建立 <audio>，之後換 src 播放才不會被擋
    for (const k of Object.keys(BGM_SRC)) this.makeTrack(k);
    this.applyVol();
    this.startMusic();
    this.preloadSfx();
    const w = this.want; this.cur = null; this.bgm(w);
    if (typeof Stage !== 'undefined' && Stage.mapOn) this.loadTrack('pz_boss');   // 音訊解鎖前就已在轉珠地圖：解鎖當下補預載首領曲
  },
  kick() { try { const s = this.ctx.createBufferSource(); s.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate); s.connect(this.ctx.destination); s.start(); } catch (e) {} },
  makeTrack(key) {
    const el = new Audio(); el.preload = 'auto'; el.loop = key !== 'tribIntro'; el.crossOrigin = 'anonymous';
    const tr = { key, el, gain: this.ctx.createGain(), ready: null, vol: BGM_VOL[key] ?? 1 };
    tr.gain.gain.value = 0;
    try { this.ctx.createMediaElementSource(el).connect(tr.gain); } catch (e) { tr.broken = true; }
    tr.gain.connect(this.bgmBus);
    this.tracks[key] = tr;
  },
  // 載入 BGM：fetch 成 blob（service worker 可離線提供），失敗回傳 false
  loadTrack(key) {
    const tr = this.tracks[key];
    if (!tr || tr.synth) return Promise.resolve(true);
    if (!tr.ready) tr.ready = fetch(BGM_SRC[key]).then((r) => { if (!r.ok) throw 0; return r.blob(); }).then((b) => { tr.el.src = URL.createObjectURL(b); return !tr.broken; })
      .catch(() => { console.warn(`[音效] 找不到 BGM：${BGM_SRC[key]}，改用合成配樂`); return false; });
    return tr.ready;
  },
  sfxState: {},   // 每個音效：loading／ok／missing
  preloadSfx() {
    const load = (k, url) => {
      this.sfxState[k] = 'loading';
      fetch(url).then((r) => { if (!r.ok) throw 0; return r.arrayBuffer(); })
        .then((ab) => new Promise((res, rej) => this.ctx.decodeAudioData(ab, res, rej))).then((buf) => { this.buffers[k] = buf; this.sfxState[k] = 'ok'; })
        .catch(() => { this.sfxState[k] = 'missing'; console.warn(`[音效] 找不到或無法解碼：${url}`); });
    };
    for (const k of Object.keys(SFX_SRC)) load(k, `assets/audio/sfx_${k}.mp3`);
    this._load = load; this.loadList(/^(?:(pz|atk|fx|sk|stage|break|daily|fang|mine|monster|reward|shentong|star|ui|alch|craft|enemy|enhance|forge|story)_|(buy|equip|qi)$)/);
    if (this.lazyWant) this.loadLazy();
  },
  // 轉珠音檔只載清單裡有的：pz_drag_1.mp3 → buffers.pz_drag_1、atk_wood.mp3 → buffers.atk_wood
  loadList(re) { (typeof ASSET_LIST !== 'undefined' ? ASSET_LIST : []).forEach((s) => { const m = /^assets\/audio\/(\w+)\.mp3$/.exec(s); if (m && re.test(m[1]) && !this.sfxState[m[1]]) this._load(m[1], s); }); },
  // 抽卡音效進轉珠地圖才載；音效還沒啟動就記著，啟動時一起載
  loadLazy() { if (!this._load) { this.lazyWant = true; return; } this.loadList(/^gacha_/); },
  has(name) { return !!this.pzPick(name); },
  // 轉珠音檔：依 PZ_SFX_FILES 選檔與音高；沒有已載入的檔回傳 null（改用合成音）
  pzPick(name, combo) {
    const pf = PZ_SFX_FILES[name]; if (!pf) return null;
    const vs = pf.files ? pf.files.filter((k) => this.buffers[k]) : Object.keys(this.buffers).filter((k) => k === pf.file || (k.startsWith(pf.file + '_') && /^\d+$/.test(k.slice(pf.file.length + 1)))).sort((a, b) => (+a.split('_').pop() || 0) - (+b.split('_').pop() || 0));
    if (!vs.length) return null;
    if (pf.pick !== 'combo') return { key: vs[Math.floor(Math.random() * vs.length)], rate: 1, pf };
    const lv = Math.max(0, (combo || 1) - 1), i = Math.min(vs.length - 1, Math.floor(lv / pf.perFile));
    const over = i === vs.length - 1 ? Math.max(0, lv - (i + 1) * pf.perFile + 1) : 0;   // 只有最高那檔、超出它自己那段 Combo 後才往上調音高
    return { key: vs[i], rate: Math.min(pf.maxRate, 1 + over * pf.rateStep), pf };
  },
  // 揭曉音效：該品階檔案缺少時退回上一階（往下找），全部沒有才用合成；不報錯、不中斷演出
  reveal(tier) {
    if (!this.ctx) return;
    for (let t = tier; t >= 0; t--) {
      const k = REVEAL_SFX[t];
      if (this.buffers[k]) {
        if (t !== tier) this.warnOnce(`reveal${tier}`, `[音效] 缺少 sfx_${REVEAL_SFX[tier]}.mp3，改用 sfx_${k}.mp3`);
        return this.playBuf(k, t >= 4 ? 1 : 0.85, 0);
      }
    }
    this.warnOnce(`reveal${tier}`, `[音效] 揭曉音效都尚未載入或缺少，改用合成音（品階 ${tier}）`);
    this.synth(tier >= 4 ? 'divine' : 'reveal' + tier);
  },
  warned: {},
  warnOnce(key, msg) { if (this.warned[key]) return; this.warned[key] = true; console.warn(msg); },

  // ───────── BGM ─────────
  setMood(m) {
    this.mood = m;
    if (this.drone) this.retuneDrone();
    if (typeof Puzzle !== 'undefined' && Puzzle.on) return;   // 轉珠開著時只記場景，關閉時再照 mood 切回
    this.bgm(MOOD_BGM[m] || 'home');
  },
  async bgm(key) {
    this.want = key;
    if (!this.ctx || this.cur === key) return;
    const prev = this.cur; this.cur = key;
    const t = this.ctx.currentTime;
    // 先淡出其他所有軌
    for (const [k, tr] of Object.entries(this.tracks)) if (k !== key && !(key === 'trib' && k === 'tribIntro')) this.fadeOut(tr);
    if (key === 'trib') return this.playTrib();
    const ok = await this.loadTrack(key);
    if (this.cur !== key) return;
    if (!ok) { this.cur = 'synth'; this.fadeIn(this.tracks.synth); return; }   // 音檔失敗：改播合成配樂
    this.fadeIn(this.tracks[key]);
  },
  fadeIn(tr) {
    const t = this.ctx.currentTime, g = tr.gain.gain, from = g.value, delay = from > 0.05 ? 0 : FADE_IN_DELAY;
    g.cancelScheduledValues(t); g.setValueAtTime(from, t); g.setValueAtTime(from, t + delay); g.linearRampToValueAtTime(tr.vol ?? 1, t + delay + (BGM_FADE_IN[tr.key] ?? FADE));
    clearTimeout(tr.stopT);
    if (tr.el && tr.el.paused && !document.hidden) tr.el.play().catch(() => {});
  },
  fadeOut(tr) {
    if (!tr) return;
    const t = this.ctx.currentTime;
    tr.gain.gain.cancelScheduledValues(t); tr.gain.gain.setValueAtTime(tr.gain.gain.value, t); tr.gain.gain.linearRampToValueAtTime(0, t + FADE);
    if (tr.el) {
      clearTimeout(tr.stopT);
      if (tr.broken) tr.el.pause();   // 音量節點控制不到（部分 iOS）：直接停，不讓舊曲全音量多響
      else tr.stopT = setTimeout(() => tr.el.pause(), FADE * 1000 + 80);
    }
  },
  // 保險：不是目前曲目的音軌，音量到 0 就一定暫停（避免任何情況下兩首同時在播）
  guard() {
    if (!this.ctx) return;
    for (const [k, tr] of Object.entries(this.tracks)) {
      if (!tr.el || tr.el.paused) continue;
      const mine = k === this.cur || (this.cur === 'trib' && k === 'tribIntro');
      if (!mine && tr.gain.gain.value < 0.03) tr.el.pause();
    }
  },
  // 雷劫：先播開場（17 秒），接著交叉淡入雷劫主曲循環
  async playTrib() {
    const intro = this.tracks.tribIntro, main = this.tracks.trib;
    const [a, b] = await Promise.all([this.loadTrack('tribIntro'), this.loadTrack('trib')]);
    if (this.cur !== 'trib') return;
    if (!a && !b) { this.fadeIn(this.tracks.synth); return; }
    if (!a) { this.fadeIn(main); return; }
    intro.el.currentTime = 0; this.fadeIn(intro);
    clearTimeout(this.tribT);
    this.tribT = setTimeout(() => { if (this.cur !== 'trib') return; this.fadeOut(intro); if (b) { main.el.currentTime = 0; this.fadeIn(main); } }, Math.max(1000, ((intro.el.duration || 17) - FADE) * 1000));
  },
  // 結果揭曉：目前音樂漸弱，過一會兒再回來
  duck(level = 0.2, hold = 1.6) {
    const tr = this.tracks[this.cur]; if (!tr || !this.ctx) return;
    const g = tr.gain.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); const v = tr.vol ?? 1;   // 依該曲 BGM_VOL 縮放並回復，否則壓過音量的曲子會被拉回 1
    g.linearRampToValueAtTime(level * v, t + 0.25); g.setValueAtTime(level * v, t + hold); g.linearRampToValueAtTime(v, t + hold + 1.2);
  },

  // ───────── SFX ─────────
  // 有素材播素材，否則用合成；同一音效最多同時 SFX_MAX 個，超過就停掉最舊的
  play(name, opt = {}) {
    if (!this.ctx) return;
    const m = SFX_MAP[name], V = PZ_SFX_VOL;
    const pv = name in V ? V.master * V[name] * (name === 'pz_clear' ? Math.min(V.clearMax, 1 + ((opt.combo || 1) - 1) * V.clearStep) : 1) : 1;
    const pf = PZ_SFX_FILES[name], now = this.ctx.currentTime;
    if (pf && pf.minGap) { if (now - (this.lastAt[name] ?? -9) < pf.minGap) return; this.lastAt[name] = now; }
    const pz = this.pzPick(name, opt.combo);
    if (pz) {
      const vol = pz.pf.vol * (opt.vol ?? 1) * pv, rec = this.playBuf(pz.key, vol, pz.pf.jitter || 0, pz.rate, pz.pf.max, opt.when);
      if (opt.metal && ATK_SFX.metalLayer) { this.sfxMul = vol * ATK_SFX.metalVol; this.synth('metal', { when: opt.when }); this.sfxMul = 1; }
      return rec;
    }
    if (!m || !this.buffers[m[0]]) { this.sfxMul = pv; this.synth(name, opt); this.sfxMul = 1; return; }   // 合成音也套同一張音量表
    this.playBuf(m[0], m[1] * (opt.vol ?? 1) * pv, m[2]);
  },
  lastAt: {},
  playBuf(key, vol, jitter, rate = 1, max = SFX_MAX, when = 0) {
    const buf = this.buffers[key]; if (!buf) return;
    const list = (this.active[key] = (this.active[key] || []).filter((s) => !s.done));
    while (list.length >= max) this.sfxFadeOut(list.shift());
    const src = this.ctx.createBufferSource(), g = this.ctx.createGain();
    src.buffer = buf; src.playbackRate.value = rate + (jitter ? U.rand(-jitter, jitter) : 0); g.gain.value = vol;
    src.connect(g); g.connect(this.sfxBus); src.start(when);
    const rec = { src, g, done: false, dur: buf.duration / src.playbackRate.value }; src.onended = () => (rec.done = true); list.push(rec);
    return rec;
  },
  // 換波：走路聲→開門聲無縫接上，走路聲尾端疊破風聲；回傳 { walk, door } 秒數（缺走路聲回傳 null＝照原本直接換波）
  walkDoor() {
    if (!this.ctx || !this.has('stage_next_walk')) return null;
    const t0 = this.ctx.currentTime + 0.03, w = this.play('stage_next_walk', { when: t0 }).dur;
    const d = this.has('stage_next_door') ? this.play('stage_next_door', { when: t0 + w }).dur : 0;
    if (NEXT_SFX.whoosh) { this.sfxMul = PZ_SFX_FILES.stage_next_walk.vol * PZ_SFX_VOL.master * NEXT_SFX.whooshVol; this.synth('whoosh', { when: t0 + w - NEXT_SFX.whooshLen }); this.sfxMul = 1; }
    return { walk: w + 0.03, door: d };
  },
  // 依序接著播（SSR 前奏→神卡）：第二段排在第一段結束的那一刻，不留空白；回傳全部有檔時第一段的長度（秒），缺任一檔回傳 null
  chain(a, b) {
    if (!this.ctx || !this.has(a) || !this.has(b)) return null;
    const t0 = this.ctx.currentTime + 0.03, r = this.play(a, { when: t0 });
    this.play(b, { when: t0 + r.dur }); return r.dur + 0.03;
  },
  // 音效用（不可叫 fadeOut：那是背景音樂淡出，同名會蓋掉它，舊曲就停不下來）
  sfxFadeOut(s, tc = 0.008) { try { s.g.gain.setTargetAtTime(0, this.ctx.currentTime, tc); s.src.stop(this.ctx.currentTime + tc * 5); } catch (e) {} s.done = true; },
  // 停掉某個轉珠音效正在播的音檔（拖曳放開即停）
  stopPz(name) { const pf = PZ_SFX_FILES[name]; if (!pf || !this.ctx) return; Object.keys(this.active).filter((k) => k === pf.file || k.startsWith(pf.file + '_')).forEach((k) => this.active[k].forEach((s) => !s.done && this.sfxFadeOut(s))); },
  // 循環音效（打坐）：on 淡入、off 淡出
  loop(name, on) {
    if (!this.ctx) { this.loopWant = on ? name : null; return; }
    const cur = this.loops[name];
    if (on) {
      if (cur || !this.buffers[name]) { if (!this.buffers[name]) setTimeout(() => this.loopWant === name && this.loop(name, true), 800); this.loopWant = name; return; }
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain(), t = this.ctx.currentTime;
      src.buffer = this.buffers[name]; src.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(MEDITATE_VOL, t + 1.5);   // 打坐循環壓在 BGM 底下，只當空氣聲
      src.connect(g); g.connect(this.sfxBus); src.start(); this.loops[name] = { src, g }; this.loopWant = name;
    } else {
      if (this.loopWant === name) this.loopWant = null;
      if (!cur) return;
      const t = this.ctx.currentTime; cur.g.gain.setTargetAtTime(0, t, 0.25); cur.src.stop(t + 1); delete this.loops[name];
    }
  },

  // ───────── 背景／鎖屏暫停 ─────────
  pauseAll(hidden) {
    if (!this.ctx) return;
    if (hidden) { this.ctx.suspend(); for (const tr of Object.values(this.tracks)) if (tr.el && !tr.el.paused) { tr.resumeMe = true; tr.el.pause(); } }
    else { this.ctx.resume(); for (const tr of Object.values(this.tracks)) if (tr.el && tr.resumeMe) { tr.resumeMe = false; tr.el.play().catch(() => {}); } }
  },
  init() {
    this.loadSet();
    const go = () => this.unlock();
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach((t) => addEventListener(t, go, { capture: true, passive: true }));   // iOS 只認 touchend／click
    document.addEventListener('visibilitychange', () => this.pauseAll(document.hidden));
    setInterval(() => this.guard(), 500);
    addEventListener('pagehide', () => this.pauseAll(true));
  },

  // ───────── 音效 ─────────
  tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    vol *= this.sfxMul || 1; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.sfxBus); o.start(t); o.stop(t + dur + 0.05);
  },
  noise(dur, vol = 0.3, freq = 1200, q = 1, delay = 0, type = 'bandpass') {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime + delay, n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q;
    vol *= this.sfxMul || 1; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.sfxBus); src.start(t);
  },
  synth(name, opt = {}) {
    if (!this.ctx) return;
    switch (name) {
      // 轉珠臨時合成音：之後有音檔時，在 SFX_SRC 加檔名、SFX_MAP 加 pz_xxx: ['檔名', 音量, 音高隨機] 即自動改播音檔
      case 'pz_pick': this.tone(660, 0.09, 'sine', 0.12, 220); break;
      case 'pz_tick': this.tone(1300 + Math.random() * 120, 0.03, 'square', 0.035); break;
      case 'pz_drag': this.tone(1300 + Math.random() * 120, 0.03, 'square', 0.035); break;   // 原本換珠的合成音
      case 'whoosh': { const d = Math.max(0, (opt.when || 0) - this.ctx.currentTime), L = NEXT_SFX.whooshLen; this.noise(L, 0.5, 900, 0.7, d); this.noise(L * 0.8, 0.3, 2400, 0.9, d + L * 0.15); break; }   // 短促破風：低→高兩段帶通雜訊
      case 'pz_heal': this.tone(880, 0.25, 'sine', 0.08, 440); this.tone(1320, 0.2, 'sine', 0.05, 440, 0.06); break;
      // 攻擊起音的金屬敲擊：高頻快速衰減的三角波＋高通雜訊，0.1 秒內（音量由 sfxMul 帶入主音的 30%）
      case 'metal': { const d = opt.when ? Math.max(0, opt.when - this.ctx.currentTime) : 0; this.tone(2600, 0.08, 'triangle', 0.5, -900, d); this.tone(3900, 0.05, 'triangle', 0.25, -1200, d); this.noise(0.06, 0.35, 5000, 0.8, d, 'highpass'); break; }
      case 'pz_land': this.tone(900, 0.06, 'triangle', 0.08, -200); break;
      case 'pz_clear': { const f = 440 * Math.pow(2, Math.min((opt.combo || 1) - 1, 14) / 12); this.tone(f, 0.28, 'triangle', 0.14); this.tone(f * 1.5, 0.22, 'sine', 0.06, 0, 0.03); this.noise(0.08, 0.08, 4000, 1); break; }
      case 'pz_five': { const f = 330 * Math.pow(2, Math.min((opt.combo || 1) - 1, 12) / 12); this.tone(f / 4, 0.6, 'sawtooth', 0.16, -40); this.tone(f, 0.5, 'triangle', 0.16); this.tone(f * 1.26, 0.45, 'triangle', 0.1, 0, 0.04); this.tone(f * 1.5, 0.45, 'sine', 0.1, 0, 0.08); this.tone(f * 2, 0.35, 'sine', 0.06, 200, 0.1); this.noise(0.5, 0.3, 1800, 0.8); break; }
      case 'pz_cast': this.tone(440, 0.45, 'sine', 0.12, 660); this.tone(880, 0.35, 'triangle', 0.05, 440, 0.05); this.noise(0.3, 0.1, 3000, 1); break;
      case 'pz_hit': if (opt.heavy) { this.noise(0.14, 0.4, 600, 1); this.tone(110, 0.16, 'square', 0.09, -50); } else { this.noise(0.07, 0.28, 1300, 1.2); this.tone(200, 0.08, 'square', 0.06, -90); } break;
      case 'pz_hurt': this.tone(220, 0.3, 'sawtooth', 0.14, -130); this.noise(0.16, 0.24, 500); break;
      case 'swing1': this.noise(0.13, 0.22, 3200, 0.7); break;
      case 'swing2': this.noise(0.13, 0.22, 2600, 0.7); break;
      case 'swing3': this.noise(0.22, 0.3, 1800, 0.6); this.tone(700, 0.25, 'triangle', 0.08, 500); break;
      case 'hit': this.noise(0.07, 0.35, 900, 1.2); this.tone(140, 0.09, 'square', 0.07, -60); break;
      case 'hitHeavy': this.noise(0.14, 0.45, 500, 1); this.tone(90, 0.18, 'square', 0.1, -40); break;
      case 'hurt': this.tone(240, 0.22, 'sawtooth', 0.12, -140); this.noise(0.1, 0.2, 600); break;
      case 'blink': this.tone(1200, 0.18, 'sine', 0.12, -800); this.noise(0.18, 0.12, 5000, 2); break;
      case 'wave': this.tone(900, 0.28, 'triangle', 0.13, 700); this.noise(0.22, 0.14, 4200, 2); break;
      case 'dash': this.noise(0.32, 0.2, 1800, 0.5); this.tone(500, 0.3, 'sine', 0.1, 700); break;
      case 'thunder': this.noise(0.7, 0.5, 260, 0.4); this.noise(0.14, 0.35, 3200, 0.5); break;
      case 'shield': this.tone(440, 0.6, 'sine', 0.13, 440); this.tone(660, 0.6, 'sine', 0.09, 330); break;
      case 'pickup': this.tone(1046, 0.14, 'sine', 0.12, 300); this.tone(1568, 0.18, 'sine', 0.06, 0, 0.05); break;
      case 'bell': this.tone(523, 1.6, 'sine', 0.14); this.tone(1318, 1.2, 'sine', 0.05); this.tone(2093, 0.8, 'sine', 0.03); break;
      case 'up': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.6, 'triangle', 0.14, 0, i * 0.09)); break;
      case 'fail': this.tone(300, 0.6, 'sawtooth', 0.12, -200); break;
      case 'craft': this.tone(330, 0.4, 'sine', 0.1, 200); this.noise(0.6, 0.08, 400, 0.5); break;
      case 'gong': this.tone(110, 2.4, 'sine', 0.3, -10); this.tone(220, 1.8, 'triangle', 0.08); this.noise(0.5, 0.15, 300, 0.5); break;
      case 'roar': this.tone(70, 1.1, 'sawtooth', 0.25, -25); this.noise(0.9, 0.25, 220, 0.5); break;
      case 'shoot': this.tone(320, 0.16, 'square', 0.05, -160); break;
      case 'array': this.tone(220, 0.8, 'triangle', 0.08, 220); break;
      case 'boom': this.noise(0.5, 0.4, 180, 0.6); this.tone(60, 0.4, 'sine', 0.3, -20); break;
      case 'orb': this.tone(660, 1.4, 'sine', 0.1, 200); this.tone(990, 1.2, 'sine', 0.06, 300); break;
      case 'page': this.noise(0.12, 0.08, 2500, 0.8); break;
      // 揭曉音效：凡～仙用合成（神器用素材 divine）
      case 'reveal0': this.tone(784, 0.3, 'sine', 0.12, 200); break;
      case 'reveal1': this.tone(880, 0.6, 'sine', 0.13); this.tone(1318, 0.5, 'sine', 0.06, 0, 0.06); break;
      case 'reveal2': [659, 880, 1318].forEach((f, i) => this.tone(f, 1.0, 'sine', 0.12, 0, i * 0.07)); this.tone(220, 1.6, 'sine', 0.12); break;
      case 'reveal3': [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 1.4, 'triangle', 0.1, 0, i * 0.06)); this.tone(110, 2.4, 'sine', 0.25, -10); this.noise(0.6, 0.12, 300, 0.5); break;
      case 'cast': this.tone(220, 0.8, 'triangle', 0.08, 220); break;
      case 'gather': this.tone(180, 2.4, 'sine', 0.07, 180); this.tone(270, 2.4, 'sine', 0.05, 270); break;
      case 'divine': this.tone(110, 2.4, 'sine', 0.3, -10); this.tone(220, 1.8, 'triangle', 0.08); this.noise(0.7, 0.4, 260, 0.4); break;
      case 'qi': this.tone(180, 2.4, 'sine', 0.07, 180); this.tone(270, 2.4, 'sine', 0.05, 270); break;
    }
  },

  // ───────── 配樂 ─────────
  // 五聲音階（宮商角徵羽），依場景換調
  SCALES: {
    title:   { root: 146.83, steps: [0, 2, 4, 7, 9], density: 0.45, flute: 0.35 },
    village: { root: 164.81, steps: [0, 2, 4, 7, 9], density: 0.5, flute: 0.2 },
    sect:    { root: 146.83, steps: [0, 2, 4, 7, 9], density: 0.55, flute: 0.3 },
    wild:    { root: 130.81, steps: [0, 3, 5, 7, 10], density: 0.4, flute: 0.18 },
    dungeon: { root: 110.0, steps: [0, 3, 5, 7, 10], density: 0.28, flute: 0.08 },
    battle:  { root: 110.0, steps: [0, 3, 5, 7, 10], density: 0.75, flute: 0.05 },
  },
  

  startMusic() {
    const c = this.ctx;
    // 低鳴：兩個慢慢起伏的正弦
    this.drone = [0, 7].map((st, i) => {
      const o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      o.type = 'sine'; g.gain.value = 0.035 - i * 0.01;
      lfo.frequency.value = 0.07 + i * 0.03; lg.gain.value = 0.015;
      lfo.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(this.synthOut); g.connect(this.verb);
      o.start(); lfo.start();
      return { o, st };
    });
    this.retuneDrone();
    this.nextT = c.currentTime + 0.5;
    this.timer = setInterval(() => this.schedule(), 120);
  },
  retuneDrone() {
    if (!this.drone) return;
    const S = this.SCALES.sect;
    for (const d of this.drone) d.o.frequency.setTargetAtTime((S.root / 2) * Math.pow(2, d.st / 12), this.ctx.currentTime, 1.5);
  },
  note(S, octave = 0) {
    const st = U.pick(S.steps) + 12 * octave;
    return S.root * Math.pow(2, st / 12);
  },
  schedule() {
    const c = this.ctx; if (!c || this.cur !== 'synth') { if (c) this.nextT = c.currentTime + 0.3; return; }
    const S = this.SCALES.sect, step = this.mood === 'battle' ? 0.42 : 0.62;
    while (this.nextT < c.currentTime + 0.4) {
      const t = this.nextT; this.beat++;
      if (Math.random() < S.density) {
        if (Math.random() < 0.18) { // 短句：上行或下行三四音
          let o = U.randi(0, 1), dir = U.chance(0.5) ? 1 : -1, i0 = U.randi(0, 4);
          for (let k = 0; k < U.randi(3, 4); k++) {
            const idx = ((i0 + k * dir) % 5 + 5) % 5;
            this.guqin(S.root * Math.pow(2, (S.steps[idx] + 12 * o) / 12), t + k * step * 0.5, 0.18);
          }
        } else this.guqin(this.note(S, U.randi(0, 1)), t, U.rand(0.12, 0.22));
      }
      if (this.beat % 16 === 0 && Math.random() < S.flute) this.dizi(this.note(S, 1), t + 0.1, U.rand(3, 5));
      this.nextT += step * (Math.random() < 0.15 ? 2 : 1);
    }
  },
  // 古琴：多泛音撥弦，起音微微滑音（吟猱感）
  guqin(f, t, vel) {
    const c = this.ctx, g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vel, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(500, t + 1.5);
    [[1, 1], [2, 0.45], [3, 0.2], [4.02, 0.08]].forEach(([m, a]) => {
      const o = c.createOscillator(), og = c.createGain();
      o.type = m === 1 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f * m * 1.012, t); o.frequency.exponentialRampToValueAtTime(f * m, t + 0.18);
      if (Math.random() < 0.25) o.frequency.setTargetAtTime(f * m * 1.006, t + 0.8, 0.3);
      og.gain.value = a; o.connect(og); og.connect(lp); o.start(t); o.stop(t + 3.3);
    });
    lp.connect(g); g.connect(this.synthOut); g.connect(this.verb);
  },
  // 竹笛：柔和正弦＋漸深顫音＋氣聲
  dizi(f, t, dur) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    const vib = c.createOscillator(), vg = c.createGain();
    o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = f; o2.frequency.value = f * 2;
    vib.frequency.value = 5.2; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(f * 0.012, t + dur * 0.6);
    vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
    const g2 = c.createGain(); g2.gain.value = 0.12; o2.connect(g2); g2.connect(g);
    o.connect(g);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.5); g.gain.setValueAtTime(0.06, t + dur - 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.synthOut); g.connect(this.verb);
    // 氣聲
    const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), ng = c.createGain();
    src.buffer = buf; bp.type = 'bandpass'; bp.frequency.value = f * 2; bp.Q.value = 3;
    ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.012, t + 0.4); ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(ng); ng.connect(this.verb);
    [o, o2, vib].forEach((x) => { x.start(t); x.stop(t + dur + 0.1); }); src.start(t);
  },
};

Audio2.init();
