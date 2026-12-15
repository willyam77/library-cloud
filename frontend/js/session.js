/* =====================================================================
 * Library-Cloud — frontend/js/session.js
 * Session store + hash router + toast helpers
 * Session{token,profile} · role-based route guards (VISITOR/READER/ADMIN) · callResult
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * Runtime model: gateway :7000 -> service-loan :8091 -> service-reader :8071/:8072
 *                                              \--> service-book  :8081
 *         platform: Nacos :8848 · Redis :6379 · Sentinel :8858 · JWT HS256
 * ===================================================================== */

  /* ---------- app session + router ---------- */
  const Session=reactive({token:null, profile:null});
  function setSession(token, profile){ Session.token=token; Session.profile=profile; CURRENT_TOKEN=token; }
  function clearSession(){ Session.token=null; Session.profile=null; CURRENT_TOKEN=null; }
  const isLoggedIn=computed(()=>!!Session.token);
  const isAdmin=computed(()=>Session.profile&&Session.profile.role==='ADMIN');
  const isReader=computed(()=>Session.profile&&Session.profile.role==='READER');

  const ROUTES=[
    {name:'home',          label:'Home',              icon:'HomeFilled',    roles:['VISITOR','READER','ADMIN']},
    {name:'catalogue',     label:'Catalogue',         icon:'Reading',       roles:['VISITOR','READER','ADMIN']},
    {name:'loans',         label:'My Loans',          icon:'Tickets',       roles:['READER','ADMIN']},
    {name:'admin-books',   label:'Admin · Books',     icon:'Box',           roles:['ADMIN']},
    {name:'admin-readers', label:'Admin · Readers',   icon:'User',          roles:['ADMIN']},
    {name:'governance',    label:'Governance Lab',    icon:'Cpu',           roles:['ADMIN']},
  ];
  const router=reactive({current:'home'});
  function go(name){ router.current=name; try{location.hash=name;}catch(e){} }
  function syncHash(){ const h=(location.hash||'').replace(/^#\/?/,''); if(h==='login'||ROUTES.some(r=>r.name===h)) router.current=h; }
  window.addEventListener('hashchange', syncHash);

  /* helper: guard a view by role; redirect if not allowed */
  function guardRole(){
    if(router.current==='login') return 'login';       // login view always allowed
    const cur=ROUTES.find(r=>r.name===router.current);
    if(!cur) return 'home';
    const role=Session.profile?Session.profile.role:'VISITOR';
    if(!cur.roles.includes(role)){
      if(role==='VISITOR') return 'login';
      return 'home';
    }
    return router.current;
  }

  /* toast helpers mapped to Result codes */
  async function callResult(promise, okMsg){
    const res=await promise;
    if(res.code===CODES.OK){ if(okMsg) ElMsg.success(okMsg); return res; }
    const tone = res.code===CODES.A0401||res.code===CODES.A0403?'error': (res.code===CODES.S0501?'warning':'error');
    ElMsg[tone]({message:`[${res.code}] ${tb(res.message, res.code)}`, duration:3200});
    return res;
  }

  /* =========================== VIEWS =========================== */
