/* =====================================================================
 * Library-Cloud — backend/js/infrastructure.js
 * Platform services
 * Request-pipeline logger · Nacos :8848 (discovery + config) · Redis :6379 (Spring Cache)
Sentinel :8858 (flow control + circuit breaking) · Spring Cloud LoadBalancer (round-robin)
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * Runtime model: gateway :7000 -> service-loan :8091 -> service-reader :8071/:8072
 *                                              \--> service-book  :8081
 *         platform: Nacos :8848 · Redis :6379 · Sentinel :8858 · JWT HS256
 * ===================================================================== */

  /* ---------- Request-pipeline logger (makes the distributed flow visible) ---------- */
  const LogStore=reactive({lines:[],enabled:true,max:240});
  const LogColors={GATEWAY:'t-gw',READER:'t-reader',BOOK:'t-book',LOAN:'t-loan',FEIGN:'t-feign',
    CACHE:'t-cache',SENTINEL:'t-sentinel',NACOS:'t-nacos',REDIS:'t-redis',OK:'t-ok',ERR:'t-err'};
  function log(tag, msg, level='ok'){
    if(!LogStore.enabled) return;
    const t=new Date().toLocaleTimeString('en-GB',{hour12:false})+'.'+String(Date.now()%1000).padStart(3,'0');
    LogStore.lines.push({t,tag,msg,cls:LogColors[tag]||'',level});
    while(LogStore.lines.length>LogStore.max) LogStore.lines.shift();
  }
  function clearLog(){LogStore.lines.length=0;}

  /* ---------- Simulated Nacos : discovery + config (port 8848) ---------- */
  const Nacos=reactive({
    consoleOpen:false,
    registry:[],   // {service, host, port, healthy, weight}
    configs:{ 'loan.limit.max-active':5, 'loan.limit.loan-days':30, 'loan.limit.renew-days':15, 'loan.limit.max-renewals':2 },
    configHistory:[],
    register(svc, port){
      if(this.registry.some(i=>i.service===svc&&i.port===port)) return;
      this.registry.push({service:svc, host:'127.0.0.1', port, healthy:true, weight:1, registeredAt:nowSec()});
      log('NACOS', `[register] ${svc} instance 127.0.0.1:${port} registered (UP)`);
    },
    instances(service){return this.registry.filter(i=>i.service===service&&i.healthy);},
    getConfig(key){return this.configs[key];},
    setConfig(key, val){
      const old=this.configs[key]; this.configs[key]=val;
      this.configHistory.unshift({key, old, val, at:nowSec()});
      log('NACOS', `[config] ${key}: ${old} -> ${val}  (pushed to @RefreshScope subscribers)`);
      // hot refresh: book + loan subscribe to loan.limit.*
      for(const cb of NacosConfigSubscribers) cb(key, val);
    }
  });
  const NacosConfigSubscribers=[]; // service-level @RefreshScope callbacks

  /* ---------- Simulated Redis : Spring Cache store with TTL (port 6379) ---------- */
  const Redis=reactive({
    enabled:true, // 'simple' profile toggles this off -> in-memory caffeine fallback
    store:new Map(), hits:0, misses:0,
    cacheStats:reactive({sets:0,hits:0,misses:0}),
    _key(ns,k){return ns+':'+k;},
    set(ns, key, val, ttl=300){
      if(!this.enabled) return false;
      const k=this._key(ns,key);
      this.store.set(k, {val, ttl, expireAt:nowSec()+ttl, born:nowSec()});
      this.cacheStats.sets++;
      log('REDIS', `[SET] ${k}  ttl=${ttl}s`);
      return true;
    },
    get(ns, key){
      const k=this._key(ns,key);
      if(!this.enabled){ // caffeine fallback
        const e=this.store.get(k); if(e){this.cacheStats.hits++;return e.val;}
        this.cacheStats.misses++; return null;
      }
      const e=this.store.get(k);
      if(!e){this.cacheStats.misses++; log('CACHE', `[MISS] ${k} -> DB lookup`); return null;}
      const left=e.expireAt-nowSec();
      if(left<=0){this.store.delete(k); this.cacheStats.misses++; log('CACHE', `[MISS] ${k} (expired) -> DB lookup`); return null;}
      this.cacheStats.hits++;
      log('CACHE', `[HIT]  ${k}  ttl-left=${left}s`);
      return {val:e.val, ttlLeft:left, born:e.born, expireAt:e.expireAt};
    },
    evict(ns, key){const k=this._key(ns,key); const had=this.store.delete(k); if(had) log('REDIS', `[DEL] ${k}`); return had;},
    ttl(ns, key){const k=this._key(ns,key); const e=this.store.get(k); return e?Math.max(0,e.expireAt-nowSec()):0;},
    flush(){this.store.clear(); this.cacheStats.sets=0;this.cacheStats.hits=0;this.cacheStats.misses=0;}
  });

  /* ---------- Simulated Sentinel : dashboard (port 8858) + rules + live stats ---------- */
  const Sentinel=reactive({
    dashboardOpen:false,
    rules:[
      {resource:'borrowBook', type:'FLOW', threshold:8, statIntervalSec:1, behavior:'fast-fail', count:0},
      {resource:'borrowBook', type:'CIRCUIT', strategy:'SLOW_RT', rtThreshold:1500, minReq:5, timeWindow:10, openSec:5, count:0},
      {resource:'orderLbPort', type:'FLOW', threshold:2, statIntervalSec:1, behavior:'fast-fail', count:0},
      {resource:'degradeDemo', type:'CIRCUIT', strategy:'EXCEPTION', minReq:2, threshold:0.5, timeWindow:10, openSec:6, count:0}
    ],
    resources:reactive({}), // {name:{pass,qps,block,success,rt,window}}
    _stat(name){if(!this.resources[name]) this.resources[name]={pass:0,block:0,success:0,rt:0,win:[]}; return this.resources[name];},
    entry(name){
      const s=this._stat(name); s.pass++;
      const flow=this.rules.find(r=>r.resource===name&&r.type==='FLOW');
      if(flow){
        const qps=s.win.filter(t=>t>Date.now()-1000).length+1;
        s.win.push(Date.now());
        if(qps>flow.threshold){ s.block++; flow.count++; log('SENTINEL', `[FLOW] ${name} QPS ${qps} > ${flow.threshold} -> block (S0501)`); return {blocked:true,rule:flow}; }
      }
      return {blocked:false};
    },
    exit(name, rt, ok=true){
      const s=this._stat(name); s.rt=(s.rt+rt)/2;
      if(ok)s.success++; else s.err=(s.err||0)+1;
    },
    isCircuitOpen(name){
      const r=this.rules.find(x=>x.resource===name&&x.type==='CIRCUIT');
      if(!r) return false;
      if(r._openUntil && r._openUntil>Date.now()) return true;
      if(r._openUntil && r._openUntil<=Date.now()){r._openUntil=null; log('SENTINEL', `[CIRCUIT] ${name} recovered (half-open -> closed)`);}
      return false;
    },
    tripCircuit(name, reason){
      const r=this.rules.find(x=>x.resource===name&&x.type==='CIRCUIT');
      if(!r) return;
      r._openUntil=Date.now()+r.openSec*1000;
      r.count++;
      log('SENTINEL', `[CIRCUIT] ${name} OPEN (${reason}) for ${r.openSec}s -> fallback`);
    }
  });

  /* ---------- Per-service "H2 (MODE=MySQL)" databases + seed data ----------
   * seed: 1 admin, 3 readers, 16 books across 6 categories (covers fetched live
   * from the Open Library public covers API by ISBN), 2 pre-made loans
   * (one healthy active, one past-due so the overdue scan is demonstrable).
   */
  const seedBooks=[
    {id:1,title:'Clean Code',author:'Robert C. Martin',category:'Software',isbn:'9780132350884',total:3,available:3,shelf:'A-01'},
    {id:2,title:'The Pragmatic Programmer',author:'Hunt & Thomas',category:'Software',isbn:'9780201616224',total:2,available:2,shelf:'A-02'},
    {id:3,title:'Design Patterns',author:'Gamma, Helm, Johnson, Vlissides',category:'Software',isbn:'9780201633610',total:1,available:1,shelf:'A-03'},
    {id:4,title:'Structure and Interpretation of Computer Programs',author:'Abelson & Sussman',category:'Programming',isbn:'9780262510875',total:2,available:2,shelf:'B-01'},
    {id:5,title:'Introduction to Algorithms',author:'Cormen, Leiserson, Rivest, Stein',category:'Programming',isbn:'9780262033848',total:4,available:3,shelf:'B-02'},
    {id:6,title:'The Mythical Man-Month',author:'Fred Brooks',category:'Management',isbn:'9780201835953',total:2,available:2,shelf:'C-01'},
    {id:7,title:'Database System Concepts',author:'Silberschatz, Korth, Sudarshan',category:'Databases',isbn:'9780073523323',total:3,available:2,shelf:'D-01'},
    {id:8,title:'Computer Networking: A Top-Down Approach',author:'Kurose & Ross',category:'Networks',isbn:'9780132856201',total:2,available:2,shelf:'E-01'},
    {id:9,title:'Refactoring: Improving the Design of Existing Code',author:'Martin Fowler',category:'Software',isbn:'9780201485677',total:2,available:2,shelf:'A-04'},
    {id:10,title:'The Clean Coder',author:'Robert C. Martin',category:'Software',isbn:'9780137081073',total:2,available:2,shelf:'A-05'},
    {id:11,title:'Domain-Driven Design: Tackling Complexity in the Heart of Software',author:'Eric Evans',category:'Software',isbn:'9780321125217',total:2,available:1,shelf:'A-06'},
    {id:12,title:'Effective Java',author:'Joshua Bloch',category:'Programming',isbn:'9780134685991',total:3,available:3,shelf:'B-03'},
    {id:13,title:'JavaScript: The Good Parts',author:'Douglas Crockford',category:'Programming',isbn:'9780596517748',total:2,available:2,shelf:'B-04'},
    {id:14,title:'Designing Data-Intensive Applications',author:'Martin Kleppmann',category:'Databases',isbn:'9781449373320',total:3,available:2,shelf:'D-02'},
    {id:15,title:'The Phoenix Project',author:'Gene Kim, Kevin Behr, George Spafford',category:'Management',isbn:'9781942788295',total:2,available:2,shelf:'C-02'},
    {id:16,title:'Cracking the Coding Interview',author:'Gayle Laakmann McDowell',category:'Programming',isbn:'9780984782857',total:2,available:2,shelf:'B-05'}
  ];
  const seedReaders=[
    {id:1,username:'admin',password:'admin123',realName:'Library Administrator',role:'ADMIN',status:'ACTIVE',createdAt:nowSec()-86400*120},
    {id:2,username:'reader1',password:'reader123',realName:'Alice Wang',role:'READER',status:'ACTIVE',createdAt:nowSec()-86400*60},
    {id:3,username:'reader2',password:'reader123',realName:'Bob Chen',role:'READER',status:'ACTIVE',createdAt:nowSec()-86400*45},
    {id:4,username:'reader3',password:'reader123',realName:'Carol Liu',role:'READER',status:'BLOCKED',createdAt:nowSec()-86400*30}
  ];
  // pre-made loans: loan1 healthy (reader2 -> book7), loan2 past-due (reader1 -> book5)
  const seedLoans=[
    {id:9001,readerId:3,bookId:7,borrowTime:nowSec()-86400*10,dueTime:nowSec()+86400*20,returnTime:null,renewCount:0,status:'BORROWED'},
    {id:9002,readerId:2,bookId:5,borrowTime:nowSec()-86400*45,dueTime:nowSec()-86400*5,returnTime:null,renewCount:0,status:'BORROWED'}
  ];

  const DB={
    reader:reactive(seedReaders.map(r=>({...r,passwordHash:'$2a$10$bcrypt$'+r.password}))), // BCrypt simulated
    book:reactive(seedBooks.map(b=>({...b}))),
    loan:reactive(seedLoans.map(l=>({...l})))
  };

  /* ---------- Spring Cloud LoadBalancer : round-robin per service ---------- */
  const LB=reactive({ counters:{reader:0, book:0, loan:0}, trace:[] });
  function lbChoose(service){
    const inst=Nacos.instances(service);
    if(inst.length===0) throw new BizException('E0500','no instance for '+service);
    const i=LB.counters[service]=((LB.counters[service]||0)+1)%inst.length;
    const chosen=inst[i];
    LB.trace.push({service, port:chosen.port, at:Date.now()});
    return chosen;
  }
