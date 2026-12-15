/* =====================================================================
 * Library-Cloud — frontend/js/views/governance.js
 * Governance Lab view (7 demos + Nacos + pipeline log)
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * ===================================================================== */

  /* ---- Governance Lab (all 7 demos + Nacos + Sentinel + pipeline log) ---- */
  const GovernanceView={
    template:`<div>
      <div class="lc-page-title">
        <div><h2>{{ t('Governance Lab') }}</h2><div class="desc">{{ t('FR-15 — repeatable entry points for every course capability: discovery, load balancing, gateway auth, flow control, circuit breaking, cache, config hot refresh.') }}</div></div>
        <div style="display:flex;gap:8px">
          <el-button @click="clearLog()" :icon="Delete">{{ t('Clear log') }}</el-button>
          <el-switch v-model="LogStore.enabled" active-text="log" inline-prompt></el-switch>
        </div>
      </div>

      <div class="lc-grid" style="grid-template-columns:1fr 1fr">
        <!-- Nacos console -->
        <div class="lc-card" style="margin-bottom:0">
          <div class="lc-card-title"><span style="color:#56d364">●</span> {{ t('Nacos Console · :8848') }} <span class="lc-muted" style="font-size:11px;margin-left:auto">{{ t('service list') }}</span></div>
          <table class="seed-table">
            <thead><tr><th>{{ t('Service') }}</th><th>{{ t('Instance') }}</th><th>{{ t('State') }}</th></tr></thead>
            <tbody>
              <tr v-for="i in Nacos.registry" :key="i.service+i.port">
                <td>{{i.service}}</td>
                <td><span class="port-chip" :class="'port-'+i.port">127.0.0.1:{{i.port}}</span></td>
                <td><span style="color:#3fb950;font-weight:600">UP</span></td>
              </tr>
            </tbody>
          </table>
          <p class="lc-muted" style="font-size:11px;margin:8px 0 0">{{ t('5 instances across 4 services, including the 2nd reader instance for the LB demo.') }}</p>
        </div>

        <!-- Sentinel dashboard -->
        <div class="lc-card" style="margin-bottom:0">
          <div class="lc-card-title"><span style="color:#f85149">●</span> {{ t('Sentinel Dashboard · :8858') }} <span class="lc-muted" style="font-size:11px;margin-left:auto">{{ t('live resources') }}</span></div>
          <table class="seed-table">
            <thead><tr><th>{{ t('Resource') }}</th><th>{{ t('Rule') }}</th><th>{{ t('Pass') }}</th><th>{{ t('Block') }}</th><th>RT</th></tr></thead>
            <tbody>
              <tr v-for="(s,name) in Sentinel.resources" :key="name">
                <td class="mono">{{name}}</td>
                <td>{{ruleOf(name)}}</td>
                <td>{{s.pass}}</td>
                <td style="color:#f85149">{{s.block}}</td>
                <td>{{Math.round(s.rt)}}ms</td>
              </tr>
              <tr v-if="!Object.keys(Sentinel.resources).length"><td colspan="5" class="lc-muted" style="text-align:center">{{ t('no traffic yet') }}</td></tr>
            </tbody>
          </table>
          <p class="lc-muted" style="font-size:11px;margin:8px 0 0">Rules: borrowBook FLOW 8 QPS + CIRCUIT; orderLbPort FLOW 2 QPS; degradeDemo CIRCUIT.</p>
        </div>
      </div>

      <div class="lc-grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));margin-top:14px">
        <!-- LB demo -->
        <div class="lc-card">
          <div class="lc-card-title">{{ t('Load balancing') }} <span class="lc-chip" style="margin-left:auto">GET /order/lb/port</span></div>
          <p class="lc-muted" style="font-size:12px;margin:0 0 10px">{{ t('Two reader instances behind Spring Cloud LoadBalancer; responses alternate between 8071 and 8072.') }}</p>
          <el-button type="primary" @click="lbOnce" :loading="lb.loading">{{ t('Call once') }}</el-button>
          <el-button @click="lbTen" :loading="lb.loading">{{ t('Burst ×10') }}</el-button>
          <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap;min-height:24px">
            <span v-for="(p,i) in lb.history" :key="i" class="port-chip" :class="'port-'+p">{{p}}</span>
          </div>
        </div>

        <!-- Flow control -->
        <div class="lc-card">
          <div class="lc-card-title">{{ t('Flow control') }} <span class="lc-chip warn" style="margin-left:auto">@SentinelResource</span></div>
          <p class="lc-muted" style="font-size:12px;margin:0 0 10px">{{ t('QPS rule = 2 on /order/lb/port. Burst-fire trips blockHandler → S0501 "request too frequent".') }}</p>
          <el-button type="warning" @click="flowBurst" :loading="flow.loading">{{ t('Burst-fire ×12') }}</el-button>
          <div style="margin-top:10px;font-size:12px">{{ t('passed {a} · blocked {b}', {a:flow.passed, b:flow.blocked}) }}</div>
        </div>

        <!-- Circuit breaking -->
        <div class="lc-card">
          <div class="lc-card-title">{{ t('Circuit breaking') }} <span class="lc-chip danger" style="margin-left:auto">/order/degrade/{fail}</span></div>
          <p class="lc-muted" style="font-size:12px;margin:0 0 10px">{{ t('fail=1 forces downstream failure → fallback returns degraded OrderVO (S0502); fail=0 returns normal.') }}</p>
          <el-button @click="degrade(0)" :loading="deg.loading0">{{ t('fail=0 (normal)') }}</el-button>
          <el-button type="danger" @click="degrade(1)" :loading="deg.loading1">{{ t('fail=1 (degrade)') }}</el-button>
          <div style="margin-top:10px;font-size:12px"><span class="lc-muted">{{ t('last:') }}</span> {{deg.last||'—'}}</div>
        </div>

        <!-- Gateway auth -->
        <div class="lc-card">
          <div class="lc-card-title">{{ t('Gateway auth') }} <span class="lc-chip danger" style="margin-left:auto">global JWT filter</span></div>
          <p class="lc-muted" style="font-size:12px;margin:0 0 10px">{{ t('Any /api path without a token → 401; tampered token → 401; valid token → 200.') }}</p>
          <el-button @click="authNoToken">{{ t('No token') }}</el-button>
          <el-button @click="authTampered">{{ t('Tampered') }}</el-button>
          <el-button @click="authValid">{{ t('Valid') }}</el-button>
          <div style="margin-top:10px;font-size:12px"><span class="lc-muted">{{ t('last:') }}</span> <el-tag size="small" :type="auth.tagType">{{auth.last}}</el-tag></div>
        </div>

        <!-- Cache -->
        <div class="lc-card">
          <div class="lc-card-title">{{ t('Caching') }} <span class="lc-chip ok" style="margin-left:auto">Spring Cache · Redis</span></div>
          <p class="lc-muted" style="font-size:12px;margin:0 0 10px">{{ t('Open book #1 detail twice — second read served from Redis (HIT, TTL countdown).') }}</p>
          <el-button @click="cacheRead" :loading="cache.loading">{{ t('Read detail #1') }}</el-button>
          <el-button @click="cacheEvict">{{ t('Evict') }}</el-button>
          <div style="margin-top:10px;font-size:12px">
            <div>{{ t('state:') }} <el-tag size="small" :type="cache.state==='HIT'?'success':'warning'">{{cache.state}}</el-tag> · {{cache.ms}}ms</div>
            <div style="display:flex;align-items:center;gap:8px;margin-top:6px"><span class="lc-muted">TTL</span><div class="ttlbar" style="flex:1;max-width:160px"><i :style="{width:cache.pct+'%'}"></i></div><span class="mono" style="font-size:11px">{{cache.ttl}}s</span></div>
            <div class="lc-muted" style="font-size:11px;margin-top:4px">{{ t('Redis stats — set:{a} hit:{b} miss:{c}', {a:Redis.cacheStats.sets, b:Redis.cacheStats.hits, c:Redis.cacheStats.misses}) }}</div>
          </div>
        </div>

        <!-- Config hot refresh -->
        <div class="lc-card">
          <div class="lc-card-title">{{ t('Config hot refresh') }} <span class="lc-chip" style="margin-left:auto">Nacos Config · @RefreshScope</span></div>
          <p class="lc-muted" style="font-size:12px;margin:0 0 10px">{{ t('Edit') }} <span class="mono">loan.limit.max-active</span> {{ t('— BR-1 threshold changes with no restart.') }}</p>
          <div style="display:flex;gap:8px;align-items:center">
            <el-input-number v-model="cfg.limit" :min="1" :max="10" size="small"></el-input-number>
            <el-button type="primary" size="small" @click="cfgPush">{{ t('Push to Nacos') }}</el-button>
          </div>
          <div style="margin-top:8px;font-size:12px">{{ t('current:') }} <b>{{Nacos.configs['loan.limit.max-active']}}</b></div>
          <div class="lc-muted" style="font-size:11px;margin-top:4px">{{ t('Try: set to 2, then borrow a 3rd book in the catalogue → rejected "(2/2)".') }}</div>
        </div>
      </div>

      <!-- Request-pipeline log -->
      <div class="lc-card" style="margin-top:14px">
        <div class="lc-card-title">{{ t('Request-pipeline trace') }} <span class="lc-muted" style="font-size:11px;margin-left:auto;font-weight:400">{{ t('gateway → service → feign → cache → sentinel (live)') }}</span></div>
        <div class="lc-log" ref="logBox">
          <div v-for="(l,i) in LogStore.lines" :key="i" class="ln"><span class="t-time">{{l.t}}</span> <span class="tag" :class="l.cls">{{l.tag}}</span> {{l.msg}}</div>
          <div v-if="!LogStore.lines.length" class="lc-muted">{{ t('No traffic yet — trigger a demo above or use the app.') }}</div>
        </div>
      </div>
    </div>`,
    setup(){
      const Delete=ElementPlusIconsVue.Delete;
      const lb=reactive({history:[],loading:false});
      const flow=reactive({passed:0,blocked:0,loading:false});
      const deg=reactive({loading0:false,loading1:false,last:''});
      const auth=reactive({last:'',tagType:'info'});
      const cache=reactive({loading:false,state:'MISS',ms:0,ttl:0,pct:0});
      const cfg=reactive({limit:Nacos.getConfig('loan.limit.max-active')});
      const logBox=ref(null);
      let cacheTimer=null;

      const ruleOf=name=>{const r=Sentinel.rules.filter(x=>x.resource===name);return r.map(x=>x.type).join('+')||'—';};

      const lbOnce=async()=>{ lb.loading=true; const res=await http.get('/api/loan/api/order/lb/port'); lb.loading=false; if(res.code===CODES.OK){lb.history.push(res.data.readerPort); if(lb.history.length>16)lb.history.shift();} };
      const lbTen=async()=>{ lb.loading=true; lb.history=[]; for(let i=0;i<10;i++){ const res=await http.get('/api/loan/api/order/lb/port'); if(res.code===CODES.OK)lb.history.push(res.data.readerPort);} lb.loading=false; };

      const flowBurst=async()=>{ flow.loading=true; flow.passed=0; flow.blocked=0; const tasks=[]; for(let i=0;i<12;i++) tasks.push(http.get('/api/loan/api/order/lb/port')); const results=await Promise.all(tasks); results.forEach(r=>{ if(r.code===CODES.OK)flow.passed++; else flow.blocked++; }); flow.loading=false; };

      const degrade=async(f)=>{ f?deg.loading1=true:deg.loading0=true; const res=await http.get('/api/loan/api/order/degrade/'+f); f?deg.loading1=false:deg.loading0=false; deg.last = res.code===CODES.S0502 ? t('S0502 degraded OrderVO') : (res.code===CODES.OK ? t('normal aggregated') : '['+res.code+']'); };

      const authNoToken=async()=>{ const saved=CURRENT_TOKEN; CURRENT_TOKEN=null; const res=await http.get('/api/loan/api/order/lb/port',null,{silent401:true}); CURRENT_TOKEN=saved; auth.last=t('401 unauthorized'); auth.tagType='danger'; ElMsg.error(t('401 — no token')); };
      const authTampered=async()=>{ const saved=CURRENT_TOKEN; if(saved){const parts=saved.split('.'); parts[2]=parts[2].slice(0,8)+'tampered'; CURRENT_TOKEN=parts.join('.');} const res=await http.get('/api/loan/api/order/lb/port',null,{silent401:true}); CURRENT_TOKEN=saved; auth.last=t('401 tampered'); auth.tagType='danger'; ElMsg.error(t('401 — tampered signature')); };
      const authValid=async()=>{ const res=await http.get('/api/loan/api/order/lb/port',null,{silent401:true}); if(res.code===CODES.OK){auth.last=t('200 ok');auth.tagType='success';ElMsg.success(t('200 — token valid'));} else {auth.last='['+res.code+']';auth.tagType='warning';} };

      const cacheRead=async()=>{ cache.loading=true; const t0=performance.now(); const res=await http.get('/api/book/api/book/1'); cache.ms=Math.round(performance.now()-t0); cache.loading=false; if(res.code===CODES.OK){ const last=LogStore.lines.filter(l=>l.tag==='BOOK').slice(-1)[0]; cache.state=(last&&/MISS/.test(last.msg))?'MISS':'HIT'; tickCache(); } };
      const tickCache=()=>{ if(cacheTimer)clearInterval(cacheTimer); const upd=()=>{const tl=Redis.ttl('book:detail',1);cache.ttl=tl;cache.pct=tl?clamp(Math.round(tl/300*100),0,100):0; if(tl<=0)cache.state='MISS';}; upd(); cacheTimer=setInterval(upd,1000); };
      const cacheEvict=()=>{ Redis.evict('book:detail',1); cache.state='MISS'; cache.ttl=0; cache.pct=0; ElMsg.success(t('cache evicted')); };

      const cfgPush=()=>{ Nacos.setConfig('loan.limit.max-active', cfg.limit); ElNotif({title:t('Nacos Config pushed'),message:t('loan.limit.max-active = {n} (hot, no restart)', {n:cfg.limit}),type:'success'}); };

      watch(()=>LogStore.lines.length, async()=>{ await nextTick(); if(logBox.value) logBox.value.scrollTop=logBox.value.scrollHeight; });

      onMounted(tickCache);
      return {lb,lbOnce,lbTen,flow,flowBurst,deg,degrade,auth,authNoToken,authTampered,authValid,cache,cacheRead,cacheEvict,cfg,cfgPush,Nacos,Sentinel,Redis,LogStore,ruleOf,clearLog,Delete,logBox};
    }
  };
