/* =====================================================================
 * Library-Cloud — backend/js/common.js
 * library-common — shared module
 * Result envelope {code,message,data} · BizException · error codes · shared utils
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * Runtime model: gateway :7000 -> service-loan :8091 -> service-reader :8071/:8072
 *                                              \--> service-book  :8081
 *         platform: Nacos :8848 · Redis :6379 · Sentinel :8858 · JWT HS256
 * ===================================================================== */

  /* ---------- shared utils ---------- */
  const nowSec = () => Math.floor(Date.now()/1000);
  const uid = (()=>{let i=1000;return()=>++i;})();
  const sleep = (ms)=>new Promise(r=>setTimeout(r,ms));
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function b64url(input){ // input: string or ArrayBuffer
    let bytes;
    if(typeof input==='string'){bytes=new TextEncoder().encode(input);}
    else{bytes=new Uint8Array(input);}
    let s='';for(const b of bytes)s+=String.fromCharCode(b);
    return btoa(s).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
  }
  function b64urlDecode(str){
    str=str.replace(/-/g,'+').replace(/_/g,'/');
    while(str.length%4)str+='=';
    const bin=atob(str),bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  const fmtDate=(ts)=>{if(!ts)return'—';const d=new Date(ts*1000);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');};
  const daysBetween=(a,b)=>Math.floor((b-a)/86400);

  /* ---------- Result envelope + BizException + error codes (library-common) ---------- */
  const CODES = {
    OK:0, A0401:'A0401', A0403:'A0403', B0101:'B0101', B0102:'B0102', B0201:'B0201',
    B0202:'B0202', B0301:'B0301', B0302:'B0302', B0401:'B0401', B0402:'B0402',
    S0501:'S0501', S0502:'S0502', E0500:'E0500'
  };
  const CODE_MSG = {
    A0401:'Unauthorized — missing, expired or tampered token',
    A0403:'Administrator role required',
    B0101:'Reader not found',
    B0102:'Account blocked',
    B0201:'Book not found',
    B0202:'Out of stock',
    B0301:'Borrow limit reached',
    B0302:'You already hold this book',
    B0401:'Overdue loans cannot be renewed',
    B0402:'Loan already returned',
    S0501:'Request too frequent (flow control)',
    S0502:'Degraded response (fallback)',
    E0500:'Internal error'
  };
  function Result(data=null, message='success', code=CODES.OK){return {code,message,data};}
  class BizException extends Error{
    constructor(code, message){super(message||CODE_MSG[code]||'business error');this.code=code;this.biz=true;}
  }
