/* =====================================================================
 * Library-Cloud — backend/js/bootstrap.js
 * Service bootstrap + scheduled jobs
 * Registers all 5 instances in Nacos (incl. the 2nd reader instance for the LB demo)
and starts the 60 s overdue scheduler (BR-6) of service-loan
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * Runtime model: gateway :7000 -> service-loan :8091 -> service-reader :8071/:8072
 *                                              \--> service-book  :8081
 *         platform: Nacos :8848 · Redis :6379 · Sentinel :8858 · JWT HS256
 * ===================================================================== */

  /* ---------- bootstrap : register all instances in Nacos + @RefreshScope subs ---------- */
  function bootstrapInfra(){
    Nacos.register('service-reader', 8071);
    Nacos.register('service-reader', 8072); // second instance for LB demo
    Nacos.register('service-book',   8081);
    Nacos.register('service-loan',   8091);
    Nacos.register('api-gateway',    7000);
    // @RefreshScope subscribers (config hot refresh)
    NacosConfigSubscribers.push((key,val)=>{ /* services re-read on next call; nothing to mutate */ });
  }

  /* ---------- overdue scheduler (every 60s) + manual trigger ---------- */
  let overdueTimer=null;
  function startOverdueScheduler(){
    if(overdueTimer) clearInterval(overdueTimer);
    overdueTimer=setInterval(async()=>{ try{ await LoanService.overdueScan(); }catch(e){} }, 60000);
  }
  /* register instances BEFORE any view mounts — views fetch data in onMounted,
   * and child mounted hooks fire before the root's (fixes E0500 toast at boot). */
  bootstrapInfra();
  startOverdueScheduler();
