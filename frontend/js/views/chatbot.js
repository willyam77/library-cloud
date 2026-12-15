/* =====================================================================
 * Library-Cloud — frontend/js/views/chatbot.js
 * Libby — AI chatbot assistant (floating widget, all roles incl. guest)
 * Powered by OpenRouter (model: nvidia/nemotron-3-ultra-550b-a55b:free).
 * Calls the OpenRouter chat-completions API directly from the browser —
 * no build step, consistent with the rest of the SPA.
 * ===================================================================== */

  /* ---------------- Configuration ----------------
   * The OpenRouter API key is deliberately NOT stored in this public repo
   * (GitHub push protection blocks commits containing live keys).
   * Resolution order — evaluated at send time, so a key set at runtime
   * works immediately without reloading the page:
   *   1. localStorage 'LC_OPENROUTER_KEY' — set it via the key button in
   *      the Libby panel header, or in the DevTools console:
   *        localStorage.setItem('LC_OPENROUTER_KEY','sk-or-v1-…')
   *   2. OPENROUTER_API_KEY below — embed a key here ONLY if this copy
   *      stays private (the locally-built single-file demo injects its
   *      key at this exact line).
   * Get a free key at https://openrouter.ai/keys                      */
  const LC_AI = {
    OPENROUTER_API_KEY: '',
    OPENROUTER_MODEL:   'nvidia/nemotron-3-ultra-550b-a55b:free',
    OPENROUTER_URL:     'https://openrouter.ai/api/v1/chat/completions',
    MAX_HISTORY:        12,   // messages (user+assistant) sent as context
    MAX_TOKENS:         700,
    TIMEOUT_MS:         60000 // abort a hung request after 60 s
  };

  function lcAiKey(){
    try { return (localStorage.getItem('LC_OPENROUTER_KEY') || '').trim() || LC_AI.OPENROUTER_API_KEY || ''; }
    catch(e){ return LC_AI.OPENROUTER_API_KEY || ''; }
  }

  const LC_AI_SYSTEM = [
    'You are "Libby", the friendly AI assistant embedded in Library-Cloud, a distributed library lending system built as a course project in the mall-cloud style.',
    'Answer questions about THIS system (and about library lending in general) concisely, in plain text (short paragraphs and "-" bullet lines; never markdown tables or headings). Keep answers under ~130 words unless the user asks for detail.',
    '',
    'System facts you may rely on:',
    '- Student project by Walid El Kouti (ID 231091005), solo, Architecture-Based Software Development.',
    '- Runtime model: Vue 3 + Element Plus SPA -> api-gateway :7000 (Spring Cloud Gateway, global JWT filter, CORS) -> service-reader :8071/:8072 (provider, 2 instances for load-balancing demo), service-book :8081 (catalogue + stock), service-loan :8091 (consumer/orchestrator using OpenFeign).',
    '- Governance: Nacos :8848 (discovery + config hot refresh), Redis :6379 (Spring Cache, TTL), Sentinel :8858 (QPS flow control -> S0501, circuit breaking -> S0502), JWT HS256 (2h expiry).',
    '- Borrow flow: POST /api/loan/api/order/borrow/{bookId} -> gateway routes + JWT check -> loan service validates reader ACTIVE (BR-7), stock >= 1 (BR-3), within active-loan limit (BR-1, default 5, Nacos-refreshable), no duplicate borrow (BR-2) -> conditional atomic stock deduct -> loan saved as BORROWED -> aggregated OrderVO (reader+book+loan) returned. Validation precedes deduction; a failed insert triggers a compensating stock restore.',
    '- Other rules: 30-day loan, +15-day renewal, max 2 renewals (BR-4); renew only while BORROWED and not overdue (BR-5); overdue scan marks OVERDUE (BR-6); admin endpoints reject non-admin JWTs (BR-8).',
    '- Error codes: A0401 unauthorized, A0403 forbidden, B0102 reader blocked, B0202 out of stock, B0301 borrow limit, B0302 duplicate borrow, B0401 invalid renewal, S0501 rate-limited, S0502 degraded.',
    '- Demo accounts: admin/admin123 (ADMIN, governance lab), reader1/reader123 (holds an overdue loan), reader2/reader123 (holds an active loan), reader3/reader123 (BLOCKED - demonstrates BR-7). Guests may browse the catalogue without signing in.',
    '- Verification: 10 demo scenarios (SC-01..SC-10) and 22 automated Playwright checks on the separated build, all passing.',
    '- Persistence: sql/schema.sql + sql/seed.sql (H2 MODE=MySQL / MySQL 8).',
    '',
    'If asked something unrelated to the system, answer briefly and helpfully, then offer to explain Library-Cloud.',
    'You cannot take actions (borrow/return) yourself - point the user to the right view or endpoint instead.'
  ].join('\n');

  const ChatbotWidget = {
    template: `
      <div class="lc-chat-root">
        <!-- floating action button -->
        <button v-show="!open" class="lc-chat-fab" :class="{pulse:busy}" @click="openPanel()" aria-label="Open AI assistant">
          <el-icon :size="26"><component :is="'ChatDotRound'"/></el-icon>
          <span v-if="unread" class="lc-chat-dot"></span>
          <span class="lc-chat-fab-tip">{{ t('Ask Libby') }}</span>
        </button>

        <!-- chat panel -->
        <transition name="lc-chat-pop">
          <div v-if="open" class="lc-chat-panel" role="dialog" aria-label="AI assistant">
            <div class="lc-chat-head">
              <div class="lc-chat-avatar"><el-icon :size="17"><component :is="'MagicStick'"/></el-icon></div>
              <div class="lc-chat-head-txt">
                <div class="lc-chat-title">{{ t('Libby · AI Assistant') }}</div>
                <div class="lc-chat-sub">{{ LC_AI.OPENROUTER_MODEL }}</div>
              </div>
              <el-button text class="lc-chat-head-btn" @click="setKey" :disabled="busy" :title="t('API key settings')">
                <el-icon :size="16"><component :is="'Key'"/></el-icon>
              </el-button>
              <el-button text class="lc-chat-head-btn" @click="clearChat" :disabled="busy" :title="t('Clear conversation')">
                <el-icon :size="16"><component :is="'Delete'"/></el-icon>
              </el-button>
              <el-button text class="lc-chat-head-btn" @click="open=false">
                <el-icon :size="18"><component :is="'Close'"/></el-icon>
              </el-button>
            </div>

            <div class="lc-chat-body" ref="body">
              <div v-for="(m,i) in msgs" :key="i" class="lc-chat-row" :class="'is-'+m.role">
                <div class="lc-chat-bubble">{{ m.text }}</div>
              </div>
              <div v-if="busy" class="lc-chat-row is-assistant">
                <div class="lc-chat-bubble typing"><span></span><span></span><span></span></div>
              </div>
              <div v-if="msgs.length<=1 && !busy" class="lc-chat-suggest">
                <button v-for="s in suggestions" :key="s" class="lc-chat-chip" @click="send(s)">{{ s }}</button>
              </div>
            </div>

            <div class="lc-chat-input">
              <el-input
                v-model="input"
                type="textarea"
                :autosize="{minRows:1, maxRows:4}"
                resize="none"
                :placeholder="t('Ask about the borrow flow, rules, demo accounts…')"
                @keydown.enter.exact.prevent="send()"
              />
              <el-button class="lc-chat-send" type="primary" :loading="busy" @click="send()" aria-label="Send">
                <el-icon v-if="!busy" :size="16"><component :is="'Promotion'"/></el-icon>
              </el-button>
            </div>
          </div>
        </transition>
      </div>`,
    setup(){
      const { ref, nextTick } = Vue;
      const open = ref(false), busy = ref(false), unread = ref(false);
      const input = ref(''), msgs = ref([]);
      const body = ref(null);
      const suggestions=computed(()=>[
        'How does the borrow flow work?',
        'What are the demo accounts?',
        'Explain the governance features',
        'What does error B0301 mean?'
      ].map(s=>t(s)));
      let welcomed = false;

      function scrollBottom(){
        const el = body.value; if(el) el.scrollTop = el.scrollHeight;
      }
      function welcome(){
        if(welcomed) return; welcomed = true;
        msgs.value.push({ role:'assistant', text:
          t("Hi! I'm Libby, the Library-Cloud assistant \u{1F916}\nAsk me anything about this system \u2014 the borrow flow, the business rules (BR-1\u2026BR-8), the governance stack (Nacos, Sentinel, Redis), or the demo accounts.")
        });
      }
      function openPanel(){
        open.value = true; unread.value = false; welcome();
        nextTick(scrollBottom);
      }
      function sysPrompt(){
        let who = 'guest';
        try { if(Session.profile && Session.profile.username) who = Session.profile.username+' ('+Session.profile.role+')'; } catch(e){}
        return LC_AI_SYSTEM +
          '\n\nLANGUAGE: if the current interface language is zh (Chinese), reply in Simplified Chinese; otherwise reply in English. Current interface language: ' + Lang.lang +
          '\n\nThe person you are talking to is currently: ' + who + ' — open view: ' + (location.hash||'#home');
      }
      function setKey(){
        let current = '';
        try { current = localStorage.getItem('LC_OPENROUTER_KEY') || ''; } catch(e){}
        ElementPlus.ElMessageBox.prompt(
          t('Set your OpenRouter API key (saved only in this browser):'),
          t('API key settings'),
          {
            inputValue: current,
            inputPattern: /^sk-or-[\w-]+$/,
            inputErrorMessage: t('That does not look like an OpenRouter key — it should start with "sk-or-".'),
            confirmButtonText: t('Save'),
            cancelButtonText: t('Cancel'),
            autofocus: false,
            type: 'info'
          }
        ).then(function(res){
          const v = String((res && res.value) || '').trim();
          if(!v) return;
          try { localStorage.setItem('LC_OPENROUTER_KEY', v); } catch(e){}
          msgs.value.push({ role:'assistant', text: t('API key saved — Libby is ready. Ask me anything!') });
          nextTick(scrollBottom);
        }).catch(function(){});
      }
      function friendlyError(status, detail){
        if(status===401 || status===403){
          return t('OpenRouter rejected the API key ({n}). The key is missing, revoked or invalid.\nFix: click the key button in the panel header to set a valid key (https://openrouter.ai/keys), then clear this chat.', {n:status});
        }
        if(status===429){
          return t('Rate limit reached on the free model ({n}). Wait a moment and try again, or switch LC_AI.OPENROUTER_MODEL to another free model in frontend/js/views/chatbot.js.', {n:status});
        }
        if(status===402){
          return t('This model requires credits ({n}). Switch LC_AI.OPENROUTER_MODEL to a ":free" model in frontend/js/views/chatbot.js.', {n:status});
        }
        return t('OpenRouter returned {a}{b}. Check the model id and key in frontend/js/views/chatbot.js.', {a:status, b:detail? (': '+detail):''});
      }
      async function send(preset){
        const txt = String(preset!=null ? preset : input.value||'').trim();
        if(!txt || busy.value) return;
        if(!open.value) open.value = true;
        welcome();
        if(!lcAiKey()){
          msgs.value.push({ role:'error', text:
            t('Libby needs an OpenRouter API key before chatting.\nClick the key button in the panel header (top-right) to set one — it is stored only in your browser and never committed to the repository.') });
          await nextTick(); scrollBottom();
          return;
        }
        input.value = '';
        msgs.value.push({ role:'user', text:txt });
        busy.value = true;
        await nextTick(); scrollBottom();
        const history = msgs.value
          .filter(m => m.role==='user' || m.role==='assistant')
          .slice(-LC_AI.MAX_HISTORY)
          .map(m => ({ role:m.role, content:m.text }));
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), LC_AI.TIMEOUT_MS);
        try {
          const res = await fetch(LC_AI.OPENROUTER_URL, {
            method:'POST',
            headers:{
              'Authorization':'Bearer '+lcAiKey(),
              'Content-Type':'application/json',
              'HTTP-Referer': location.origin || 'https://library-cloud.local',
              'X-Title':'Library-Cloud'
            },
            body: JSON.stringify({
              model: LC_AI.OPENROUTER_MODEL,
              messages: [{ role:'system', content: sysPrompt() }].concat(history),
              max_tokens: LC_AI.MAX_TOKENS,
              temperature: 0.6
            }),
            signal: ctrl.signal
          });
          let data = {}; try { data = await res.json(); } catch(e){}
          if(!res.ok){
            const detail = data && data.error && data.error.message;
            msgs.value.push({ role:'error', text: friendlyError(res.status, detail) });
          } else {
            const reply = ((((data.choices||[])[0]||{}).message||{}).content||'').trim();
            msgs.value.push({ role:'assistant', text: reply || t('(the model returned an empty reply — try again)') });
            if(!open.value) unread.value = true;
          }
        } catch(e) {
          const aborted = e && (e.name === 'AbortError' || /aborted/i.test(String(e.message||'')));
          msgs.value.push({ role:'error', text: aborted
            ? t('The request took too long and was cancelled (60 s timeout). Try again in a moment.')
            : t('Could not reach OpenRouter ({n}).\nCheck your internet connection, or serve the app over http:// instead of file:// if your browser blocks the request.', {n:(e&&e.message)||'network error'}) });
        } finally {
          clearTimeout(timer);
          busy.value = false;
          await nextTick(); scrollBottom();
        }
      }
      function clearChat(){
        if(busy.value) return;
        msgs.value = []; welcomed = false; welcome(); scrollBottom();
      }
      return { LC_AI, open, busy, unread, input, msgs, body, suggestions, send, clearChat, openPanel, setKey };    }
  };
