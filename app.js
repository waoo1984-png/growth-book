/* 《成长特训 / 成长手帐》 app.js —— 首页 → 关卡（卡片 / 你可能会问 / 通关）→ 成就 / 身体地图 / 提问箱 / 家长模式 / 图集 */
'use strict';

const LS = 'gb.v1';
const SS = 'gb.data';
const ADMIN_PIN = '8888';
const LIKE_API = 'https://jenny0109.cn/api/growth';   // Cloudflare Worker（danzi-words 同一个），按 IP 去重

let DATA = null;

let st = { done: [], chk: {}, questions: [], name: '', gender: 'b', prog: {} };
try { Object.assign(st, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) {}
if (!st.prog || typeof st.prog !== 'object') st.prog = {};
if (st.gender !== 'g') st.gender = 'b';
if (!Array.isArray(st.done)) st.done = [];
if (!st.chk || typeof st.chk !== 'object') st.chk = {};
if (!Array.isArray(st.questions)) st.questions = [];
function save() { try { localStorage.setItem(LS, JSON.stringify(st)); } catch (e) {} }

const S = { screen: 'lock', unit: null, stage: 'cards', idx: 0, anat: null, admin: false, anatOpen: false };

/* ------------------------------------------------------------------ 小工具 */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function paras(body) {
  return String(body).split('\n').filter(x => x.trim()).map(p => `<p>${esc(p)}</p>`).join('');
}
function b64buf(b64) {
  const s = atob(b64);
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
function normPw(s) {
  return String(s || '').replace(/[\uFF10-\uFF19]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/\s/g, '');
}
function cdLeft() {
  const c = +(localStorage.getItem('gb.cd') || 0);
  return Math.max(0, Math.ceil((c - Date.now()) / 1000));
}

/* ------------------------------------------------------------------ 版本 / 名字 */
function gkey() { return st.gender === 'g' ? 'g' : 'b'; }
function mode() { return (DATA && DATA.modes && (DATA.modes[gkey()] || DATA.modes.b)) || null; }
function meta() { const m = mode(); return m ? m.meta : { title: '成长特训', subtitle: '', welcome: '', final_line: '', cert_title: '', cert_body: '', cert_sign: '' }; }
function units() { const m = mode(); return m ? m.units : []; }
function nm() { return String(st.name || '').trim() || (gkey() === 'g' ? '小仙女' : '特种兵'); }
function tpl(s) { return String(s == null ? '' : s).split('{name}').join(nm()); }

function setGender(k) {
  k = (k === 'g') ? 'g' : 'b';
  const cur = gkey();
  if (k === cur) return;
  st.prog[cur] = { done: st.done, chk: st.chk };
  st.gender = k;
  const p = st.prog[k] || { done: [], chk: {} };
  st.done = p.done || [];
  st.chk = p.chk || {};
  save();
  S.admin = S.admin;
  render();
  window.scrollTo(0, 0);
}

function nextUnit() {
  const U = units();
  for (const u of U) {
    if (!st.done.includes(u.id)) return (u.id === 1 || st.done.includes(u.id - 1)) ? u : null;
  }
  return null;
}

/* ------------------------------------------------------------------ 解锁 */
async function unlock(pwd) {
  const enc = window.__ENC;
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pwd), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: b64buf(enc.salt), iterations: enc.iter, hash: 'SHA-256' },
    km, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64buf(enc.iv) }, key, b64buf(enc.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}

async function doUnlock() {
  const inp = document.getElementById('pw');
  const msg = document.getElementById('lockmsg');
  const pw = normPw(inp ? inp.value : '');
  if (cdLeft() > 0) { if (msg) msg.textContent = `输错太多啦，${cdLeft()} 秒后再试`; return; }
  if (!pw) { if (msg) msg.textContent = '先输入密码'; return; }
  if (!(window.crypto && window.crypto.subtle)) {
    if (msg) msg.textContent = '这个页面不是 https 打开，浏览器不给解密——请用 https://' + location.host + ' 打开';
    return;
  }
  if (msg) msg.textContent = '解锁中…';
  try {
    const data = await unlock(pw);
    DATA = data;
    try { sessionStorage.setItem(SS, JSON.stringify(data)); } catch (e) {}
    localStorage.setItem('gb.n', '0');
    localStorage.setItem('gb.cd', '0');
    S.screen = 'home';
    render();
  } catch (e) {
    if (e && e.name && e.name !== 'OperationError') {
      if (msg) msg.textContent = '解锁出错：' + e.name + '（截图告诉爸爸）';
      return;
    }
    let n = (+(localStorage.getItem('gb.n') || 0)) + 1;
    if (n >= 5) {
      localStorage.setItem('gb.cd', String(Date.now() + 30000));
      localStorage.setItem('gb.n', '0');
      if (msg) msg.textContent = `输错 5 次了，${cdLeft()} 秒后再试`;
    } else {
      localStorage.setItem('gb.n', String(n));
      if (msg) msg.textContent = '密码不对，再想想';
    }
    const box = document.querySelector('.lockbox');
    if (box) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }
  }
}

/* ------------------------------------------------------------------ 视图 */
function viewLock() {
  const cd = cdLeft();
  const t = DATA ? tpl(meta().title) : '成长特训';
  const sub = DATA ? tpl(meta().subtitle) : '';
  return `<div class="lock">
    <img class="lock-badge" src="img/badge8.png" alt="">
    <div class="kicker">GAME FOR GROWTH</div>
    <h1>${esc(t)}</h1>
    <div class="lock-sub">${esc(sub)}</div>
    <div class="lockbox">
      <input id="pw" type="password" inputmode="numeric" maxlength="16" placeholder="密码" autocomplete="off">
      <button class="btn primary" data-act="unlock" ${cd ? 'disabled' : ''}>进入</button>
    </div>
    <div class="lockmsg" id="lockmsg">${cd ? `输错太多啦，${cd} 秒后再试` : ''}</div>
  </div>`;
}

function viewHome() {
  const M = meta(), U = units(), md = mode();
  const n = st.done.length;
  const total = U.length;
  const curRank = n ? U[n - 1].rank : (md.unranked || '未定级 · 新兵');
  const nu = nextUnit();
  const curId = nu ? nu.id : -1;
  const pct = Math.round(n * 100 / total);
  const unitsHtml = U.map(u => {
    const done = st.done.includes(u.id);
    const locked = u.id > 1 && !st.done.includes(u.id - 1);
    const current = u.id === curId && !done;
    return `<button class="lvl ${done ? 'done' : ''} ${locked ? 'locked' : ''} ${current ? 'current' : ''}" data-act="open" data-arg="${u.id}">
      <span class="lvl-cover" style="background-image:url('${u.cover}')"></span>
      <span class="lvl-badge"><img src="${u.badgeimg}" alt=""></span>
      <span class="lvl-txt">
        <span class="lvl-k">第 ${u.id} 关 · ${esc(u.rank)}</span>
        <span class="lvl-t">${esc(u.title)}</span>
      </span>
      <span class="lvl-st">${done ? '✓' : (locked ? '🔒' : '›')}</span>
    </button>`;
  }).join('');

  const brand = md.logo
    ? `<img class="hp-logo" src="${md.logo}" alt="">`
    : `<span class="logo-txt">${esc(md.brand || '成长特训')}</span>`;

  const gallery = md.gallery || [];
  const galSection = gallery.length
    ? `<div class="sec-title">${esc(md.gallery_title || '图集')}</div>
       <div class="gallery">${gallery.map(g => `<img src="${g}" alt="">`).join('')}</div>
       <div class="gallery-note">${esc(md.gallery_note || '')}</div>`
    : '';

  return `<div class="topbar rise">
    ${brand}
    <div class="top-actions"><button class="topbtn" data-act="ach">🏅 成就</button><button class="topbtn" data-act="gallery">🖼 图集</button></div>
  </div>
  <div class="topnotice rise">适龄提示：10–15 岁 · 建议家长陪同阅读 · 部分插画由 AI 生成</div>
  <div class="hero rise" style="background-image:url('${md.hero}')">
    <div class="hero-in">
      <span class="hero-eyebrow">GROWTH PROGRAM · ${esc(tpl(M.subtitle))}</span>
      <h1>${esc(tpl(M.welcome))}</h1>
      <div class="hero-meta">
        <span class="hero-chip rank">◆ ${esc(curRank)}</span>
        <span class="hero-chip">${pct >= 100 ? '全部通关' : '已解锁 ' + n + ' / ' + total + ' 关'}</span>
      </div>
    </div>
  </div>
  <div class="progwrap rise">
    <div class="prog-head"><span class="lbl">成长进度</span><span class="pct">${pct}%</span></div>
    <div class="progbar"><div class="progfill" style="width:${pct}%"></div></div>
    <div class="progtext"><span>${n === total ? esc(M.final_line) : '再完成 ' + (total - n) + ' 关就毕业啦'}</span><span>共 ${total} 关</span></div>
  </div>
  ${nu
    ? `<div style="margin:10px 0 4px"><button class="btn primary big" data-act="open" data-arg="${nu.id}">继续特训 · 第 ${nu.id} 关 ${esc(nu.rank)} →</button></div>`
    : `<div style="margin:10px 0 4px"><button class="btn primary big" data-act="ach">🎖 去看毕业证书</button></div>`}
  <div class="sec-title">${esc(md.map_title || '段位地图')}</div>
  <div class="levels">${unitsHtml}</div>
  <div class="sec-title">工具箱</div>
  <div class="toolgrid">
    <button class="tool" data-act="anatlist"><span class="ti">🧬</span>身体地图<small>6 张标注图</small></button>
    <button class="tool" data-act="qbox"><span class="ti">📮</span>提问箱<small>不好意思问就写这</small></button>
    <button class="tool" data-act="gallery"><span class="ti">🖼</span>${esc(md.gallery_title || '图集')}<small>点开看大图</small></button>
    <button class="tool" data-act="ach"><span class="ti">🏅</span>我的成就<small>徽章 &amp; 毕业证</small></button>
  </div>
  <div class="sos" role="note">
    <span class="si">🆘</span>
    <div class="sc">
      <div class="st">遇到危险，记住这三个号码</div>
      <div class="sd">110 报警 · 120 急救 · 12355 青少年服务热线。任何人不让你告诉爸妈、要你保密的，都要说出来。</div>
    </div>
  </div>
  ${galSection}
  <div class="foot">家庭自用学习材料，不构成医疗建议；身体不舒服请告诉爸爸妈妈并去正规医院。<br>${esc(tpl(M.title))}</div>
  <div class="parenthint">👨‍👩‍👧 家长请点下面「家长模式」<br>改名字 · 切换男孩版 / 女孩版 · 看孩子的提问</div>
  <div class="parentrow"><button class="topbtn" data-act="about">关于本页</button><button class="topbtn pbtn" data-act="admin">🔑 家长模式</button></div>
  <div class="likebox">
    <button class="btn likebtn" id="likebtn" data-act="like" ${st.liked ? 'disabled' : ''}>${st.liked ? '✅ 已点赞' : '👍 点个赞'}</button>
    <div class="likecount" id="likecount"></div>
    <div class="likehint">同一个 IP 只能点一次</div>
  </div>`;
}

function viewUnit() {
  const U = units();
  const u = U.find(x => x.id === S.unit);
  if (!u) return viewHome();

  const head = `<div class="uhead">
    <button class="btn back" data-act="home">← 返回</button>
    <div class="ukicker">第 ${u.id} 关 · ${esc(u.rank)}</div>
    <h1 class="utitle">${esc(u.title)}</h1>
    <p class="utag">${esc(u.tagline)}</p>
  </div>
  <div class="ucover"><img src="${u.cover}" alt=""></div>`;

  if (S.stage === 'cards') {
    const total = u.cards.length;
    const i = Math.max(0, Math.min(S.idx, total - 1));
    const c = u.cards[i];
    return head + `<div class="dots">${u.cards.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
      <div class="card big">
        <div class="cnum">${i + 1} / ${total}</div>
        <h2>${esc(c.title)}</h2>
        ${paras(c.body)}
      </div>
      <div class="nav">
        ${i > 0 ? '<button class="btn" data-act="prev">← 上一张</button>' : '<span></span>'}
        ${i < total - 1 ? '<button class="btn primary" data-act="next">下一张 →</button>' : '<button class="btn primary" data-act="tofaq">你可能会问 →</button>'}
      </div>
      <div class="swipe-hint">← 左右滑动也可以翻页 →</div>`;
  }

  if (S.stage === 'faq') {
    const extras = u.extra.length
      ? `<div class="sec-title">插图</div><div class="extras">${u.extra.map(e => `<img src="${e}" alt="">`).join('')}</div>`
      : '';
    const anats = u.anats.length
      ? `<div class="anatlinks">${u.anats.map(id => {
          const a = DATA.anat.find(x => x.id === id);
          return a ? `<button class="btn" data-act="anat" data-arg="${id}">🧬 ${esc(a.title)}</button>` : '';
        }).join('')}</div>`
      : '';
    let chk = '';
    if (u.chk) {
      const mine = st.chk[u.id] || [];
      chk = `<div class="chkbox"><h3>${esc(u.chk.title)}</h3><div class="chkgrid">${
        u.chk.items.map(it => `<button class="chk ${mine.includes(it) ? 'on' : ''}" data-act="chk" data-arg="${esc(it)}">${mine.includes(it) ? '✓ ' : ''}${esc(it)}</button>`).join('')
      }</div></div>`;
    }
    return head + extras + anats + chk + `<h2 class="qtitle">你可能会问</h2>
      <p class="qsub">点一下看答案，再点一下收起</p>
      ${u.faq.map(f => `<details class="qa"><summary>${esc(f.q)}</summary><div class="ans">${esc(f.a)}</div></details>`).join('')}
      <div class="finish"><button class="btn primary big" data-act="finish">完成本关，领取徽章 →</button></div>
      <div class="backcards"><button class="btn" data-act="tocards">← 再看一遍卡片</button></div>`;
  }

  // done
  const nu = U.find(x => x.id === u.id + 1);
  const allDone = st.done.length >= U.length;
  return head + `<div class="donebox">
    <div class="rankup">段位晋升</div>
    <h2>${esc(u.rank)}</h2>
    <img class="donebadge" src="${u.badgeimg}" alt="">
    <div class="badgenote">徽章 · ${esc(u.badge)} — ${esc(u.badge_note)}</div>
    <p>${allDone ? '8 关全部通关！去「我的成就」领毕业证书吧。' : '这一关你看完了。记住它，保护好自己。'}</p>
    <div class="nav">
      <button class="btn" data-act="home">回首页</button>
      ${nu ? `<button class="btn primary" data-act="open" data-arg="${nu.id}">下一关：${esc(nu.rank)} →</button>` : `<button class="btn primary" data-act="ach">看毕业证书 →</button>`}
    </div>
  </div>`;
}

function viewAnatGate() {
  return `<div class="uhead">
    <button class="btn back" data-act="home">← 返回</button>
    <div class="ukicker">身体地图</div>
    <h1 class="utitle">身体地图 · 6 张标注图</h1>
    <p class="utag">医学示意图，含生殖器官结构标注</p>
  </div>
  <div class="gatebox">
    <div class="gicon">🧬</div>
    <p>这 6 张是医学解剖示意图，图上有生殖器官的名称标注。</p>
    <p>建议由家长陪同、10 岁以上的同学一起看。</p>
    <button class="btn primary big" data-act="anatopen">我知道了，展开 6 张图 →</button>
    <div style="margin-top:8px"><button class="btn" data-act="home">先不看，返回</button></div>
  </div>`;
}

function viewAnatList() {
  if (!S.anatOpen) return viewAnatGate();
  return `<div class="uhead">
    <button class="btn back" data-act="home">← 返回</button>
    <div class="ukicker">身体地图</div>
    <h1 class="utitle">身体地图 · 6 张标注图</h1>
    <p class="utag">点开一张，图上带数字，点数字看解释</p>
  </div>
  <div class="anatlist">${DATA.anat.map(a =>
    `<button class="btn" data-act="anat" data-arg="${a.id}">${esc(a.title)}<br><span style="color:var(--dim2);font-weight:400;font-size:13px">${esc(a.sub)}</span></button>`).join('')}</div>`;
}

function viewAnat() {
  if (!S.anatOpen) return viewAnatGate();
  const list = DATA.anat;
  let i = list.findIndex(x => x.id === S.anat);
  if (i < 0) i = 0;
  const a = list[i];
  const pins = a.pins || [];
  return `<div class="uhead">
    <button class="btn back" data-act="anatlist">← 返回身体地图</button>
    <div class="ukicker">身体地图 · ${i + 1} / ${list.length}</div>
    <h1 class="utitle">${esc(a.title)}</h1>
    <p class="utag">${esc(a.sub)}</p>
  </div>
  <div class="fig" id="thefig"><img src="${a.img}" alt="">
    ${pins.map(p => `<button class="pin" data-act="pin" data-arg="${p.n}" style="left:${p.x}%;top:${p.y}%">${p.n}</button>`).join('')}
  </div>
  ${a.cycle ? `<div class="cycle">${a.cycle.map(c => `<div><b>${esc(c.h)}</b>${esc(c.d)}</div>`).join('')}</div>` : ''}
  ${pins.length ? `<ol class="legend" id="legen">${pins.map(p => `<li data-pin="${p.n}"><span class="num">${p.n}</span><span><b>${esc(p.name)}</b><span class="ds">${esc(p.desc)}</span></span></li>`).join('')}</ol>` : ''}
  <div class="anatnav">
    <button class="btn" data-act="anatprev" ${i === 0 ? 'disabled' : ''}>← 上一张</button>
    <button class="btn" data-act="anatnext" ${i === list.length - 1 ? 'disabled' : ''}>下一张 →</button>
  </div>`;
}

function viewAbout() {
  return `<div class="uhead">
    <button class="btn back" data-act="home">← 返回</button>
    <div class="ukicker">ABOUT</div>
    <h1 class="utitle">关于本页</h1>
    <p class="utag">一份家庭自编的青春期健康教育材料</p>
  </div>
  <div class="card big">
    <h2>这是什么</h2>
    ${paras(
      '· 家庭自编：家长为孩子整理编写，供家庭内部和亲友家庭学习使用。\n' +
      '· 免费、无商业：不收费、无广告、没有会员，不做任何商业推广。\n' +
      '· 不收集个人信息：没有账号、没有统计、没有 Cookie，学习进度只存在你自己的设备上。\n' +
      '· 非医疗建议：只做健康教育科普；身体不舒服请告诉爸爸妈妈，去正规医院看医生。\n' +
      '· 适龄 10–15 岁，建议家长陪同阅读。\n' +
      '· 插画由 AI 生成（MOSS 模型），只作示意。\n' +
      '· 引用的法律条文依公开资料整理，如有出入，以官方发布为准。'
    )}
  </div>`;
}

function viewAch() {
  const U = units(), M = meta();
  const total = U.length;
  const n = st.done.length;
  const all = n >= total;
  return `<div class="uhead">
    <button class="btn back" data-act="home">← 返回</button>
    <div class="ukicker">ACHIEVEMENTS</div>
    <h1 class="utitle">我的成就</h1>
    <p class="utag">已通关 ${n} / ${total}</p>
  </div>
  <div class="badges">${U.map(u => {
    const done = st.done.includes(u.id);
    return `<div class="bdg ${done ? '' : 'off'}"><img src="${u.badgeimg}" alt=""><div class="bn">${esc(u.badge)}</div><div class="br">${done ? esc(u.rank) : '未解锁'}</div></div>`;
  }).join('')}</div>
  ${all
    ? `<div class="cert"><div class="cert-k">${esc(M.cert_title)}</div><h2>${esc(tpl(M.cert_body))}</h2><div class="cert-line">${esc(M.cert_sign)} · ${new Date().toLocaleDateString('zh-CN')}</div></div>`
    : `<div class="certlock">看完 8 关，就能拿到「${esc(M.cert_title)}」</div>`}
  <div class="achlinks">
    <button class="btn" data-act="qbox">📮 提问箱</button>
    <button class="btn" data-act="anatlist">🧬 身体地图</button>
    <button class="btn" data-act="admin">家长模式</button>
  </div>`;
}

function viewQbox() {
  const qs = st.questions.slice().reverse();
  return `<div class="uhead">
    <button class="btn back" data-act="home">← 返回</button>
    <div class="ukicker">提问箱</div>
    <h1 class="utitle">有问题想问？</h1>
    <p class="utag">不好意思开口的、没看懂的、想不通的——写在这儿。只存在这台设备上，家长用「家长模式」能看到。</p>
  </div>
  <textarea class="qbox" id="qtext" placeholder="写你想问的…"></textarea>
  <div style="display:flex;gap:8px;margin-top:8px;align-items:center">
    <button class="btn primary" data-act="qsend">放进提问箱</button>
    <span id="qmsg" style="color:var(--dim);font-size:14px"></span>
  </div>
  <div class="sec-title">我提过的</div>
  ${qs.length
    ? `<ul class="qlist">${qs.map(q => `<li><div>${esc(q.t)}</div><div class="qt">${esc(q.ts)}</div></li>`).join('')}</ul>`
    : `<p style="color:var(--dim2)">还没提过问题。</p>`}`;
}

function viewAdmin() {
  if (!S.admin) {
    return `<div class="uhead">
      <button class="btn back" data-act="home">← 返回</button>
      <div class="ukicker">家长模式</div>
      <h1 class="utitle">输入家长 PIN</h1>
    </div>
    <div class="lockbox">
      <input id="pin" type="password" inputmode="numeric" maxlength="8" placeholder="PIN" autocomplete="off">
      <button class="btn primary" data-act="adminpin">进入</button>
    </div>
    <div class="lockmsg" id="pinmsg"></div>`;
  }
  const U = units();
  const rows = U.map(u => `<div class="adm-row"><span>第 ${u.id} 关 · ${esc(u.rank)}</span><span class="${st.done.includes(u.id) ? 'ok' : 'no'}">${st.done.includes(u.id) ? '✓ 已通关' : '— 未通关'}</span></div>`).join('');
  const qs = st.questions.slice().reverse();
  const g = gkey();
  return `<div class="uhead">
    <button class="btn back" data-act="home">← 返回</button>
    <div class="ukicker">家长模式</div>
    <h1 class="utitle">家长面板</h1>
  </div>
  <div class="sec-title">孩子的名字</div>
  <div class="admname">
    <input id="admname" type="text" maxlength="12" placeholder="例如：小明" value="${esc(st.name || '')}" autocomplete="off">
    <button class="btn primary" data-act="savename">保存</button>
  </div>
  <div class="admhint">会显示在首页欢迎语、毕业证书和《给{名字}的话》里。留空就用默认称呼（${g === 'g' ? '小仙女' : '特种兵'}）。</div>
  <div class="sec-title">版本（两版进度分开保存）</div>
  <div class="achlinks">
    <button class="btn ${g === 'b' ? 'primary' : ''}" data-act="gender" data-arg="b">男孩版 · 成长特训</button>
    <button class="btn ${g === 'g' ? 'primary' : ''}" data-act="gender" data-arg="g">女孩版 · 成长手帐</button>
  </div>
  <div class="admhint">男孩版：段位闯关 + 男孩身体内容。女孩版：粉色手帐风 + 女孩青春期内容（月经、乳房发育…）。</div>
  <div class="sec-title">进度（${st.done.length} / ${U.length}）</div>${rows}
  <div class="sec-title">提问箱（${st.questions.length}）</div>
  ${qs.length ? `<ul class="qlist">${qs.map(q => `<li><div>${esc(q.t)}</div><div class="qt">${esc(q.ts)}</div></li>`).join('')}</ul>` : `<p style="color:var(--dim2)">还没有提问。</p>`}
  <div class="warnbox">重置会清空当前版本的全部通关进度和「我的变化」勾选（提问箱保留）。</div>
  <div class="achlinks">
    <button class="btn" data-act="reset">重置进度</button>
    <button class="btn" data-act="adminexit">退出家长模式</button>
  </div>`;
}

function viewGallery() {
  const md = mode();
  const imgs = (md.gallery || []);
  return `<div class="uhead">
    <button class="btn back" data-act="home">← 返回</button>
    <div class="ukicker">GALLERY</div>
    <h1 class="utitle">${esc(md.gallery_title || '图集')}</h1>
    <p class="utag">${esc(md.gallery_note || '')}</p>
  </div>
  <div class="galstack">
    <img src="${md.hero}" alt="">
    ${imgs.map(g => `<img src="${g}" alt="">`).join('')}
  </div>`;
}

/* ------------------------------------------------------------------ 动作表 */
const ACT = {
  unlock: () => { doUnlock(); },
  home: () => { S.screen = 'home'; S.unit = null; render(); window.scrollTo(0, 0); },
  open: (id) => {
    const uid = +id;
    const u = units().find(x => x.id === uid);
    if (!u) return;
    if (uid > 1 && !st.done.includes(uid - 1)) { alert('先完成上一关，才解锁这一关～'); return; }
    S.screen = 'unit'; S.unit = uid; S.stage = 'cards'; S.idx = 0;
    render(); window.scrollTo(0, 0);
  },
  prev: () => { S.idx = Math.max(0, S.idx - 1); render(); window.scrollTo(0, 0); },
  next: () => {
    const u = units().find(x => x.id === S.unit);
    if (u && S.idx < u.cards.length - 1) { S.idx++; render(); window.scrollTo(0, 0); }
  },
  tofaq: () => { S.stage = 'faq'; render(); window.scrollTo(0, 0); },
  tocards: () => { S.stage = 'cards'; S.idx = 0; render(); window.scrollTo(0, 0); },
  finish: () => {
    if (S.unit && !st.done.includes(S.unit)) st.done.push(S.unit);
    save();
    S.stage = 'done';
    render(); window.scrollTo(0, 0);
  },
  chk: (txt) => {
    const uid = S.unit;
    const arr = st.chk[uid] || (st.chk[uid] = []);
    const k = arr.indexOf(txt);
    if (k >= 0) arr.splice(k, 1); else arr.push(txt);
    save(); render();
  },
  anatopen: () => { S.anatOpen = true; render(); window.scrollTo(0, 0); },
  about: () => { S.screen = 'about'; render(); window.scrollTo(0, 0); },
  anat: (id) => { S.screen = 'anat'; S.anat = id; render(); window.scrollTo(0, 0); },
  anatlist: () => { S.screen = 'anatlist'; render(); window.scrollTo(0, 0); },
  anatprev: () => {
    const i = DATA.anat.findIndex(x => x.id === S.anat);
    if (i > 0) { S.anat = DATA.anat[i - 1].id; render(); window.scrollTo(0, 0); }
  },
  anatnext: () => {
    const i = DATA.anat.findIndex(x => x.id === S.anat);
    if (i < DATA.anat.length - 1) { S.anat = DATA.anat[i + 1].id; render(); window.scrollTo(0, 0); }
  },
  pin: (n) => {
    const f = document.getElementById('thefig'), lg = document.getElementById('legen');
    if (!f) return;
    const pin = f.querySelector(`.pin[data-arg="${n}"]`);
    const li = lg ? lg.querySelector(`li[data-pin="${n}"]`) : null;
    const wasOn = pin && pin.classList.contains('on');
    f.querySelectorAll('.pin').forEach(x => x.classList.remove('on'));
    if (lg) lg.querySelectorAll('li').forEach(x => x.classList.remove('on'));
    if (!wasOn && pin) {
      pin.classList.add('on');
      if (li) { li.classList.add('on'); li.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    }
  },
  ach: () => { S.screen = 'ach'; render(); window.scrollTo(0, 0); },
  qbox: () => { S.screen = 'qbox'; render(); window.scrollTo(0, 0); },
  qsend: () => {
    const ta = document.getElementById('qtext');
    const t = ta ? ta.value.trim() : '';
    const msg = document.getElementById('qmsg');
    if (!t) { if (msg) msg.textContent = '先写点什么'; return; }
    st.questions.push({ t, ts: new Date().toLocaleString('zh-CN') });
    save();
    render(); window.scrollTo(0, 0);
  },
  gallery: () => { S.screen = 'gallery'; render(); window.scrollTo(0, 0); },
  admin: () => { S.screen = 'admin'; S.admin = false; render(); window.scrollTo(0, 0); },
  adminpin: () => {
    const inp = document.getElementById('pin');
    const msg = document.getElementById('pinmsg');
    const v = inp ? inp.value.trim() : '';
    if (v === ADMIN_PIN) { S.admin = true; render(); window.scrollTo(0, 0); }
    else if (msg) msg.textContent = 'PIN 不对';
  },
  adminexit: () => { S.admin = false; S.screen = 'home'; render(); window.scrollTo(0, 0); },
  savename: () => {
    const inp = document.getElementById('admname');
    st.name = inp ? inp.value.trim().slice(0, 12) : '';
    save(); render();
  },
  gender: (k) => { setGender(k); },
  like: () => {
    if (st.liked) return;
    const b = document.getElementById('likebtn'), el = document.getElementById('likecount');
    if (b) b.disabled = true;
    fetch(LIKE_API + '/like', { method: 'POST' }).then(r => r.json()).then(j => {
      st.liked = true; save();
      if (b) { b.textContent = '✅ 已点赞'; b.disabled = true; }
      if (el) el.textContent = likeText(j.count || 0, j.added ? '谢谢你的赞！' : '这个 IP 已经点过啦');
    }).catch(() => {
      if (b) b.disabled = false;
      if (el) el.textContent = '点赞失败，稍后再试';
    });
  },
  reset: () => {
    if (confirm('确定清空当前版本的全部进度？不能撤销。')) {
      st.done = []; st.chk = {}; save();
      S.admin = false; S.screen = 'home'; render(); window.scrollTo(0, 0);
    }
  }
};

/* ------------------------------------------------------------------ 渲染 & 事件 */
function viewFor() {
  switch (S.screen) {
    case 'lock': return viewLock();
    case 'home': return viewHome();
    case 'unit': return viewUnit();
    case 'anat': return viewAnat();
    case 'anatlist': return viewAnatList();
    case 'about': return viewAbout();
    case 'ach': return viewAch();
    case 'qbox': return viewQbox();
    case 'admin': return viewAdmin();
    case 'gallery': return viewGallery();
    default: return viewLock();
  }
}

function likeText(n, extra) {
  const base = n > 0 ? `已有 ${n} 人点过赞` : '还没有人点过赞';
  return extra ? base + ' · ' + extra : base;
}

function loadLikes() {
  const el = document.getElementById('likecount');
  if (!el) return;
  fetch(LIKE_API + '/likes?check=1', { cache: 'no-store' }).then(r => r.json()).then(j => {
    if (j && j.liked) st.liked = true;
    const b = document.getElementById('likebtn');
    if (b && st.liked) { b.textContent = '✅ 已点赞'; b.disabled = true; }
    el.textContent = likeText(j.count || 0, st.liked ? '你已经点过啦' : '');
  }).catch(() => { el.textContent = '点赞服务暂时连不上'; });
}

function afterRender() {
  if (S.screen === 'home') loadLikes();
  if (S.screen === 'lock') {
    const pw = document.getElementById('pw');
    if (pw) {
      pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') doUnlock(); });
      if (cdLeft() === 0) { try { pw.focus(); } catch (e) {} }
    }
  }
  if (S.screen === 'admin' && !S.admin) {
    const pin = document.getElementById('pin');
    if (pin) {
      pin.addEventListener('keydown', (e) => { if (e.key === 'Enter') ACT.adminpin(); });
      try { pin.focus(); } catch (e) {}
    }
  }
  // 卡片左右滑动翻页
  if (S.screen === 'unit' && S.stage === 'cards') {
    const card = document.querySelector('.card.big');
    if (card) {
      let sx = 0, sy = 0, tracking = false;
      card.addEventListener('touchstart', (e) => {
        const t = e.changedTouches[0]; sx = t.clientX; sy = t.clientY; tracking = true;
      }, { passive: true });
      card.addEventListener('touchend', (e) => {
        if (!tracking) return; tracking = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - sx, dy = t.clientY - sy;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0) ACT.next(); else ACT.prev();
        }
      }, { passive: true });
    }
  }
}

function render() {
  const app = document.getElementById('app');
  const g = gkey();
  document.body.classList.toggle('g', g === 'g');
  const md = mode();
  const tc = document.querySelector('meta[name="theme-color"]');
  if (tc && md) tc.setAttribute('content', md.theme || '#0b131c');
  app.innerHTML = viewFor();
  afterRender();
  try {
    document.title = (String(st.name || '').trim()) ? tpl(meta().title) : '成长特训';
  } catch (e) {}
}

document.addEventListener('click', (e) => {
  if (e.target.closest('#toTop')) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const li = e.target.closest('li[data-pin]');
  if (li && S.screen === 'anat') { ACT.pin(li.dataset.pin); return; }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const fn = ACT[b.dataset.act];
  if (fn) fn(b.dataset.arg, b);
});

// 回到顶部按钮：滚动超过一屏显示
window.addEventListener('scroll', () => {
  const btn = document.getElementById('toTop');
  if (btn) btn.classList.toggle('show', window.scrollY > 480);
}, { passive: true });

/* ------------------------------------------------------------------ 启动 */
(function init() {
  try {
    if (window.__DATA) { DATA = window.__DATA; S.screen = 'home'; }
    else {
      const cached = sessionStorage.getItem(SS);
      if (cached) { DATA = JSON.parse(cached); S.screen = 'home'; }
    }
  } catch (e) {}
  if (!DATA) S.screen = 'lock';
  // 常驻「回到顶部」按钮
  const topBtn = document.createElement('button');
  topBtn.id = 'toTop'; topBtn.type = 'button'; topBtn.setAttribute('aria-label', '回到顶部'); topBtn.textContent = '↑';
  document.body.appendChild(topBtn);
  render();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
})();
