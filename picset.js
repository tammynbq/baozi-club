// ============================================================
// 🎨 生圖的設定頁（包子裡的一個畫面）
// ============================================================

import { loadProfiles, renderAiSettings } from './aidesign.js';
import { localizeLive, t } from './i18n.js';
import { drawPainter } from './xiaobaozi.js';
import {
    esc, stx, store, saveStore, prefs, loadConns, saveConns, activeConn, setActiveConn, testConn,
    currentParams, usingLine, openArtistPicker, allPrompts, currentPrompt, BUILTIN_PROMPT,
    cardKey, seedLooks, renderAll, writeParams, paramGroups, chatu8Characters, linkedLooks, countText, cleanOldImages,
    profileBook, PROFILE_FIELDS, RULE_WHERE, parseRuleLine, ruleLine, ruleRegex, chatu8,
    MAX_TOKENS_RANGE,
} from './pics.js';
import { listLogs, logLine, openLog } from './picslog.js';
import { saveAsJpg, setSaveAsJpg } from './savefile.js';

const maskKey = (k) => (k ? '••••' + String(k).slice(-4) : '（沒填）');
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function renderPicsScreen(container, ui) {
    seedLooks();
    container.innerHTML = `
        <div class="baozi-screen">
            <div class="baozi-screen-header">
                <button class="baozi-back" id="baozi-back">← 回首頁</button>
                <h3>🎨 生圖</h3>
                <span class="bzp-head-painter"></span>
            </div>
            <div class="baozi-setup-hint">老公回完，在他那則底下按「🎨 生圖」（或訊息「…」選單裡的 🎨）：副 API 讀正文寫 tag → 每張一張小卡 → 按「🎨 畫」送 NovelAI。</div>
            <div class="baozi-form">
                <div class="baozi-setup-section-title">🖌️ 畫師串（跟著智繪姬）</div>
                <div id="bzp-set-artist"></div>
                <hr class="bzp-hr">
                <div class="baozi-setup-section-title">⚙️ NovelAI 型號和參數</div>
                <div id="bzp-set-params"></div>
                <hr class="bzp-hr">
                <div class="baozi-setup-section-title">🔌 NovelAI 連線</div>
                <div id="bzp-set-conn"></div>
                <hr class="bzp-hr">
                <div class="baozi-setup-section-title">✍️ 寫 tag</div>
                <div id="bzp-set-tag"></div>
                <hr class="bzp-hr">
                <div class="baozi-setup-section-title">📝 寫 tag 的提示詞</div>
                <div id="bzp-set-prompt"></div>
                <hr class="bzp-hr">
                <div class="baozi-setup-section-title">🧍 固定外貌</div>
                <div id="bzp-set-looks"></div>
                <hr class="bzp-hr">
                <div class="baozi-setup-section-title">🔁 正則</div>
                <div id="bzp-set-rules"></div>
                <hr class="bzp-hr">
                <div class="baozi-setup-section-title">📇 角色外貌檔案</div>
                <div id="bzp-set-profiles"></div>
                <hr class="bzp-hr">
                <div class="baozi-setup-section-title">📜 寫 tag 的紀錄</div>
                <div id="bzp-set-logs"></div>
                <hr class="bzp-hr">
                <div class="baozi-setup-section-title">⬇️ 存到手機</div>
                <div id="bzp-set-save"></div>
                <hr class="bzp-hr">
                <div class="baozi-setup-section-title">🧹 清掉舊的生圖</div>
                <div id="bzp-set-clean"></div>
            </div>
        </div>`;
    container.querySelector('#baozi-back').addEventListener('click', ui.back);
    // 標題旁邊那隻拿畫板的小包子（舉著畫好的畫）
    try {
        const c = drawPainter('done', 1);
        c.className = '';      // 照原本大小，不要撐滿
        container.querySelector('.bzp-head-painter')?.appendChild(c);
    } catch { /* 畫不出來就算了 */ }
    const artistBox = container.querySelector('#bzp-set-artist');
    const paramsBox = container.querySelector('#bzp-set-params');
    renderArtist(artistBox, () => renderParams(paramsBox, () => renderArtist(artistBox)));
    renderParams(paramsBox, () => renderArtist(artistBox));
    renderConns(container.querySelector('#bzp-set-conn'));
    renderTagPrefs(container.querySelector('#bzp-set-tag'));
    renderPrompts(container.querySelector('#bzp-set-prompt'));
    renderLooks(container.querySelector('#bzp-set-looks'));
    renderRules(container.querySelector('#bzp-set-rules'));
    renderProfiles(container.querySelector('#bzp-set-profiles'));
    renderLogs(container.querySelector('#bzp-set-logs'));
    renderSave(container.querySelector('#bzp-set-save'));
    renderClean(container.querySelector('#bzp-set-clean'));
    localizeLive(container);
}


// ---------- 📜 寫 tag 的紀錄（2.26.0） ----------

async function renderLogs(box) {
    box.innerHTML = '<div class="bzp-hint">載入中…</div>';
    const list = await listLogs().catch(() => []);
    box.innerHTML = `
        <div class="baozi-setup-hint">最近 10 次寫 tag 送給模型的每一段、模型回的原文，都記在這支手機。生圖區塊底下的 📜 是那一則的。</div>
        ${list.length ? `<div class="bzp-log-list">${list.map((l, i) => `<button class="baozi-tag-chip bzp-log-item" data-i="${i}">${l.error ? '❌' : '📜'} <span data-raw>${esc(logLine(l))}</span></button>`).join('')}</div>`
            : '<div class="bzp-hint">還沒有紀錄（從 2.26.0 開始記）</div>'}`;
    box.onclick = (ev) => {
        const b = ev.target.closest('[data-i]');
        if (b) openLog(list[Number(b.dataset.i)]);
    };
    localizeLive(box);
}


// ---------- 🧹 清掉舊的生圖（2.26.0） ----------

function renderSave(box) {
    const jpg = saveAsJpg();
    box.innerHTML = `
        <div class="bzp-cats">
            <button class="baozi-tag-chip ${jpg ? '' : 'active'}" data-jpg="0">PNG（帶提示詞）</button>
            <button class="baozi-tag-chip ${jpg ? 'active' : ''}" data-jpg="1">JPG（檔案小）</button>
        </div>
        <div class="baozi-setup-hint">PNG 是 NovelAI 畫出來的原檔，拖進 NovelAI 官網看得到當時的提示詞和參數；JPG 小很多，但提示詞不會帶出去。存進 iPhone「照片」有時會被轉掉，要留提示詞的話選「儲存到檔案」最保險。</div>`;
    box.onclick = (ev) => {
        const b = ev.target.closest('[data-jpg]');
        if (!b) return;
        setSaveAsJpg(b.dataset.jpg === '1');
        renderSave(box);
    };
    localizeLive(box);
}

function renderClean(box) {
    const pr = prefs();
    const days = Number(pr.cleanDays) || 0;
    const opts = [[0, '不自動清'], [3, '3 天'], [7, '7 天'], [14, '14 天'], [30, '30 天']];
    box.innerHTML = `
        <div class="baozi-setup-hint">畫好的圖存在酒館的圖片資料夾（佔手機空間）。選幾天，就每天自動刪掉那麼多天以前畫的（存進包子相簿的不刪）；刪掉的那張在聊天裡變回「🎨 畫」，tag 還在，想要可以重畫。</div>
        <div class="bzp-cats">${opts.map(([d, label]) => `<button class="baozi-tag-chip ${d === days ? 'active' : ''}" data-days="${d}">${label}</button>`).join('')}</div>
        <button class="baozi-btn-small" data-a="now" ${days ? '' : 'disabled'}>🧹 現在清（${days ? days + ' 天前的' : '先選幾天'}）</button>
        <div class="bzp-hint" data-k="msg"></div>`;
    box.onclick = async (ev) => {
        const d = ev.target.closest('[data-days]');
        if (d) {
            pr.cleanDays = Number(d.dataset.days);
            saveStore();
            renderClean(box);
            return;
        }
        const now = ev.target.closest('[data-a="now"]');
        if (!now || now.disabled) return;
        if (!confirm(t(`刪掉 ${days} 天前畫的圖？（存進相簿的不刪，刪了的可以用 tag 重畫）`))) return;
        now.disabled = true;
        const msg = box.querySelector('[data-k="msg"]');
        msg.textContent = t('清理中…');
        try {
            const r = await cleanOldImages(days);
            msg.textContent = t(`🧹 清掉了 ${r.removed} 張${r.kept ? `，${r.kept} 張存過相簿所以留著` : ''}${r.failed ? `，${r.failed} 張刪不了` : ''}`);
        } catch (e) {
            msg.textContent = t('❌ 清不了：' + e.message);
        }
        now.disabled = false;
    };
    localizeLive(box);
}


// ---------- 🖌️ 畫師串 ----------

function renderArtist(box, onSwitch = () => {}) {
    const p = currentParams();
    box.innerHTML = `
        ${p.hasChatu8 ? '' : '<div class="baozi-error">沒找到智繪姬：畫師串和參數是讀它的。先用包子的預設參數（V4.5、28 步），沒有畫師串。</div>'}
        <div class="baozi-info" data-raw>${esc(usingLine())}</div>
        <button class="baozi-btn-small baozi-btn-full" data-a="pick">🖌️ 換畫師串（讀 NAI 切換助手的收藏）</button>
        <div class="baozi-setup-hint">在 NAI 切換助手雙擊、抽卡、套參數預設，包子都會跟著換；在這裡換也會寫回智繪姬。畫師串綁了切換助手的「參數預設」的話，型號、步數會一起換。</div>`;
    box.querySelector('[data-a="pick"]').addEventListener('click', () => openArtistPicker(() => { renderArtist(box, onSwitch); onSwitch(); renderAll(); }));
    localizeLive(box);
}


// ---------- ⚙️ 型號和參數 ----------

const MODELS = [
    ['nai-diffusion-4-5-full', 'V4.5 Full'], ['nai-diffusion-4-5-curated', 'V4.5 Curated'],
    ['nai-diffusion-5-full', 'V5 Full'], ['nai-diffusion-5-curated', 'V5 Curated'],
    ['nai-diffusion-4-full', 'V4 Full'], ['nai-diffusion-4-curated-preview', 'V4 Curated'], ['nai-diffusion-3', 'V3'],
];
const SAMPLERS = [
    ['k_euler_ancestral', 'Euler Ancestral'], ['k_euler', 'Euler'], ['k_dpmpp_2s_ancestral', 'DPM++ 2S Ancestral'],
    ['k_dpmpp_2m_sde', 'DPM++ 2M SDE'], ['k_dpmpp_2m', 'DPM++ 2M'], ['k_dpmpp_sde', 'DPM++ SDE'], ['ddim_v3', 'DDIM'],
];
const SCHEDULES = ['karras', 'native', 'exponential', 'polyexponential'];
const UCPS = [['Heavy', 'Heavy'], ['Light', 'Light'], ['Human Focus', 'Human Focus'], ['Furry Focus', 'Furry Focus'], ['None', '不用']];
const SIZES = [['832x1216', '直 832×1216'], ['1216x832', '橫 1216×832'], ['1024x1024', '方 1024×1024'],
    ['1024x1536', '大直 1024×1536（花 Anlas）'], ['1536x1024', '大橫 1536×1024（花 Anlas）']];

function sel(key, options, value) {
    const has = options.some(([v]) => String(v) === String(value));
    const opts = has || value === '' || value === undefined ? options : [[value, value], ...options];
    return `<select data-k="${key}">${opts.map(([v, label]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select>`;
}

function renderParams(box, onChange = () => {}) {
    const p = currentParams();
    const v5 = p.model.includes('diffusion-5');
    const size = `${p.width}x${p.height}`;
    const groups = Object.entries(paramGroups()).filter(([, g]) => g?.params);
    box.innerHTML = `
        <div class="baozi-setup-hint">${p.hasChatu8 ? '這裡改的就是智繪姬的設定（兩邊同一份）。' : '沒找到智繪姬，這些存在包子。'}</div>
        ${groups.length ? `<div class="bzp-label">套用 NAI 切換助手的參數預設</div>
            <div class="bzp-cats">${groups.map(([name]) => `<button class="baozi-tag-chip" data-group="${esc(name)}" data-raw>${esc(name)}</button>`).join('')}</div>` : ''}
        <div class="bzp-params">
            <label>型號</label>${sel('novelaimode', MODELS, p.model)}
            <label>尺寸</label>${sel('size', SIZES, SIZES.some(([v]) => v === size) ? size : '')}
            <label>寬×高</label><div class="bzp-pair"><input type="number" data-k="novelai_width" value="${p.width}" step="64" min="64"> × <input type="number" data-k="novelai_height" value="${p.height}" step="64" min="64"></div>
            <label>步數</label><input type="number" data-k="novelai_steps" value="${p.steps}" min="1" max="50">
            <label>CFG</label><input type="number" data-k="nai3Scale" value="${p.scale}" step="0.1" min="0" max="10">
            <label>Rescale</label><input type="number" data-k="cfg_rescale" value="${p.rescale}" step="0.02" min="0" max="1">
            <label>採樣器</label>${sel('novelai_sampler', SAMPLERS, p.sampler)}
            ${v5 ? `<label>噪點表</label>${sel('novelai_v5_schedule', [['none', '不指定'], ...SCHEDULES.map(x => [x, x])], p.v5schedule || 'none')}
                <label>算力</label>${sel('novelai_v5_effort', [['', '標準'], ['medium', '省一點（固定 14 步）']], p.effort)}`
                : `<label>噪點表</label>${sel('Schedule', SCHEDULES.map(x => [x, x]), p.schedule)}`}
            <label>負面預設</label>${sel('UCP_novelai', UCPS, UCPS.find(([v]) => v.toLowerCase().replace(/\s/g, '') === p.ucp.toLowerCase().replace(/\s/g, ''))?.[0] || p.ucp)}
            <label>種子</label><input type="number" data-k="novelai_seed" value="${esc(p.seed)}" min="0" placeholder="0＝每次隨機">
        </div>
        <div class="bzp-cats">
            <button class="baozi-tag-chip baozi-toggle-chip ${p.quality ? 'active' : ''}" data-toggle="AQT_novelai">${p.quality ? '✓' : '○'} 加品質詞</button>
            ${v5 ? '' : `<button class="baozi-tag-chip baozi-toggle-chip ${p.variety ? 'active' : ''}" data-toggle="nai3Variety">${p.variety ? '✓' : '○'} Variety+</button>`}
        </div>
        <div class="baozi-setup-hint">種子填 0 是每次隨機。尺寸超過 1024×1024 的面積、步數超過 28，Opus 也要花 Anlas。</div>`;
    const done = () => { renderParams(box, onChange); onChange(); renderAll(); };
    box.onchange = (ev) => {
        const k = ev.target.dataset.k;
        if (!k) return;
        const v = ev.target.value;
        if (k === 'size') { if (v) writeParams({ novelai_size: v }); }
        else writeParams({ [k]: v });
        done();
    };
    box.onclick = (ev) => {
        const g = ev.target.closest('[data-group]');
        if (g) { writeParams(paramGroups()[g.dataset.group].params); done(); return; }
        const tg = ev.target.closest('[data-toggle]');
        if (!tg) return;
        const k = tg.dataset.toggle;
        if (k === 'AQT_novelai') writeParams({ AQT_novelai: p.quality ? '' : 'on' });
        if (k === 'nai3Variety') writeParams({ nai3Variety: p.variety ? 'false' : 'true' });
        done();
    };
    localizeLive(box);
}


// ---------- 🔌 連線 ----------

function renderConns(box) {
    const list = loadConns();
    const cur = activeConn();
    const label = (c) => c.mode === 'custom' ? `第三方站・${esc(c.url)}` : `官網${c.viaBot ? '・經大包子轉送' : ''}`;
    box.innerHTML = `
        <div class="baozi-ai-list">
            ${list.length ? list.map(c => `
                <div class="baozi-ai-item ${cur?.id === c.id ? 'on' : ''}" data-id="${esc(c.id)}">
                    <div><b data-raw>${esc(c.name)}</b>${cur?.id === c.id ? ' ✓' : ''}<br><span class="bzp-hint" data-raw>${label(c)}・${esc(maskKey(c.key))}</span></div>
                    <div class="bzp-actions">
                        ${cur?.id === c.id ? '' : '<button data-a="use">用這組</button>'}
                        <button data-a="edit">✏️</button><button data-a="del">🗑️</button>
                    </div>
                </div>`).join('') : '<div class="baozi-setup-hint">還沒有～加一組吧</div>'}
        </div>
        <button class="baozi-btn-small baozi-btn-full" data-a="add">＋ 加一組連線</button>
        <div class="bzp-form" hidden></div>
        <div class="baozi-setup-hint">key 只存在這支手機，不會傳給大包子（除非打開「經大包子轉送」：大包子只幫忙轉，不存）。</div>`;
    const form = box.querySelector('.bzp-form');
    const open = (c = null) => {
        form.hidden = false;
        form.dataset.editing = c?.id || '';
        const mode = c?.mode || 'official';
        form.innerHTML = `
            <input type="text" class="baozi-search" data-f="name" placeholder="名稱（自己看得懂就好）" value="${esc(c?.name || '')}">
            <div class="bzp-cats">
                <button class="baozi-tag-chip ${mode === 'official' ? 'active' : ''}" data-mode="official">官網 key</button>
                <button class="baozi-tag-chip ${mode === 'custom' ? 'active' : ''}" data-mode="custom">第三方站</button>
            </div>
            <input type="text" class="baozi-search" data-f="url" placeholder="站的網址，例如 https://xxx.com（會自動接 /ai/generate-image）" value="${esc(c?.url || '')}" autocapitalize="off" autocorrect="off" ${mode === 'custom' ? '' : 'hidden'}>
            <input type="password" class="baozi-search" data-f="key" placeholder="${c ? `key（不改就留空，現在是 ${esc(maskKey(c.key))}）` : 'key（官網的是 pst- 開頭那串）'}" autocomplete="off">
            <label class="bzp-check" ${mode === 'official' ? '' : 'hidden'}><input type="checkbox" data-f="viaBot" ${c?.viaBot ? 'checked' : ''}> 經大包子轉送（手機連不上 NovelAI 時打開）</label>
            <div class="bzp-actions">
                <button class="baozi-on" data-a="save">💾 存</button><button data-a="test">🔌 測試</button><button data-a="cancel">取消</button>
            </div>
            <div class="baozi-setup-hint" data-k="msg"></div>`;
        form.dataset.connMode = mode;
        localizeLive(form);
    };
    const read = () => {
        const editing = loadConns().find(x => x.id === form.dataset.editing);
        const v = (k) => form.querySelector(`[data-f="${k}"]`);
        const mode = form.dataset.connMode;
        return {
            id: editing?.id || newId(),
            name: v('name').value.trim() || (mode === 'custom' ? '第三方站' : 'NovelAI 官網'),
            mode,
            url: mode === 'custom' ? v('url').value.trim() : '',
            key: v('key').value.trim() || editing?.key || '',
            viaBot: mode === 'official' && v('viaBot').checked,
        };
    };
    box.onclick = async (ev) => {
        const m = ev.target.closest('button[data-mode]');
        if (m) {
            form.dataset.connMode = m.dataset.mode;
            form.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('active', x === m));
            form.querySelector('[data-f="url"]').hidden = m.dataset.mode !== 'custom';
            form.querySelector('.bzp-check').hidden = m.dataset.mode !== 'official';
            return;
        }
        const btn = ev.target.closest('[data-a]');
        if (!btn) return;
        const a = btn.dataset.a;
        const id = btn.closest('[data-id]')?.dataset.id;
        if (a === 'add') { open(); return; }
        if (a === 'cancel') { form.hidden = true; return; }
        if (a === 'use') { setActiveConn(id); renderConns(box); return; }
        if (a === 'edit') { open(loadConns().find(c => c.id === id)); return; }
        if (a === 'del') {
            if (!confirm(t('刪掉這組連線？'))) return;
            saveConns(loadConns().filter(c => c.id !== id));
            renderConns(box);
            return;
        }
        const msg = form.querySelector('[data-k="msg"]');
        const c = read();
        if (!c.key || (c.mode === 'custom' && !c.url)) { msg.textContent = t(c.mode === 'custom' ? '網址和 key 都要填' : 'key 要填'); return; }
        if (a === 'test') {
            msg.innerHTML = '<span class="baozi-chat-spin"></span> ' + t('測試中…');
            try { msg.textContent = t(await testConn(c)); } catch (e) { msg.textContent = '❌ ' + t(e.message); }
            return;
        }
        if (a === 'save') {
            const all = loadConns();
            const i = all.findIndex(x => x.id === c.id);
            if (i >= 0) all[i] = c; else all.push(c);
            saveConns(all);
            if (all.length === 1 || !activeConn()) setActiveConn(c.id);
            renderConns(box);
        }
    };
    localizeLive(box);
}


// ---------- ✍️ 寫 tag ----------

function renderTagPrefs(box) {
    const pr = prefs();
    box.innerHTML = `
        <div class="bzp-label">寫 tag 用哪組 API（點一下選）</div>
        <div class="bzp-cats" data-k="apis"></div>
        <button class="baozi-btn-small" data-a="manage">⚙️ 新增／修改 API</button>
        <div class="bzp-api-manage" hidden></div>
        <div class="bzp-label">一則畫幾張</div>
        <div class="bzp-count">
            <input type="number" data-k="countMin" value="${pr.countMin}" min="1" max="8"> 到
            <input type="number" data-k="countMax" value="${pr.countMax}" min="1" max="8"> 張
            <span class="bzp-hint" data-k="countHint">（現在：${countText()} 張）</span>
        </div>
        <div class="baozi-setup-hint">兩個填一樣就是固定張數；不一樣就讓副 API 照劇情決定畫幾張。</div>
        <div class="bzp-label">{{上下文}} 帶前面幾則 AI 訊息</div>
        <div class="bzp-count"><input type="number" data-k="ctxCount" value="${pr.ctxCount ?? 1}" min="0" max="10"> 則</div>
        <div class="baozi-setup-hint">提示詞裡有 {{上下文}} 才用得到（智繪姬的預設常有）；畫的那一則本身在 {{正文}} 裡，不會重複送。</div>
        <div class="bzp-label">回覆最長幾 token</div>
        <div class="bzp-count"><input type="number" data-k="maxTokens" value="${pr.maxTokens || ''}" min="${MAX_TOKENS_RANGE[0]}" max="${MAX_TOKENS_RANGE[1]}" step="256" placeholder="自動" style="width:96px"> token</div>
        <div class="baozi-setup-hint">空著＝自動：包子內建的提示詞 2000、匯入的預設 8192。tag 寫到一半就斷（開了思考的模型，思考也算在這裡面）就調大，例如 16000；太大有的站會報錯。</div>
        <div class="bzp-label">什麼時候畫</div>
        <div class="bzp-cats">
            <button class="baozi-tag-chip ${pr.auto ? '' : 'active'}" data-auto="0">✋ 手動：按了才寫 tag、按了才畫</button>
            <button class="baozi-tag-chip ${pr.auto ? 'active' : ''}" data-auto="1">⚡ 自動：回完就寫 tag，排隊一張張畫</button>
        </div>
        <button class="baozi-tag-chip baozi-toggle-chip ${pr.lastChip ? 'active' : ''}" data-a="chip">${pr.lastChip ? '✓' : '○'} 最後一則老公的回覆底下顯示「🎨 生圖」</button>
        <div class="bzp-label">🚫 不要出現的 tag</div>
        <textarea class="bzp-block-tags" data-k="blockTags" rows="3" placeholder="逗號或換行分開，例如：watermark, signature">${esc(pr.blockTags || '')}</textarea>
        <div class="baozi-setup-hint">畫之前從 tag 和畫師串裡拿掉（負面的不動）。重複的 tag 不用填，包子本來就會自動只留一個。</div>`;
    const chips = box.querySelector('[data-k="apis"]');
    const paintApis = () => {
        const apis = loadProfiles();
        const cur = apis.find(a => a.id === prefs().tagApi) || apis[0];
        chips.innerHTML = apis.length
            ? apis.map(a => `<button class="baozi-tag-chip ${cur?.id === a.id ? 'active' : ''}" data-api="${esc(a.id)}"><span data-raw>${esc(a.name)}</span>・<span data-raw>${esc(a.model)}</span></button>`).join('')
            : '<span class="baozi-setup-hint">還沒有 API～按下面「⚙️ 新增／修改 API」加一組（OpenAI 相容的都可以，包子中轉也行）</span>';
        localizeLive(chips);
    };
    paintApis();
    const manage = box.querySelector('.bzp-api-manage');
    // 跟「✨ 排版模型」是同一份；在這裡加、改、刪完，上面的選項跟著更新
    manage.addEventListener('click', () => setTimeout(paintApis, 0));
    box.onchange = (ev) => {
        const k = ev.target.dataset.k;
        if (k === 'blockTags') {
            pr.blockTags = ev.target.value;
            saveStore();
            return;
        }
        if (k === 'maxTokens') {
            const n = Math.round(Number(ev.target.value) || 0);
            pr.maxTokens = n > 0 ? Math.max(MAX_TOKENS_RANGE[0], Math.min(MAX_TOKENS_RANGE[1], n)) : 0;
            ev.target.value = pr.maxTokens || '';
            saveStore();
            return;
        }
        if (k === 'ctxCount') {
            pr.ctxCount = Math.max(0, Math.min(10, Math.round(Number(ev.target.value) || 0)));
            ev.target.value = pr.ctxCount;
            saveStore();
            return;
        }
        if (k !== 'countMin' && k !== 'countMax') return;
        pr[k] = Math.max(1, Math.min(8, Number(ev.target.value) || 1));
        ev.target.value = pr[k];
        saveStore();
        box.querySelector('[data-k="countHint"]').textContent = t(`（現在：${countText()} 張）`);
    };
    box.onclick = (ev) => {
        const el = ev.target.closest('[data-api],[data-auto],[data-a]');
        if (!el || manage.contains(el)) return;
        if (el.dataset.a === 'manage') {
            manage.hidden = !manage.hidden;
            if (!manage.hidden) renderAiSettings(manage);
            return;
        }
        if (el.dataset.api) { pr.tagApi = el.dataset.api; saveStore(); paintApis(); return; }
        if (el.dataset.auto) pr.auto = el.dataset.auto === '1';
        if (el.dataset.a === 'chip') pr.lastChip = !pr.lastChip;
        saveStore();
        renderTagPrefs(box);
        renderAll();
    };
    localizeLive(box);
}


// ---------- 📝 提示詞 ----------

const PROMPT_TYPE = 'baozi-pic-prompt';

function download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** 智繪姬的條目：「有觸發詞才送」的把觸發詞帶過來（keys／andKeys）。 */
function fromC8(e) {
    const out = { name: String(e?.name || ''), role: e?.role || 'system', content: String(e?.content || ''), enabled: e?.enabled !== false };
    if (e?.keys !== undefined) out.keys = e.keys;
    if (e?.andKeys !== undefined) out.andKeys = e.andKeys;
    if (e?.triggerMode === 'trigger') { out.keys = e.triggerWords || ''; out.andKeys = e.andTriggerWords || ''; }
    return out;
}

/** 匯入：包子自己的格式、智繪姬的 LLM 預設、或酒館預設 JSON（prompts＋prompt_order）。回一份或好幾份。 */
export function readPromptFile(text, fileName) {
    const j = JSON.parse(String(text).replace(/^﻿/, ''));
    if (j?.type === PROMPT_TYPE && Array.isArray(j.entries)) return { name: j.name || fileName, entries: j.entries.map(fromC8) };
    if (Array.isArray(j?.entries) && j.name) return { name: j.name, entries: j.entries.map(fromC8) };     // 喵喵的 v2 也是這個樣子
    // 智繪姬匯出的：{ "預設名": { entries: [...] } }，一個檔案可能有好幾份（11/25 一帆的）
    const c8 = j && typeof j === 'object' && !Array.isArray(j) ? Object.keys(j).filter(k => Array.isArray(j[k]?.entries)) : [];
    if (c8.length) return c8.map(k => ({ name: k, entries: j[k].entries.map(fromC8) }));
    if (Array.isArray(j?.prompts) && Array.isArray(j?.prompt_order)) {
        const byId = new Map(j.prompts.filter(p => p?.identifier).map(p => [p.identifier, p]));
        const order = j.prompt_order.find(o => String(o?.character_id) === '100001')?.order || j.prompt_order[0]?.order || [];
        const entries = [];
        const seen = new Set();
        for (const o of order) {
            const p = byId.get(o?.identifier);
            if (!p || seen.has(p.identifier)) continue;
            seen.add(p.identifier);
            if (p.marker) continue;      // 酒館的位置記號（聊天紀錄、角色卡…）不是文字
            entries.push({ name: p.name || p.identifier, role: p.role || 'system', content: p.content || '', enabled: o.enabled !== false });
        }
        return { name: j.name || fileName.replace(/\.json$/i, '') || '酒館預設', entries };
    }
    throw new Error('看不懂這個檔案（要包子匯出的、或酒館預設的 JSON）');
}

function renderPrompts(box) {
    const s = store();
    const cur = currentPrompt();
    box.innerHTML = `
        <div class="bzp-cats">
            ${allPrompts().map(p => `<button class="baozi-tag-chip ${p.id === cur.id ? 'active' : ''}" data-pid="${esc(p.id)}" data-raw>${esc(p.name)}</button>`).join('')}
        </div>
        <div class="bzp-actions">
            <button data-a="edit">✏️ ${cur.id === 'builtin' ? '複製一份來改' : '編輯'}</button>
            <button data-a="dup">📄 複製</button>
            ${cur.id === 'builtin' ? '' : '<button data-a="del">🗑️ 刪</button>'}
            <button data-a="export">⬆️ 匯出</button>
            <button data-a="import">⬇️ 匯入</button>
            <input type="file" accept=".json,application/json" hidden data-f="file">
        </div>
        <div class="baozi-setup-hint">可以用的位置：{{正文}} {{角色設定}} {{用戶人設}} {{固定外貌}} {{張數}}（寫簡體也認得），還有酒館的 {{char}} {{user}}。
        模型要照 &lt;pic&gt;&lt;scene&gt;…&lt;/scene&gt;&lt;tags&gt;…&lt;/tags&gt;&lt;/pic&gt; 回（也認 image###tag### 的格式）。</div>`;
    const copyOf = (p, name) => {
        const n = { id: newId(), name, entries: structuredClone(p.entries) };
        s.prompts.push(n);
        prefs().promptId = n.id;
        saveStore();
        return n;
    };
    box.onclick = async (ev) => {
        const chip = ev.target.closest('[data-pid]');
        if (chip) { prefs().promptId = chip.dataset.pid; saveStore(); renderPrompts(box); return; }
        const a = ev.target.closest('[data-a]')?.dataset.a;
        if (!a) return;
        if (a === 'edit') {
            const p = cur.id === 'builtin' ? copyOf(BUILTIN_PROMPT, t('我的提示詞')) : cur;
            openPromptEditor(p, () => renderPrompts(box));
        }
        if (a === 'dup') { copyOf(cur, cur.name + t('（複製）')); renderPrompts(box); }
        if (a === 'del') {
            if (!confirm(t('刪掉這份提示詞？'))) return;
            s.prompts = s.prompts.filter(p => p.id !== cur.id);
            prefs().promptId = 'builtin';
            saveStore();
            renderPrompts(box);
        }
        if (a === 'export') download(`包子生圖提示詞-${cur.name}.json`, JSON.stringify({ type: PROMPT_TYPE, version: 1, name: cur.name, entries: cur.entries }, null, 2));
        if (a === 'import') box.querySelector('[data-f="file"]').click();
    };
    box.querySelector('[data-f="file"]').addEventListener('change', async (ev) => {
        const f = ev.target.files?.[0];
        if (!f) return;
        try {
            const list = [readPromptFile(await f.text(), f.name)].flat().filter(g => g.entries.length);
            if (!list.length) throw new Error('裡面沒有條目');
            for (const got of list) s.prompts.push({ id: newId(), name: got.name, entries: got.entries });
            prefs().promptId = s.prompts.at(-1).id;
            saveStore();
            renderPrompts(box);
            for (const got of list) globalThis.toastr?.success?.(t(`匯入「${got.name}」了（${got.entries.length} 條）`));
        } catch (e) {
            alert(t('匯入失敗：' + e.message));
        }
        ev.target.value = '';
    });
    localizeLive(box);
}

function openPromptEditor(p, onDone) {
    document.getElementById('bzp-modal')?.remove();
    const m = document.createElement('div');
    m.id = 'bzp-modal';
    m.className = 'bzp-modal';
    const row = (e, i) => `
        <div class="bzp-entry" data-i="${i}">
            <div class="bzp-entry-head">
                <label class="bzp-check"><input type="checkbox" data-f="enabled" ${e.enabled ? 'checked' : ''}></label>
                <input type="text" class="baozi-search" data-f="name" value="${esc(e.name)}" data-raw>
                <select data-f="role">${['system', 'user', 'assistant'].map(r => `<option ${e.role === r ? 'selected' : ''}>${r}</option>`).join('')}</select>
                <button data-a="up" title="往上">↑</button><button data-a="down" title="往下">↓</button><button data-a="rm" title="刪掉">🗑️</button>
            </div>
            <textarea data-f="content" rows="6" data-raw>${esc(e.content)}</textarea>
            <div class="bzp-entry-keys">
                <input type="text" class="baozi-search" data-f="keys" value="${esc(e.keys || '')}" placeholder="觸發詞（逗號分開；空著＝一直送）">
                <input type="text" class="baozi-search" data-f="andKeys" value="${esc(e.andKeys || '')}" placeholder="同時要有（可以空著）">
            </div>
        </div>`;
    const paint = () => {
        m.innerHTML = `<div class="bzp-modal-card bzp-wide">
            <div class="bzp-modal-title">📝 編輯提示詞</div>
            <input type="text" class="baozi-search" data-f="title" value="${esc(p.name)}" placeholder="名稱" data-raw>
            <div class="bzp-entries">${p.entries.map(row).join('')}</div>
            <div class="bzp-actions"><button data-a="add">＋ 加一條</button><button class="baozi-on" data-a="done">💾 好了</button></div>
        </div>`;
        localizeLive(m);
    };
    const collect = () => {
        p.name = m.querySelector('[data-f="title"]').value.trim() || p.name;
        m.querySelectorAll('.bzp-entry').forEach(el => {
            const e = p.entries[Number(el.dataset.i)];
            e.enabled = el.querySelector('[data-f="enabled"]').checked;
            e.name = el.querySelector('[data-f="name"]').value;
            e.role = el.querySelector('[data-f="role"]').value;
            e.content = el.querySelector('[data-f="content"]').value;
            const keys = el.querySelector('[data-f="keys"]').value.trim();
            const andKeys = el.querySelector('[data-f="andKeys"]').value.trim();
            if (keys) e.keys = keys; else delete e.keys;
            if (andKeys) e.andKeys = andKeys; else delete e.andKeys;
        });
        saveStore();
    };
    paint();
    document.body.appendChild(m);
    m.addEventListener('click', (ev) => {
        const a = ev.target.closest('[data-a]')?.dataset.a;
        if (!a) return;
        collect();
        const i = Number(ev.target.closest('[data-i]')?.dataset.i);
        if (a === 'add') p.entries.push({ name: t('新的一條'), role: 'system', content: '', enabled: true });
        if (a === 'rm' && confirm(t('刪掉這一條？'))) p.entries.splice(i, 1);
        if (a === 'up' && i > 0) [p.entries[i - 1], p.entries[i]] = [p.entries[i], p.entries[i - 1]];
        if (a === 'down' && i < p.entries.length - 1) [p.entries[i + 1], p.entries[i]] = [p.entries[i], p.entries[i + 1]];
        saveStore();
        if (a === 'done') { m.remove(); onDone(); return; }
        paint();
    });
}


// ---------- 🧍 固定外貌 ----------

function renderLooks(box) {
    const s = store();
    const key = cardKey();
    const ctx = stx();
    const card = key ? (s.looks.cards[key] ??= []) : null;
    const hasC8 = chatu8Characters().length > 0;
    const short = (x) => (x.length > 120 ? x.slice(0, 120) + '…' : x);
    const list = (arr, scope) => `
        ${arr.map((l, i) => {
            const c8 = linkedLooks(l);
            return `
            <div class="bzp-look" data-scope="${scope}" data-i="${i}">
                <div class="bzp-look-head">
                    <input type="text" class="baozi-search" data-f="name" value="${esc(l.name)}" placeholder="名字（tag 裡寫 $名字$）" data-raw>
                    <button data-a="rm">🗑️</button>
                </div>
                ${c8 ? `<div class="bzp-linked">
                    🔗 連著智繪姬的「<span data-raw>${esc(l.c8)}</span>」${c8.missing ? '（智繪姬裡找不到了）' : ''}
                    <button data-a="unlink">取消連結</button>
                    ${c8.sfw ? `<div class="bzp-hint" data-raw>外貌：${esc(short(c8.sfw))}</div>` : ''}
                    ${c8.nsfw ? `<div class="bzp-hint" data-raw>🔞：${esc(short(c8.nsfw))}</div>` : ''}
                </div>` : ''}
                <textarea data-f="tags" rows="2" placeholder="${c8 ? '另外再加的外貌（可以留空）' : '外貌 tag，例如 1boy, black hair, short hair, red eyes, tall'}" data-raw>${esc(l.tags)}</textarea>
                <textarea data-f="nsfw" rows="2" placeholder="🔞 補充（只有 NSFW 的圖才加上去，可以留空）" data-raw>${esc(l.nsfw || '')}</textarea>
            </div>`;
        }).join('') || '<div class="baozi-setup-hint">還沒有</div>'}
        <div class="bzp-actions">
            <button data-a="add" data-scope="${scope}">＋ 自己填一個角色</button>
            ${hasC8 ? `<button data-a="pickc8" data-scope="${scope}">🎭 從智繪姬的角色管理選</button>` : ''}
        </div>`;
    box.innerHTML = `
        <div class="baozi-setup-hint">副 API 畫到這些人時寫 $名字$，畫之前換成這裡的外貌 tag，每張圖的他才會長一樣。只寫不太會變的（髮色、瞳色、髮型、身材…），衣服表情讓副 API 照正文寫。「🔞 補充」只有副 API 判斷是 NSFW 的圖才加。
        ${hasC8 ? '連到智繪姬的角色：用它「角色特徵、五官、上／下半身 SFW」當外貌，「上／下半身 NSFW」當 🔞 補充；在智繪姬改了，包子也跟著。' : ''}</div>
        ${card ? `<div class="bzp-label">這張卡（<span data-raw>${esc(ctx?.name2 || key)}</span>）</div>${list(card, 'card')}` : '<div class="baozi-setup-hint">開一個聊天，就能填這張卡的角色</div>'}
        <div class="bzp-label">每張卡都用（例如你自己）</div>
        ${list(s.looks.global, 'global')}`;
    const arrOf = (scope) => scope === 'card' ? card : s.looks.global;
    box.oninput = (ev) => {
        const row = ev.target.closest('.bzp-look');
        if (!row || !ev.target.dataset.f) return;
        const l = arrOf(row.dataset.scope)[Number(row.dataset.i)];
        l[ev.target.dataset.f] = ev.target.value;
        saveStore();
    };
    box.onclick = (ev) => {
        const btn = ev.target.closest('[data-a]');
        if (!btn) return;
        const row = btn.closest('.bzp-look');
        const a = btn.dataset.a;
        if (a === 'add') { arrOf(btn.dataset.scope).push({ name: '', tags: '', nsfw: '' }); saveStore(); renderLooks(box); }
        if (a === 'rm') {
            arrOf(row.dataset.scope).splice(Number(row.dataset.i), 1);
            saveStore();
            renderLooks(box);
        }
        if (a === 'unlink') {
            delete arrOf(row.dataset.scope)[Number(row.dataset.i)].c8;
            saveStore();
            renderLooks(box);
        }
        if (a === 'pickc8') pickChatu8Character(arrOf(btn.dataset.scope), () => renderLooks(box));
    };
    localizeLive(box);
}

// ---------- 🔁 正則（2.30.0） ----------

let ruleImportWhere = 'send';

/** 酒館正則腳本的 findRegex 是「/規則/旗標」 */
function stRegex(src) {
    const m = String(src || '').match(/^\/([\s\S]+)\/([dgimsuy]*)$/);
    return m ? { find: m[1], flags: m[2] } : { find: reEscape(src), flags: 'g' };
}
const reEscape = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 加一條。回 true＝有被關（現在每一步都能換字，不再自動關）。 */
function pushRule(list, r, where) {
    const off = false;
    list.push({ id: newId(), name: r.name || '', regex: !!r.regex, find: r.find, flags: r.flags || '', replace: r.replace || '', where, on: r.on !== false && !off });
    return off;
}

/** 智繪姬：AI 返回替換 → 模型回來之後；前後正則、正則條目 → 送去寫 tag 之前。正文替換那張詞表不搬。 */
function importChatu8Rules(list) {
    const c = chatu8();
    if (!c) throw new Error('沒找到智繪姬的設定');
    let n = 0, off = 0;
    const wr = c.word_replacement_profiles?.[c.current_word_replacement_profile];
    for (const line of String(wr?.aiReplacement || '').split('\n')) {
        const r = parseRuleLine(line);
        if (r && !r.regex) { pushRule(list, { ...r, name: '智繪姬・AI 返回替換' }, 'reply'); n++; }
    }
    const rp = c.regex_profiles?.[c.current_regex_profile];
    const ba = String(rp?.beforeAfterRegex || '').trim();
    if (ba.includes('|')) {
        const [a, b] = ba.split('|');
        if (a && a !== '^') { pushRule(list, { regex: true, find: '^[\\s\\S]*?' + reEscape(a), flags: '', name: '智繪姬・前後正則（前）' }, 'send'); n++; }
        if (b && b !== '$') { pushRule(list, { regex: true, find: reEscape(b) + '[\\s\\S]*$', flags: '', name: '智繪姬・前後正則（後）' }, 'send'); n++; }
    }
    for (const e of rp?.regexEntries || []) {
        if (!e?.findRegex) continue;
        off += pushRule(list, { regex: true, ...stRegex(e.findRegex), replace: e.replaceString || '', name: e.scriptName || '智繪姬・正則', on: !e.disabled }, 'send') ? 1 : 0;
        n++;
    }
    return { n, off };
}

function renderRules(box) {
    const s = store();
    const list = s.rules;
    const where = (w) => Object.entries(RULE_WHERE).map(([k, v]) => `<option value="${k}" ${k === w ? 'selected' : ''}>${v}</option>`).join('');
    box.innerHTML = `
        <div class="baozi-setup-hint">一行一條：<code>字=換成</code> 是普通替換，<code>/規則/旗標=換成</code> 是正則（<code>=</code> 後面空著＝刪掉；<code>\\n</code> 換行、<code>\\s</code> 空格）。照順序套用。
        「送去寫 tag 之前」也能換字（AI 認不出的詞可以先換掉），<code>=</code> 後面空著就是刪掉（切掉狀態欄、多餘的東西）。智繪姬留在正文裡的 tag 包子本來就會自己拿掉，不用另外寫。</div>
        ${list.map((r, i) => {
            let bad = '';
            try { ruleRegex(r); } catch (e) { bad = e.message; }
            return `
            <div class="bzp-rule ${r.on ? '' : 'off'}" data-i="${i}">
                <div class="bzp-rule-head">
                    <label><input type="checkbox" data-f="on" ${r.on ? 'checked' : ''}> <span data-raw>${esc(r.name || `第 ${i + 1} 條`)}</span></label>
                    <select data-f="where">${where(r.where)}</select>
                    <button data-a="rm">🗑️</button>
                </div>
                <input type="text" class="baozi-search" data-f="line" value="${esc(ruleLine(r))}" data-raw>
                ${bad ? `<div class="baozi-error" data-raw>❌ ${esc(bad)}</div>` : ''}
            </div>`;
        }).join('') || '<div class="baozi-setup-hint">還沒有規則</div>'}
        <div class="bzp-actions">
            <button data-a="add">＋ 加一條</button>
            <button data-a="c8">🎭 從智繪姬搬</button>
            <button data-a="st">📄 導入酒館正則檔</button>
            <select data-f="importWhere" title="導入的放在哪一步">${where(ruleImportWhere)}</select>
            <input type="file" accept=".json,application/json" hidden data-f="file" multiple>
        </div>
        <div class="bzp-hint" data-k="msg"></div>`;
    const msg = (t0) => { box.querySelector('[data-k="msg"]').textContent = t(t0); };
    box.onchange = (ev) => {
        const f = ev.target.dataset.f;
        if (f === 'importWhere') { ruleImportWhere = ev.target.value; return; }
        const row = ev.target.closest('.bzp-rule');
        if (!row) return;
        const r = list[Number(row.dataset.i)];
        if (f === 'on') r.on = ev.target.checked;
        if (f === 'where') r.where = ev.target.value;
        if (f === 'line') {
            const p = parseRuleLine(ev.target.value);
            if (!p) { msg('❌ 看不懂這條：要寫成「字=換成」或「/規則/旗標=換成」'); return; }
            Object.assign(r, p);
        }
        saveStore();
        renderRules(box);
    };
    box.onclick = (ev) => {
        const a = ev.target.closest('[data-a]')?.dataset.a;
        if (!a) return;
        if (a === 'add') { list.push({ id: newId(), name: '', regex: false, find: '', flags: '', replace: '', where: 'reply', on: true }); saveStore(); renderRules(box); }
        if (a === 'rm') {
            const i = Number(ev.target.closest('.bzp-rule').dataset.i);
            if (!confirm(t('刪掉這條？'))) return;
            list.splice(i, 1); saveStore(); renderRules(box);
        }
        if (a === 'c8') {
            try {
                const { n, off } = importChatu8Rules(list);
                saveStore(); renderRules(box);
                msg(n ? `搬了 ${n} 條（正文替換那張詞表不搬）` : '智繪姬裡沒有可以搬的');
            } catch (e) { msg('❌ ' + e.message); }
        }
        if (a === 'st') box.querySelector('[data-f="file"]').click();
    };
    box.querySelector('[data-f="file"]').addEventListener('change', async (ev) => {
        let n = 0, off = 0;
        try {
            for (const f of ev.target.files) {
                const j = JSON.parse((await f.text()).replace(/^\uFEFF/, ''));
                for (const e of [j].flat()) {
                    if (!e?.findRegex) continue;
                    off += pushRule(list, { regex: true, ...stRegex(e.findRegex), replace: e.replaceString || '', name: e.scriptName || f.name, on: !e.disabled }, ruleImportWhere) ? 1 : 0;
                    n++;
                }
            }
            saveStore(); renderRules(box);
            msg(n ? `導入了 ${n} 條` : '檔案裡沒有正則');
        } catch (e) {
            msg('❌ 讀不了這個檔：' + e.message);
        }
        ev.target.value = '';
    });
    localizeLive(box);
}

// ---------- 📇 角色外貌檔案（2.28.0，柏寶繪那種預設用） ----------

const openProfiles = new Set();
const UI_LABEL = { sex: '性別', hair: '頭髮', eyes: '眼睛', skin: '膚色', body: '體型', extra: '特徵', outfit: '固定服裝', fandom: '同人身份' };     // 打開著的（重畫畫面時保持）

function renderProfiles(box) {
    const b = profileBook();
    const key = cardKey();
    const ctx = stx();
    const card = key ? (b.cards[key] ??= []) : null;
    const one = (p, scope, i) => {
        const f = p.fields || {};
        const id = `${scope}:${p.name}`;
        const brief = [f.hair, f.eyes].filter(Boolean).join('・');
        return `
        <details class="bzp-prof" data-scope="${scope}" data-i="${i}" ${openProfiles.has(id) ? 'open' : ''}>
            <summary>${p.locked ? '🔒' : '📇'} <b data-raw>${esc(p.name || '（沒名字）')}</b> <span class="bzp-hint" data-raw>${esc(brief)}</span>${p.by === 'ai' ? ' <span class="bzp-hint">・模型建的</span>' : ''}</summary>
            <div class="bzp-prof-grid">
                <label>名字</label><input type="text" class="baozi-search" data-f="name" value="${esc(p.name)}" data-raw>
                ${PROFILE_FIELDS.map(([k]) => `<label>${UI_LABEL[k]}</label><input type="text" class="baozi-search" data-k="${k}" value="${esc(f[k] || '')}" data-raw>`).join('')}
            </div>
            <div class="bzp-label">英文描述（nl）</div>
            <textarea data-f="nl" rows="2" data-raw>${esc(p.nl || '')}</textarea>
            <div class="bzp-actions">
                <button data-a="lock">${p.locked ? '🔓 解鎖（變回這張卡的）' : '🔒 鎖定（每張卡都用，模型改不動）'}</button>
                <button data-a="rm">🗑️</button>
            </div>
        </details>`;
    };
    box.innerHTML = `
        <div class="baozi-setup-hint">「柏寶繪」那種預設用的：模型會自己幫新出場的角色建檔、報告染髮剪髮這種永久變化，寫 tag 時照抄這裡的外貌。全部都能自己改。
        🔒 鎖定的每張卡都用、模型改不動（例如你自己）；沒鎖的照角色卡分開記。只寫不會變的（髮色髮型、瞳色、體型、標誌特徵），衣服動作讓模型照正文寫。</div>
        <div class="bzp-label">🔒 鎖定的（每張卡都用）</div>
        ${b.global.map((p, i) => one(p, 'global', i)).join('') || '<div class="baozi-setup-hint">還沒有</div>'}
        ${card ? `<div class="bzp-label">這張卡（<span data-raw>${esc(ctx?.name2 || key)}</span>）</div>
            ${card.map((p, i) => one(p, 'card', i)).join('') || '<div class="baozi-setup-hint">還沒有（用柏寶繪寫一次 tag，模型就會幫在場的角色建檔）</div>'}`
        : '<div class="baozi-setup-hint">開一個聊天，就看得到這張卡的檔案</div>'}
        <div class="bzp-actions">
            ${card ? '<button data-a="add" data-scope="card">＋ 這張卡加一個</button>' : ''}
            <button data-a="add" data-scope="global">＋ 加一個鎖定的</button>
        </div>`;
    const arrOf = (scope) => (scope === 'card' ? card : b.global);
    const itemOf = (el) => {
        const row = el.closest('.bzp-prof');
        return row ? { row, list: arrOf(row.dataset.scope), i: Number(row.dataset.i) } : null;
    };
    box.oninput = (ev) => {
        const it = itemOf(ev.target);
        if (!it) return;
        const p = it.list[it.i];
        if (ev.target.dataset.k) {
            p.fields ??= {};
            const v = ev.target.value.trim();
            if (v) p.fields[ev.target.dataset.k] = v; else delete p.fields[ev.target.dataset.k];
        } else if (ev.target.dataset.f) {
            p[ev.target.dataset.f] = ev.target.dataset.f === 'name' ? ev.target.value.trim() : ev.target.value;
        }
        delete p.by;
        saveStore();
    };
    if (!box.dataset.toggleOn) box.addEventListener('toggle', (ev) => {
        const row = ev.target.closest?.('.bzp-prof');
        if (!row) return;
        const bk = profileBook();
        const p = (row.dataset.scope === 'card' ? bk.cards[cardKey()] : bk.global)?.[Number(row.dataset.i)];
        const id = `${row.dataset.scope}:${p?.name}`;
        if (row.open) openProfiles.add(id); else openProfiles.delete(id);
    }, true);
    box.dataset.toggleOn = '1';
    box.onclick = (ev) => {
        const btn = ev.target.closest('[data-a]');
        if (!btn) return;
        const a = btn.dataset.a;
        if (a === 'add') {
            const scope = btn.dataset.scope;
            const p = { name: '', locked: scope === 'global', fields: {}, nl: '' };
            arrOf(scope).push(p);
            openProfiles.add(`${scope}:`);
            saveStore();
            renderProfiles(box);
            return;
        }
        const it = itemOf(btn);
        if (!it) return;
        const p = it.list[it.i];
        if (a === 'rm') {
            if (!confirm(t(`刪掉「${p.name || '這個'}」的檔案？`))) return;
            it.list.splice(it.i, 1);
        }
        if (a === 'lock') {
            if (!p.locked && !String(p.name || '').trim()) { globalThis.toastr?.warning?.(t('先填名字')); return; }
            it.list.splice(it.i, 1);
            p.locked = !p.locked;
            if (p.locked) b.global.push(p);
            else if (card) card.push(p);
            else { p.locked = true; b.global.push(p); }
            openProfiles.add(`${p.locked ? 'global' : 'card'}:${p.name}`);
        }
        saveStore();
        renderProfiles(box);
    };
    localizeLive(box);
}

/** 從智繪姬「角色管理」挑一個：連過去（不複製），之後在智繪姬改了包子也跟著。 */
function pickChatu8Character(arr, onDone) {
    document.getElementById('bzp-modal')?.remove();
    const chars = chatu8Characters();
    const m = document.createElement('div');
    m.id = 'bzp-modal';
    m.className = 'bzp-modal';
    m.innerHTML = `<div class="bzp-modal-card">
        <div class="bzp-modal-title">🎭 智繪姬的角色</div>
        <div class="bzp-hint">選了就連過去：名字可以改成這張卡裡叫他的名字（副 API 會寫 $名字$）</div>
        <div class="bzp-c8-list">${chars.map((c, i) => `
            <div class="bzp-c8" data-n="${i}">
                <b data-raw>${esc(c.name)}</b>${c.key !== c.name ? ` <span class="bzp-hint" data-raw>（${esc(c.key)}）</span>` : ''}
                <div class="bzp-hint" data-raw>${esc((c.sfw || '').slice(0, 90))}${c.nsfw ? '　🔞' : ''}</div>
            </div>`).join('')}</div>
        <div class="bzp-actions"><button data-close>✕</button></div>
    </div>`;
    document.body.appendChild(m);
    localizeLive(m);
    m.addEventListener('click', (ev) => {
        if (ev.target === m || ev.target.closest('[data-close]')) { m.remove(); return; }
        const row = ev.target.closest('[data-n]');
        if (!row) return;
        const c = chars[Number(row.dataset.n)];
        const same = arr.find(l => l.name.trim() === c.name);
        if (same) same.c8 = c.key;
        else arr.push({ name: c.name, c8: c.key, tags: '', nsfw: '' });
        saveStore();
        m.remove();
        onDone();
    });
}
