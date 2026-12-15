/* =====================================================================
 * Library-Cloud — frontend/js/i18n.js
 * Site-wide bilingual UI (English ⇄ 简体中文).
 * English UI strings are used directly as dictionary keys: t('Sign in')
 * returns the key itself in English mode, its Chinese mapping in zh mode,
 * and unknown keys fall back to the original string. t() reads the
 * reactive Lang.lang, so every template that renders t(...) re-renders
 * when the language toggles. tb() translates backend business messages
 * at the toast boundary (session.js callResult).
 * ===================================================================== */

  /* ---------- reactive language store (persisted) ---------- */
  const Lang = Vue.reactive({ lang: (function(){ try{ return localStorage.getItem('lc-lang') || 'en'; }catch(e){ return 'en'; } })() });
  function setLang(l){
    Lang.lang = l;
    try{ localStorage.setItem('lc-lang', l); }catch(e){}
    try{ document.documentElement.lang = (l==='zh') ? 'zh-CN' : 'en'; }catch(e){}
  }
  function toggleLang(){ setLang(Lang.lang==='zh' ? 'en' : 'zh'); }

  /* ---------- core translator ----------
   * t('Sign in')                          -> plain string
   * t('{n} available', {n: b.available})  -> {name} interpolation
   */
  function t(s, vars){
    let out = s;
    if(Lang.lang==='zh'){ const v = I18N_ZH[s]; if(v!=null) out = v; }
    if(vars){ for(const k in vars){ out = String(out).split('{'+k+'}').join(vars[k]); } }
    return out;
  }

  /* ---------- backend business messages -> zh (used at toast boundary) ---------- */
  const BACKEND_ZH_EXACT = {
    'Invalid username or password': '用户名或密码错误',
    'You can only return your own loans': '只能归还本人的借阅记录',
    'Renewal limit reached': '已达续借次数上限',
    'Loan persistence failed; stock compensated': '借阅入库失败，库存已回补',
    'loan not found': '借阅记录不存在',
    'Circuit open: returning degraded OrderVO': '熔断开启：返回降级 OrderVO',
    'success': '成功'
  };
  const BACKEND_ZH_CODE = {
    A0401: '未授权 — 令牌缺失、过期或被篡改',
    A0403: '需要管理员角色',
    B0101: '读者不存在',
    B0102: '账户已被冻结',
    B0201: '图书不存在',
    B0202: '库存不足',
    B0301: '达到借阅上限',
    B0302: '您已持有此书未归还',
    B0401: '逾期图书不可续借',
    B0402: '借阅已归还',
    S0501: '请求过于频繁（流控）',
    S0502: '降级响应（fallback）',
    E0500: '内部错误'
  };
  function tb(msg, code){
    if(Lang.lang!=='zh') return msg;
    const m = String(msg||'');
    if(BACKEND_ZH_EXACT[m]!=null) return BACKEND_ZH_EXACT[m];
    if(m.indexOf('Borrow limit reached')===0) return '达到借阅上限' + m.slice('Borrow limit reached'.length);
    if(code && BACKEND_ZH_CODE[code]!=null && m===CODE_MSG[code]) return BACKEND_ZH_CODE[code];
    if(code && BACKEND_ZH_CODE[code]!=null && !m) return BACKEND_ZH_CODE[code];
    return m;
  }

  /* ---------- zh dictionary (English string -> 简体中文) ---------- */
  const I18N_ZH = {

    /* ---- language switcher ---- */
    'Language / 语言': 'Language / 语言',

    /* ---- shell / nav ---- */
    'Home': '首页',
    'Catalogue': '图书目录',
    'My Loans': '我的借阅',
    'Admin · Books': '管理 · 图书',
    'Admin · Readers': '管理 · 读者',
    'Governance Lab': '治理实验室',
    'Sign in': '登录',
    'Sign out': '退出登录',
    'Signed out': '已退出登录',
    'visitor': '访客',
    '{n} active': '在借 {n} 本',
    'guests browse free': '访客可自由浏览',
    'Book Catalogue': '图书目录',
    'Admin · Books & Stock': '管理 · 图书与库存',

    /* ---- home ---- */
    'Distributed library · live microservice simulation': '分布式图书馆 · 微服务实时仿真',
    'Your library,': '你的图书馆，',
    'in the cloud': '云端之上',
    '.': '。',
    'Borrow, renew and return books through a real distributed pipeline — an API gateway with JWT auth, service discovery, load balancing, flow control, circuit breaking and Redis caching — all running live in your browser. No account needed to browse the shelf.':
      '借阅、续借与归还图书，全程经过真实的分布式流水线 —— 带 JWT 认证的 API 网关、服务发现、负载均衡、流控、熔断与 Redis 缓存 —— 全部在你的浏览器中实时运行。浏览书架无需注册账号。',
    'Browse the catalogue →': '浏览图书目录 →',
    'My loans': '我的借阅',
    'Titles': '馆藏书名',
    'Copies on shelf': '在架副本',
    'Available now': '当前可借',
    'Active loans': '进行中借阅',
    'Readers': '读者数',
    'Services UP': '在线服务',
    'On the shelf now': '现在在架',
    'View all {n} titles →': '查看全部 {n} 本藏书 →',
    'Request path — every click travels the whole pipeline': '请求链路 — 每一次点击都走完整流水线',
    'Browser SPA': '浏览器 SPA',
    'Vue 3 + Element Plus · single page, no build step': 'Vue 3 + Element Plus · 单页应用，无需构建',
    'Gateway :7000': '网关 :7000',
    'Loan :8091': '借阅服务 :8091',
    'Orchestrator · business rules · Sentinel resources': '编排器 · 业务规则 · Sentinel 资源',
    'Reader :8071/:8072': '读者服务 :8071/:8072',
    'Auth + profiles · 2 instances behind LoadBalancer': '认证 + 资料 · LoadBalancer 后双实例',
    'Book :8081': '图书服务 :8081',
    'Catalogue + stock · Redis-cached details': '目录 + 库存 · 详情走 Redis 缓存',
    'Nacos · discovery + config :8848': 'Nacos · 注册发现 + 配置 :8848',
    'Redis · Spring Cache :6379': 'Redis · Spring 缓存 :6379',
    'Sentinel · flow + circuit :8858': 'Sentinel · 限流 + 熔断 :8858',
    'Open Library · covers + import': 'Open Library · 封面 + 导入',
    'For guests': '访客专区',
    'Browse and search the whole catalogue without an account. Open any book for stock, shelf location and its live Redis cache state.':
      '无需账号即可浏览与检索全部图书。点开任意图书可查看库存、架位与实时 Redis 缓存状态。',
    'Open the catalogue →': '打开图书目录 →',
    'For readers': '读者专区',
    'Sign in to borrow available copies, renew loans (up to 2 × 15 days) and return anytime. Business rules BR-1…BR-8 guard every step.':
      '登录后可借阅在架图书、续借（最多 2 次 × 15 天）并随时归还。业务规则 BR-1…BR-8 守护每一步。',
    'My loans →': '我的借阅 →',
    'Sign in →': '登录 →',
    'For admins': '管理员专区',
    'Manage books and stock, run the overdue scan, hot-push Nacos config and fire Sentinel flow/circuit demos in the Governance Lab.':
      '管理图书与库存、执行逾期扫描、热推送 Nacos 配置，并在治理实验室演示 Sentinel 限流与熔断。',
    'Open the Governance Lab →': '打开治理实验室 →',

    /* ---- catalogue ---- */
    'Search the shelf and borrow an available copy — the borrow flow crosses gateway → loan → reader → book (Feign). Guests browse freely.':
      '检索书架并借阅可借副本 —— 借阅流程跨越 网关 → 借阅服务 → 读者服务 → 图书服务（Feign）。访客可自由浏览。',
    'Browsing as guest · sign in to borrow': '访客模式浏览 · 登录后可借阅',
    'Title / author / category / ISBN': '书名 / 作者 / 分类 / ISBN',
    'Category': '分类',
    'Search': '搜索',
    'Reset': '重置',
    '{n} title(s)': '{n} 本图书',
    'Browsing as a guest — no account needed': '访客浏览 — 无需账号',
    'Open any book for details, stock and its live Redis cache state. Sign in with a demo account to borrow.':
      '点开任意图书查看详情、库存与实时 Redis 缓存状态。使用演示账号登录即可借阅。',
    '{n} available': '可借 {n} 本',
    'out of stock': '已无库存',
    'Detail': '详情',
    'Borrow': '借阅',
    'No books match your search.': '没有符合检索条件的图书。',
    'Load more ({n} more)': '加载更多（还有 {n} 本）',
    'Author': '作者',
    'Shelf': '架位',
    'Copies': '副本数',
    'available': '可借',
    'View on Open Library ↗': '在 Open Library 查看 ↗',
    'cache state:': '缓存状态：',
    'TTL left:': '剩余 TTL：',
    'Close': '关闭',
    'Borrow this book': '借阅此书',

    /* ---- login ---- */
    'A distributed library lending system · Spring Cloud governance stack': '分布式图书馆借阅系统 · Spring Cloud 治理栈',
    'Username': '用户名',
    'Password': '密码',
    'Quick demo accounts': '快速演示账号',
    '(blocked)': '（冻结）',
    'JWT HS256 · 2h expiry · Authorization header only.<br/>Guests can browse the whole catalogue without an account — signing in unlocks borrowing.':
      'JWT HS256 · 2 小时有效期 · 仅通过 Authorization 头传递。<br/>访客无需账号即可浏览全部图书 —— 登录后解锁借阅功能。',
    'Enter username and password': '请输入用户名和密码',
    'Welcome, {n}': '欢迎，{n}',

    /* ---- my loans ---- */
    'Aggregated OrderVO (loan + reader + book) returned by one request to the orchestrating loan service.':
      '聚合 OrderVO（借阅 + 读者 + 图书）—— 一次请求即由编排方借阅服务返回。',
    'Refresh': '刷新',
    'You have no loans yet — borrow from the catalogue.': '暂无借阅记录 —— 去图书目录借一本书吧。',
    'Book': '图书',
    'Status': '状态',
    'Borrowed': '借出日期',
    'Due': '应还日期',
    'Renewed': '已续借',
    'Actions': '操作',
    'overdue by {n}d': '已逾期 {n} 天',
    'Renew': '续借',
    'Return': '归还',
    'Renewed +15 days': '续借成功，+15 天',
    'Borrowed: {n}': '借阅成功：《{n}》',
    'Return "{n}"? Stock will be restored.': '确认归还《{n}》？库存将自动回补。',
    'Confirm': '确认',
    'Returned · ': '归还成功 · ',
    'on time': '按时归还',
    '{n} day(s) late': '逾期 {n} 天',

    /* ---- admin · books ---- */
    'FR-07 — create/edit books and adjust total copies; available copies change accordingly. Feed the catalogue from Open Library.':
      'FR-07 — 新建/编辑图书并调整总副本数；可借副本随之变化。支持从 Open Library 补充馆藏。',
    'Import from Open Library': '从 Open Library 导入',
    'New book': '新增图书',
    'Filter': '筛选',
    'Cover': '封面',
    'Title': '书名',
    'Stock': '库存',
    'Edit': '编辑',
    'Edit book': '编辑图书',
    'Total copies': '总副本数',
    'Cancel': '取消',
    'Save': '保存',
    'Saved': '已保存',
    'Search the public <b>Open Library</b> database (openlibrary.org) and import any title straight into your catalogue through the gateway — imported books get a live cover automatically.':
      '检索公开的 <b>Open Library</b> 数据库（openlibrary.org），将任意书目经网关直接导入馆藏 —— 导入的图书自动获取实时封面。',
    'Querying openlibrary.org…': '正在查询 openlibrary.org…',
    '{n} editions': '{n} 个版本',
    'no ISBN — gradient cover': '无 ISBN — 渐变封面',
    'Import': '导入',
    'Imported ✓': '已导入 ✓',
    'Results from Open Library appear here.': 'Open Library 的检索结果将显示在这里。',
    'Done': '完成',
    'Type a search query first': '请先输入检索关键词',
    'No results on Open Library for this query — try another wording.': 'Open Library 没有匹配结果 —— 换个关键词试试。',
    'Open Library unreachable ({n}) — check your internet connection.': '无法访问 Open Library（{n}）— 请检查网络连接。',
    'Imported: {n}': '导入成功：{n}',

    /* ---- admin · readers ---- */
    'FR-04 reader list (admin) and FR-14 overdue scan trigger.': 'FR-04 读者列表（管理员）与 FR-14 逾期扫描触发。',
    'Run overdue scan': '执行逾期扫描',
    'Reader': '读者',
    'Role': '角色',
    'Overdue scan result': '逾期扫描结果',
    'Marked': '已将',
    'loan(s) BORROWED → OVERDUE.': '条借阅记录由 BORROWED 标记为 OVERDUE。',
    'scannedAt:': '扫描时间：',
    'No scan run yet. The scheduler also runs automatically every 60 s.': '尚未执行扫描。调度器也会每 60 秒自动执行。',
    'Loan-limit (Nacos config)': '借阅上限（Nacos 配置）',
    'Hot-refreshable in the Governance Lab.': '可在治理实验室热更新。',
    'Scan complete': '扫描完成',

    /* ---- governance ---- */
    'FR-15 — repeatable entry points for every course capability: discovery, load balancing, gateway auth, flow control, circuit breaking, cache, config hot refresh.':
      'FR-15 — 课程各项能力的可重复演示入口：服务发现、负载均衡、网关认证、流控、熔断、缓存、配置热更新。',
    'Clear log': '清空日志',
    'Nacos Console · :8848': 'Nacos 控制台 · :8848',
    'service list': '服务列表',
    'Service': '服务',
    'Instance': '实例',
    'State': '状态',
    '5 instances across 4 services, including the 2nd reader instance for the LB demo.':
      '4 个服务共 5 个实例，含用于负载均衡演示的第 2 个读者服务实例。',
    'Sentinel Dashboard · :8858': 'Sentinel 控制台 · :8858',
    'live resources': '实时资源',
    'Resource': '资源',
    'Rule': '规则',
    'Pass': '通过',
    'Block': '拒绝',
    'no traffic yet': '暂无流量',
    'Load balancing': '负载均衡',
    'Two reader instances behind Spring Cloud LoadBalancer; responses alternate between 8071 and 8072.':
      'Spring Cloud LoadBalancer 后挂两个读者服务实例；响应在 8071 与 8072 之间交替。',
    'Call once': '调用一次',
    'Burst ×10': '连发 ×10',
    'Flow control': '流控',
    'QPS rule = 2 on /order/lb/port. Burst-fire trips blockHandler → S0501 "request too frequent".':
      '/order/lb/port 的 QPS 规则 = 2。连发触发 blockHandler → S0501「请求过于频繁」。',
    'Burst-fire ×12': '突发 ×12',
    'passed {a} · blocked {b}': '通过 {a} · 拒绝 {b}',
    'Circuit breaking': '熔断',
    'fail=1 forces downstream failure → fallback returns degraded OrderVO (S0502); fail=0 returns normal.':
      'fail=1 强制下游失败 → fallback 返回降级 OrderVO（S0502）；fail=0 返回正常。',
    'fail=0 (normal)': 'fail=0（正常）',
    'fail=1 (degrade)': 'fail=1（降级）',
    'last:': '最近：',
    'S0502 degraded OrderVO': 'S0502 降级 OrderVO',
    'normal aggregated': '正常聚合结果',
    'Gateway auth': '网关认证',
    'Any /api path without a token → 401; tampered token → 401; valid token → 200.':
      '任何 /api 路径：无令牌 → 401；令牌被篡改 → 401；有效令牌 → 200。',
    'No token': '无令牌',
    'Tampered': '篡改',
    'Valid': '有效',
    'Caching': '缓存',
    'Open book #1 detail twice — second read served from Redis (HIT, TTL countdown).':
      '连续打开 1 号图书详情两次 —— 第二次由 Redis 提供（HIT，TTL 倒计时）。',
    'Read detail #1': '读取详情 #1',
    'Evict': '清除',
    'state:': '状态：',
    'cache evicted': '缓存已清除',
    'Redis stats — set:{a} hit:{b} miss:{c}': 'Redis 统计 — 写入:{a} 命中:{b} 未命中:{c}',
    'Config hot refresh': '配置热更新',
    'Edit': '编辑',
    '— BR-1 threshold changes with no restart.': '— BR-1 阈值即时变更，无需重启。',
    'Push to Nacos': '推送到 Nacos',
    'current:': '当前值：',
    'Try: set to 2, then borrow a 3rd book in the catalogue → rejected "(2/2)".': '试试：设为 2，然后在图书目录借第 3 本 → 将被拒绝「(2/2)」。',
    'Nacos Config pushed': 'Nacos 配置已推送',
    'loan.limit.max-active = {n} (hot, no restart)': 'loan.limit.max-active = {n}（热更新，无需重启）',
    'Request-pipeline trace': '请求链路追踪',
    'gateway → service → feign → cache → sentinel (live)': '网关 → 服务 → feign → 缓存 → sentinel（实时）',
    'No traffic yet — trigger a demo above or use the app.': '暂无流量 — 点击上方演示或正常使用应用。',
    '401 — no token': '401 — 无令牌',
    '401 — tampered signature': '401 — 签名被篡改',
    '200 — token valid': '200 — 令牌有效',
    '401 unauthorized': '401 未授权',
    '401 tampered': '401 已篡改',
    '200 ok': '200 正常',

    /* ---- api / session ---- */
    'Session expired — please sign in again': '会话已过期 — 请重新登录',
    'Unauthorized: {n}': '未授权：{n}',
    'No route for {n}': '没有匹配 {n} 的路由',

    /* ---- chatbot (Libby) ---- */
    'Ask Libby': '问问 Libby',
    'Libby · AI Assistant': 'Libby · AI 助手',
    "Hi! I'm Libby, the Library-Cloud assistant 🤖\nAsk me anything about this system — the borrow flow, the business rules (BR-1…BR-8), the governance stack (Nacos, Sentinel, Redis), or the demo accounts.":
      '你好！我是 Library-Cloud 助手 Libby 🤖\n关于本系统的一切都可以问我 —— 借阅流程、业务规则（BR-1…BR-8）、治理组件（Nacos、Sentinel、Redis）、演示账号等。',
    'How does the borrow flow work?': '借阅流程是怎样的？',
    'What are the demo accounts?': '演示账号有哪些？',
    'Explain the governance features': '讲解一下治理功能',
    'What does error B0301 mean?': '错误 B0301 是什么意思？',
    'Ask about the borrow flow, rules, demo accounts…': '问问借阅流程、业务规则、演示账号…',
    'OpenRouter rejected the API key ({n}). The key is missing, revoked or invalid.\nFix: click the key button in the panel header to set a valid key (https://openrouter.ai/keys), then clear this chat.':
      'OpenRouter 拒绝了 API 密钥（{n}）。密钥缺失、被吊销或无效。\n修复：点击面板顶部的钥匙图标设置有效密钥（https://openrouter.ai/keys），然后清空对话。',
    'API key settings': 'API 密钥设置',
    'Set your OpenRouter API key (saved only in this browser):': '请输入你的 OpenRouter API 密钥（仅保存在本浏览器中）：',
    'That does not look like an OpenRouter key — it should start with "sk-or-".': '这看起来不像 OpenRouter 密钥 —— 应以 “sk-or-” 开头。',
    'API key saved — Libby is ready. Ask me anything!': 'API 密钥已保存 — Libby 已就绪，尽管提问！',
    'Libby needs an OpenRouter API key before chatting.\nClick the key button in the panel header (top-right) to set one — it is stored only in your browser and never committed to the repository.':
      'Libby 需要先设置 OpenRouter API 密钥才能对话。\n点击面板右上角的钥匙图标设置 —— 密钥只保存在你的浏览器中，不会提交到仓库。',
    'Rate limit reached on the free model ({n}). Wait a moment and try again, or switch LC_AI.OPENROUTER_MODEL to another free model in frontend/js/views/chatbot.js.':
      '免费模型已达速率上限（{n}）。请稍候重试，或在 frontend/js/views/chatbot.js 中把 LC_AI.OPENROUTER_MODEL 换成其他免费模型。',
    'This model requires credits ({n}). Switch LC_AI.OPENROUTER_MODEL to a ":free" model in frontend/js/views/chatbot.js.':
      '该模型需要积分（{n}）。请在 frontend/js/views/chatbot.js 中把 LC_AI.OPENROUTER_MODEL 换成 ":free" 模型。',
    'OpenRouter returned {a}{b}. Check the model id and key in frontend/js/views/chatbot.js.':
      'OpenRouter 返回 {a}{b}。请检查 frontend/js/views/chatbot.js 中的模型 ID 与密钥。',
    'Could not reach OpenRouter ({n}).\nCheck your internet connection, or serve the app over http:// instead of file:// if your browser blocks the request.':
      '无法连接 OpenRouter（{n}）。\n请检查网络连接；若浏览器拦截了请求，请改用 http:// 方式打开而非 file://。',
    'The request took too long and was cancelled (60 s timeout). Try again in a moment.':
      '请求耗时过长已被取消（60 秒超时）。请稍后重试。',
    '(the model returned an empty reply — try again)': '（模型返回了空回复 — 请重试）',
    'Clear conversation': '清空对话'
  };
