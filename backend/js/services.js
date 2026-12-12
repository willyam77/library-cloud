/* =====================================================================
 * Library-Cloud — backend/js/services.js
 * Business microservices + Feign contracts
 * OpenFeign clients (the only cross-service contract) · service-reader :8071/:8072 (provider)
service-book :8081 (provider) · service-loan :8091 (consumer / orchestrator, Sentinel-protected)
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * Runtime model: gateway :7000 -> service-loan :8091 -> service-reader :8071/:8072
 *                                              \--> service-book  :8081
 *         platform: Nacos :8848 · Redis :6379 · Sentinel :8858 · JWT HS256
 * ===================================================================== */

  /* ---------- Feign clients (the ONLY cross-service contract) ---------- */
  // @FeignClient(name="service-reader")  -> routes through LoadBalancer
  const ReaderClient={
    async getById(id){
      const inst=lbChoose('service-reader');
      log('FEIGN', `ReaderClient.getById(${id})  [LB -> service-reader:${inst.port}]`);
      await sleep(14); // network + processing
      const r=DB.reader.find(x=>x.id===id);
      if(!r) throw new BizException('B0101');
      return {id:r.id,username:r.username,realName:r.realName,role:r.role,status:r.status};
    },
    async list(){const inst=lbChoose('service-reader');log('FEIGN',`ReaderClient.list() [LB -> service-reader:${inst.port}]`);await sleep(10);return DB.reader.map(r=>({id:r.id,username:r.username,realName:r.realName,role:r.role,status:r.status,createdAt:r.createdAt}));},
    async servingPort(){const inst=lbChoose('service-reader');return {port:inst.port};}
  };
  // @FeignClient(name="service-book")
  const BookClient={
    async getById(id){
      const inst=lbChoose('service-book');
      log('FEIGN', `BookClient.getById(${id})  [LB -> service-book:${inst.port}]`);
      await sleep(12);
      const b=DB.book.find(x=>x.id===id);
      if(!b) throw new BizException('B0201');
      return {...b};
    },
    async deductStock(id){
      const inst=lbChoose('service-book');
      log('FEIGN', `BookClient.deductStock(${id})  [LB -> service-book:${inst.port}]  (conditional UPDATE WHERE available_copies>0)`);
      await sleep(10);
      const b=DB.book.find(x=>x.id===id); if(!b) throw new BizException('B0201');
      if(b.available<=0) return {updated:0, available:0};
      b.available--; return {updated:1, available:b.available};
    },
    async restoreStock(id){
      const inst=lbChoose('service-book');
      log('FEIGN', `BookClient.restoreStock(${id})  [LB -> service-book:${inst.port}]  (compensating UPDATE +1)`);
      await sleep(10);
      const b=DB.book.find(x=>x.id===id); if(!b) return {updated:0};
      b.available=Math.min(b.total,b.available+1); return {updated:1, available:b.available};
    },
    async servingPort(){const inst=lbChoose('service-book');return {port:inst.port};}
  };

  /* ---------- service-reader (provider, instances :8071 + :8072) ---------- */
  const ReaderService={
    port:8072, // primary second instance for LB demo (registered below)
    async login(username, password){
      const inst=lbChoose('service-reader');
      log('READER', `[${inst.port}] auth/login  username=${username}`);
      await sleep(40);
      const r=DB.reader.find(x=>x.username===username);
      if(!r||r.password!==password) throw new BizException('A0401','Invalid username or password');
      const token=await JWT.sign({sub:String(r.id), name:r.realName, role:r.role, uname:r.username});
      log('READER', `[${inst.port}] JWT issued (HS256, exp 2h) for ${r.realName} [${r.role}]`);
      return {token, profile:{id:r.id,username:r.username,realName:r.realName,role:r.role,status:r.status}};
    },
    async me(tokenPayload){
      const inst=lbChoose('service-reader');
      const rid=+tokenPayload.sub;
      log('READER', `[${inst.port}] /reader/me  @Cacheable(reader:profile:${rid})`);
      const cacheNs='reader:profile';
      const cached=Redis.get(cacheNs, rid);
      let profile;
      if(cached){
        await sleep(3);
        profile=cached.val;
      }else{
        await sleep(18);
        const r=DB.reader.find(x=>x.id===rid); if(!r) throw new BizException('B0101');
        const active=DB.loan.filter(l=>l.readerId===rid&&(l.status==='BORROWED'||l.status==='OVERDUE')).length;
        profile={id:r.id,username:r.username,realName:r.realName,role:r.role,status:r.status,activeLoans:active};
        Redis.set(cacheNs, rid, profile, 300);
      }
      return profile;
    },
    async list(){
      const inst=lbChoose('service-reader');
      log('READER', `[${inst.port}] /reader/list  (admin)`);
      await sleep(12);
      return DB.reader.map(r=>({id:r.id,username:r.username,realName:r.realName,role:r.role,status:r.status,createdAt:r.createdAt}));
    },
    async lbPort(){const inst=lbChoose('service-reader'); log('READER', `[${inst.port}] /reader/lb/port`); return {port:inst.port, service:'service-reader'};}
  };

  /* ---------- service-book (provider, instance :8081) ---------- */
  const BookService={
    port:8081,
    async list(keyword='', category='', page=1, size=10){
      const inst=lbChoose('service-book');
      log('BOOK', `[${inst.port}] /book/list  q="${keyword}" cat="${category}"`);
      await sleep(20);
      let rows=DB.book.map(b=>({...b}));
      if(keyword){const k=keyword.toLowerCase();rows=rows.filter(b=>b.title.toLowerCase().includes(k)||b.author.toLowerCase().includes(k)||b.category.toLowerCase().includes(k)||b.isbn.includes(k));}
      if(category)rows=rows.filter(b=>b.category===category);
      const total=rows.length;
      const start=(page-1)*size; const items=rows.slice(start,start+size);
      return {items,total,page,size};
    },
    async detail(id){
      const inst=lbChoose('service-book');
      const cacheNs='book:detail';
      const cached=Redis.get(cacheNs, id);
      if(cached){ log('BOOK', `[${inst.port}] /book/${id}  served from Redis cache`); await sleep(4); return cached.val; }
      log('BOOK', `[${inst.port}] /book/${id}  cache MISS -> DB`);
      await sleep(22);
      const b=DB.book.find(x=>x.id===id); if(!b) throw new BizException('B0201');
      const out={...b}; Redis.set(cacheNs, id, out, 300); return out;
    },
    async save(book){
      const inst=lbChoose('service-book');
      log('BOOK', `[${inst.port}] /book save (admin)`);
      await sleep(12);
      if(book.id){
        const b=DB.book.find(x=>x.id===book.id); if(!b) throw new BizException('B0201');
        Object.assign(b, book); if(book.total!=null && b.available>book.total) b.available=book.total;
        Redis.evict('book:detail', b.id);
        return {...b};
      }else{
        const nb={...book, id:uid(), available:book.total||0};
        DB.book.push(nb); return {...nb};
      }
    },
    async loanLimit(){
      const inst=lbChoose('service-book');
      log('BOOK', `[${inst.port}] /book/config/loan-limit  (@RefreshScope from Nacos)`);
      await sleep(6);
      return {maxActive:Nacos.getConfig('loan.limit.max-active'), loanDays:Nacos.getConfig('loan.limit.loan-days'), renewDays:Nacos.getConfig('loan.limit.renew-days'), maxRenewals:Nacos.getConfig('loan.limit.max-renewals')};
    },
    async lbPort(){const inst=lbChoose('service-book'); log('BOOK', `[${inst.port}] /book/lb/port`); return {port:inst.port, service:'service-book'};},
    /* public, guest-friendly aggregate for the home page (cross-service via Feign) */
    async stats(){
      const inst=lbChoose('service-book');
      log('BOOK', `[${inst.port}] /book/stats  (public, guest-friendly)`);
      await sleep(15);
      const readers=await ReaderClient.list(); // Feign cross-service aggregation
      const titles=DB.book.length;
      const copies=DB.book.reduce((s,b)=>s+b.total,0);
      const available=DB.book.reduce((s,b)=>s+b.available,0);
      const active=DB.loan.filter(l=>l.status==='BORROWED'||l.status==='OVERDUE').length;
      return {titles, copies, available, activeLoans:active, readers:readers.length, servicesUp:Nacos.registry.filter(i=>i.healthy).length};
    }
  };

  /* ---------- service-loan (consumer / orchestrator, instance :8091) ---------- */
  const LoanService={
    port:8091,
    // @SentinelResource(value="borrowBook", blockHandler, fallback)
    async borrow(tokenPayload, bookId){
      const readerId=+tokenPayload.sub;
      const t0=Date.now();
      // step 4: Sentinel entry
      const gate=Sentinel.entry('borrowBook');
      if(gate.blocked){ Sentinel.exit('borrowBook',Date.now()-t0,false); throw new BizException('S0501'); }
      if(Sentinel.isCircuitOpen('borrowBook')){ log('SENTINEL','[CIRCUIT] borrowBook OPEN -> fallback OrderVO'); return this._borrowFallback(readerId, bookId); }
      log('LOAN', `[${this.port}] POST /order/borrow/${bookId}  reader=${readerId}  @SentinelResource("borrowBook")`);

      try{
        // step 5: Feign -> reader (existence + ACTIVE, BR-7)
        const reader=await ReaderClient.getById(readerId);
        if(reader.status!=='ACTIVE') throw new BizException('B0102'); // "Account blocked"

        // step 6: Feign -> book (existence + borrowable)
        const book=await BookClient.getById(bookId);

        // step 7: local business rules BR-1, BR-2
        const limit=Nacos.getConfig('loan.limit.max-active');
        const active=DB.loan.filter(l=>l.readerId===readerId&&(l.status==='BORROWED'||l.status==='OVERDUE')).length;
        if(active>=limit){ log('LOAN',`[${this.port}] rule BR-1 fail: ${active}/${limit}`); throw new BizException('B0301',`Borrow limit reached (${active}/${limit})`); }
        const dup=DB.loan.some(l=>l.readerId===readerId&&l.bookId===bookId&&(l.status==='BORROWED'||l.status==='OVERDUE'));
        if(dup){ log('LOAN',`[${this.port}] rule BR-2 fail: already hold book ${bookId}`); throw new BizException('B0302'); }

        // step 8: Feign -> conditional atomic stock deduction (BR-3)
        const ded=await BookClient.deductStock(bookId);
        if(ded.updated===0) throw new BizException('B0202');

        // step 9: insert loan row (state -> BORROWED), BR-4 due date
        const loanDays=Nacos.getConfig('loan.limit.loan-days');
        const loan={id:uid(), readerId, bookId, borrowTime:nowSec(), dueTime:nowSec()+loanDays*86400, returnTime:null, renewCount:0, status:'BORROWED'};
        let inserted=true;
        try{ /* simulated insert (could fail if compensationMode) */ if(this._forceInsertFail){ inserted=false; throw new Error('insert failed'); } DB.loan.push(loan); log('LOAN',`[${this.port}] INSERT loan#${loan.id} status=BORROWED due=${fmtDate(loan.dueTime)}`); }
        catch(e){ inserted=false; }
        if(!inserted){
          // compensation: restore stock (best-effort)
          log('LOAN',`[${this.port}] insert FAILED -> compensate BookClient.restoreStock`);
          await BookClient.restoreStock(bookId);
          throw new BizException('E0500','Loan persistence failed; stock compensated');
        }
        Redis.evict('reader:profile', readerId);

        // step 10: aggregated OrderVO
        Sentinel.exit('borrowBook', Date.now()-t0, true);
        return this._orderVO(loan, reader, book);
      }catch(e){
        Sentinel.exit('borrowBook', Date.now()-t0, false);
        if(e.code && /B0/.test(e.code)){ /* business */ }
        throw e;
      }
    },
    _forceInsertFail:false,
    _borrowFallback(readerId, bookId){ return {degraded:true, code:CODES.S0502, readerId, bookId, message:'Circuit open: returning degraded OrderVO'}; },

    async returnLoan(tokenPayload, loanId){
      const inst=lbChoose('service-loan'); log('LOAN',`[${inst.port}] POST /order/return/${loanId}`);
      await sleep(12);
      const loan=DB.loan.find(l=>l.id===loanId); if(!loan) throw new BizException('E0500','loan not found');
      if(loan.status==='RETURNED') throw new BizException('B0402');
      const callerId=+tokenPayload.sub, isAdmin=tokenPayload.role==='ADMIN';
      if(loan.readerId!==callerId && !isAdmin) throw new BizException('A0403','You can only return your own loans');
      // restore stock
      await BookClient.restoreStock(loan.bookId);
      loan.status='RETURNED'; loan.returnTime=nowSec();
      const daysLate=Math.max(0, daysBetween(loan.dueTime, loan.returnTime));
      Redis.evict('reader:profile', loan.readerId);
      log('LOAN',`[${inst.port}] loan#${loan.id} -> RETURNED  daysLate=${daysLate}`);
      const reader=await ReaderClient.getById(loan.readerId), book=await BookClient.getById(loan.bookId);
      return {...this._orderVO(loan, reader, book), daysLate};
    },
    async renew(tokenPayload, loanId){
      const inst=lbChoose('service-loan'); log('LOAN',`[${inst.port}] POST /order/renew/${loanId}`);
      await sleep(12);
      const loan=DB.loan.find(l=>l.id===loanId); if(!loan) throw new BizException('E0500','loan not found');
      if(loan.status!=='BORROWED') throw new BizException('B0401'); // overdue cannot renew (BR-5)
      const maxRenewals=Nacos.getConfig('loan.limit.max-renewals');
      if(loan.renewCount>=maxRenewals) throw new BizException('B0401','Renewal limit reached');
      const renewDays=Nacos.getConfig('loan.limit.renew-days');
      loan.renewCount++; loan.dueTime+=renewDays*86400;
      log('LOAN',`[${inst.port}] loan#${loan.id} renewed (+${renewDays}d) count=${loan.renewCount}/${maxRenewals}`);
      Redis.evict('reader:profile', loan.readerId);
      const reader=await ReaderClient.getById(loan.readerId), book=await BookClient.getById(loan.bookId);
      return this._orderVO(loan, reader, book);
    },
    async my(tokenPayload){
      const inst=lbChoose('service-loan'); const readerId=+tokenPayload.sub;
      log('LOAN',`[${inst.port}] GET /order/my  reader=${readerId}`);
      await sleep(14);
      const loans=DB.loan.filter(l=>l.readerId===readerId).sort((a,b)=>b.borrowTime-a.borrowTime);
      return await Promise.all(loans.map(async l=>{
        const reader=await ReaderClient.getById(l.readerId);
        const book=await BookClient.getById(l.bookId);
        return this._orderVO(l, reader, book);
      }));
    },
    async detail(tokenPayload, loanId){
      const inst=lbChoose('service-loan'); log('LOAN',`[${inst.port}] GET /order/${loanId}`);
      await sleep(10);
      const loan=DB.loan.find(l=>l.id===loanId); if(!loan) throw new BizException('E0500','loan not found');
      const callerId=+tokenPayload.sub, isAdmin=tokenPayload.role==='ADMIN';
      if(loan.readerId!==callerId && !isAdmin) throw new BizException('A0403');
      const reader=await ReaderClient.getById(loan.readerId), book=await BookClient.getById(loan.bookId);
      return this._orderVO(loan, reader, book);
    },
    async overdueScan(){
      const inst=lbChoose('service-loan'); log('LOAN',`[${inst.port}] POST /order/overdue/scan  (scheduler @60s / manual)`);
      await sleep(12);
      let marked=0;
      for(const l of DB.loan){
        if(l.status==='BORROWED' && l.dueTime<nowSec()){ l.status='OVERDUE'; marked++; log('LOAN',`[${inst.port}] loan#${l.id} BORROWED -> OVERDUE (due ${fmtDate(l.dueTime)})`); }
      }
      return {marked, scannedAt:nowSec()};
    },
    async degradeDemo(fail){
      const inst=lbChoose('service-loan');
      log('LOAN',`[${inst.port}] GET /order/degrade/${fail}  @SentinelResource("degradeDemo")`);
      const gate=Sentinel.entry('degradeDemo');
      if(gate.blocked){ log('LOAN',`[${inst.port}] degrade blocked by Sentinel`); return Result({blocked:true}, CODE_MSG.S0501, CODES.S0501); }
      if(fail===1||fail===true||fail==='1'){
        // downstream reader call fails -> Sentinel trips the circuit -> fallback
        log('FEIGN','ReaderClient.health() -> TIMEOUT (simulated downstream failure)');
        await sleep(30);
        Sentinel.tripCircuit('degradeDemo','exception ratio 100%');
        log('LOAN',`[${inst.port}] fallback -> degraded OrderVO (S0502)`);
        return Result({port:inst.port, ts:nowSec(), fallback:true}, 'Degraded response — downstream reader service failed (Sentinel fallback)', CODES.S0502);
      }
      const rp=await ReaderClient.servingPort();
      log('LOAN',`[${inst.port}] normal aggregated response`);
      return Result({port:inst.port, readerPort:rp.port, ts:nowSec()});
    },
    async lbPort(){
      const inst=lbChoose('service-loan');
      // @SentinelResource("orderLbPort", blockHandler) — flow-control QPS rule
      const gate=Sentinel.entry('orderLbPort');
      if(gate.blocked){ log('LOAN',`[${inst.port}] /order/lb/port -> blocked by Sentinel (S0501)`); throw new BizException('S0501'); }
      const t0=Date.now();
      try{
        const rp=await ReaderClient.servingPort();
        log('LOAN',`[${inst.port}] GET /order/lb/port  (also calls reader for cross-service LB demo)`);
        await sleep(8);
        Sentinel.exit('orderLbPort', Date.now()-t0, true);
        return {loanPort:inst.port, readerPort:rp.port};
      }catch(e){ Sentinel.exit('orderLbPort', Date.now()-t0, false); throw e; }
    },
    _orderVO(loan, reader, book){
      return {
        loanId:loan.id, readerId:loan.readerId, bookId:loan.bookId,
        status:loan.status, borrowTime:loan.borrowTime, dueTime:loan.dueTime,
        returnTime:loan.returnTime, renewCount:loan.renewCount,
        reader:{id:reader.id, name:reader.realName, username:reader.username, role:reader.role, status:reader.status},
        book:{id:book.id, title:book.title, author:book.author, category:book.category, isbn:book.isbn}
      };
    }
  };
