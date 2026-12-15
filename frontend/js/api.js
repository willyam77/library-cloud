/* =====================================================================
 * Library-Cloud — frontend/js/api.js
 * axios-like HTTP client
 * Every SPA call goes through the gateway (Gateway.handle) — JWT in the Authorization
header; rejected tokens end the session cleanly (v1.1 401 handling)
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * Runtime model: gateway :7000 -> service-loan :8091 -> service-reader :8071/:8072
 *                                              \--> service-book  :8081
 *         platform: Nacos :8848 · Redis :6379 · Sentinel :8858 · JWT HS256
 * ===================================================================== */

  /* ---------- axios-like client through the gateway ---------- */
  const http={
    async request(method, path, body, opts){
      const {status, body:b}=await Gateway.handle(method, path, body||{});
      if(status===401){
        const silent=opts&&opts.silent401;
        if(!silent && b.reason==='invalid' && Session.token){
          // a token was presented but rejected -> genuinely expired/tampered: end the session cleanly
          clearSession();
          ElMsg.error(t('Session expired — please sign in again'));
          go('login');
        }else if(!silent){
          ElMsg.error(t('Unauthorized: {n}', {n:(b&&b.message)||'token'}));
        }
        return {code:b.code, message:b.message, data:null, _401:true};
      }
      if(status===404){ ElMsg.error(t('No route for {n}', {n:path})); return {code:b.code, message:b.message, data:null}; }
      return b; // Result envelope
    },
    get(path, params, opts){ return this.request('GET', path, params||{}, opts); },
    post(path, body, opts){ return this.request('POST', path, body, opts); },
    put(path, body, opts){ return this.request('PUT', path, body, opts); }
  };
