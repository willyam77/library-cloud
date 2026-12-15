/* =====================================================================
 * Library-Cloud — backend/js/gateway.js
 * API Gateway :7000 (Spring Cloud Gateway)
 * Path-prefix routing · AuthGlobalFilter (global JWT) · CORS preflight · role check (BR-8)
@RestController dispatch tables for the three business services
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * Runtime model: gateway :7000 -> service-loan :8091 -> service-reader :8071/:8072
 *                                              \--> service-book  :8081
 *         platform: Nacos :8848 · Redis :6379 · Sentinel :8858 · JWT HS256
 * ===================================================================== */

  /* ---------- API Gateway : Spring Cloud Gateway (port 7000) ----------
   * path-prefix routing + AuthGlobalFilter (global JWT) + CORS.
   * Every /api/** requires a valid JWT EXCEPT the login route.
   */
  const GATEWAY_PORT=7000;
  const GW_ROUTES=[
    {prefix:'/api/reader',   service:'service-reader', strip:'/api/reader'},
    {prefix:'/api/book',     service:'service-book',   strip:'/api/book'},
    {prefix:'/api/loan',     service:'service-loan',   strip:'/api/loan'}
  ];
  const PUBLIC_PATHS=['/api/reader/auth/login'];
  /* guest access: read-only catalogue browsing needs no token.
   * FIX (A0401): previously every /api/book/** call 401'd for visitors —
   * the whitelist only covered login, so guests saw an empty catalogue. */
  const PUBLIC_GET_RE=[ /^\/api\/book\/api\/book\/list$/, /^\/api\/book\/api\/book\/stats$/, /^\/api\/book\/api\/book\/\d+$/ ];

  let CURRENT_TOKEN=null; // stored JWT (Authorization header) — set at login

  const Gateway={
    async handle(method, path, body={}){
      const t0=Date.now();
      log('GATEWAY', `[${GATEWAY_PORT}] ${method} ${path}`);
      const route=GW_ROUTES.find(r=>path.startsWith(r.prefix));
      if(!route){ log('GATEWAY',`[404] no route for ${path}`); return {status:404, body:Result(null,'No route',CODES.E0500)}; }

      // CORS preflight pass-through
      if(method==='OPTIONS'){ log('GATEWAY','OPTIONS preflight -> pass through (CORS ok)'); return {status:204, body:null}; }

      // global JWT filter
      const isLoginPath=PUBLIC_PATHS.some(p=>path.startsWith(p));
      const isPublic=isLoginPath || (method==='GET' && PUBLIC_GET_RE.some(rx=>rx.test(path)));
      if(isPublic && !isLoginPath){
        log('GATEWAY','public route — guest access allowed (no token required)');
        requestCtx.payload=null;
      }else if(isPublic){
        requestCtx.payload=null;
      }else{
        if(!CURRENT_TOKEN){ log('GATEWAY','AuthGlobalFilter: no Authorization header -> 401 (missing)'); return {status:401, body:{...Result(null,CODE_MSG.A0401,CODES.A0401), reason:'missing'}}; }
        const payload=await JWT.verify(CURRENT_TOKEN);
        if(!payload){ log('GATEWAY','AuthGlobalFilter: token INVALID/TAMPERED -> 401 (rejected)'); return {status:401, body:{...Result(null,CODE_MSG.A0401,CODES.A0401), reason:'invalid'}}; }
        log('GATEWAY',`AuthGlobalFilter: JWT ok -> ${payload.name} [${payload.role}]`);
        // role check (BR-8): only the documented admin endpoints require ADMIN
        const adminRequired =
          path==='/api/reader/api/reader/list' ||
          path==='/api/loan/api/order/overdue/scan' ||
          ((method==='POST'||method==='PUT') && path==='/api/book/api/book');
        if(adminRequired && payload.role!=='ADMIN'){
          log('GATEWAY',`role check: ${payload.role} != ADMIN -> 403 (A0403)`);
          return {status:200, body:Result(null,CODE_MSG.A0403,CODES.A0403)};
        }
        requestCtx.payload=payload;
      }
      requestCtx.route=route;

      // dispatch to service
      let res;
      try{
        const svc=SERVICES[route.service];
        res=await svc.dispatch(method, path.slice(route.strip.length), body, requestCtx.payload);
      }catch(e){
        if(e && e.biz){ log('GATEWAY',`biz error ${e.code}: ${e.message}`); return {status:200, body:Result(null,e.message,e.code)}; }
        log('GATEWAY','internal error: '+(e&&e.message||e)); return {status:200, body:Result(null,CODE_MSG.E0500,CODES.E0500)};
      }
      log('GATEWAY',`<- 200 Result code=${res.code}  (${Date.now()-t0}ms)`);
      return {status:200, body:res};
    }
  };
  const requestCtx={payload:null, route:null};

  /* service dispatch tables (the @RestController mappings) */
  const SERVICES={
    'service-reader':{
      async dispatch(method, path, body, auth){
        // JwtInterceptor (defense in depth) — re-validates if not login
        if(!path.startsWith('/auth/login')){ if(!auth) throw new BizException('A0401'); }
        if(method==='POST'&&path==='/auth/login') return Result(await ReaderService.login(body.username, body.password));
        if(method==='GET'&&path==='/api/reader/me') return Result(await ReaderService.me(auth));
        if(method==='GET'&&path==='/api/reader/lb/port') return Result(await ReaderService.lbPort());
        if(method==='GET'&&path==='/api/reader/list') return Result(await ReaderService.list());
        throw new BizException('E0500','reader: no mapping '+method+' '+path);
      }
    },
    'service-book':{
      async dispatch(method, path, body, auth){
        if(method==='GET'&&path==='/api/book/list') return Result(await BookService.list(body.keyword||'',body.category||'',+body.page||1,+body.size||10));
        const m=path.match(/^\/api\/book\/(\d+)$/);
        if(method==='GET'&&m) return Result(await BookService.detail(+m[1]));
        if((method==='POST'||method==='PUT')&&path==='/api/book') return Result(await BookService.save(body));
        if(method==='GET'&&path==='/api/book/config/loan-limit') return Result(await BookService.loanLimit());
        if(method==='GET'&&path==='/api/book/stats') return Result(await BookService.stats());
        if(method==='GET'&&path==='/api/book/lb/port') return Result(await BookService.lbPort());
        throw new BizException('E0500','book: no mapping '+method+' '+path);
      }
    },
    'service-loan':{
      async dispatch(method, path, body, auth){
        if(method==='POST'){const m=path.match(/^\/api\/order\/borrow\/(\d+)$/); if(m) return Result(await LoanService.borrow(auth,+m[1]));}
        if(method==='POST'){const m=path.match(/^\/api\/order\/return\/(\d+)$/); if(m) return Result(await LoanService.returnLoan(auth,+m[1]));}
        if(method==='POST'){const m=path.match(/^\/api\/order\/renew\/(\d+)$/); if(m) return Result(await LoanService.renew(auth,+m[1]));}
        if(method==='GET'&&path==='/api/order/my') return Result(await LoanService.my(auth));
        if(method==='GET'){const m=path.match(/^\/api\/order\/(\d+)$/); if(m) return Result(await LoanService.detail(auth,+m[1]));}
        if(method==='GET'){const m=path.match(/^\/api\/order\/degrade\/(\d+)$/); if(m) return await LoanService.degradeDemo(+m[1]);}
        if(method==='GET'&&path==='/api/order/lb/port') return Result(await LoanService.lbPort());
        if(method==='POST'&&path==='/api/order/overdue/scan') return Result(await LoanService.overdueScan());
        throw new BizException('E0500','loan: no mapping '+method+' '+path);
      }
    }
  };
