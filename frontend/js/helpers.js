/* =====================================================================
 * Library-Cloud — frontend/js/helpers.js
 * UI helpers
 * Open Library covers (v-cover directive: preconnect, async decode, shimmer,
4 s gradient fallback) · Open Library public search API (admin import)
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * Runtime model: gateway :7000 -> service-loan :8091 -> service-reader :8071/:8072
 *                                              \--> service-book  :8081
 *         platform: Nacos :8848 · Redis :6379 · Sentinel :8858 · JWT HS256
 * ===================================================================== */

  /* ---------- Book covers : Open Library public covers API + gradient fallback ---------- */
  function coverUrl(isbn, size){ size=size||'M'; return isbn?('https://covers.openlibrary.org/b/isbn/'+isbn+'-'+size+'.jpg'):''; }
  const COVER_PALETTES=[['#6366f1','#8b5cf6'],['#0ea5e9','#22d3ee'],['#f59e0b','#f97316'],['#10b981','#34d399'],['#ec4899','#f43f5e'],['#8b5cf6','#d946ef'],['#3b82f6','#06b6d4']];
  function titleHash(s){let h=0;for(const c of String(s||'x'))h=(h*31+c.charCodeAt(0))>>>0;return h;}
  function coverPh(title){ const [c1,c2]=COVER_PALETTES[titleHash(title)%COVER_PALETTES.length]; return {background:'linear-gradient(135deg,'+c1+','+c2+')'}; }
  function initialsOf(title){
    const words=String(title||'B').split(/\s+/).filter(Boolean);
    return words.slice(0,2).map(w=>w[0].toUpperCase()).join('');
  }
  const COVER_FALLBACK_MS=4000;
  function _coverDone(el){ if(el._coverTo){ clearTimeout(el._coverTo); el._coverTo=null; } if(el._coverBox){ el._coverBox.classList.remove('lc-loading'); } }
  function coverFail(e){ const el=e.target; _coverDone(el); el.style.display='none'; }  // broken/timeout -> gradient placeholder shows
  function coverOk(e){  const el=e.target; _coverDone(el); el.classList.add('lc-loaded'); }   // arrived -> fade in over the gradient
  /* v-cover: async decode + no-referrer + shimmer while loading + timed fallback to gradient.
     Open Library's covers API is rate-limited and occasionally hangs instead of 404-ing, so a
     bounded timeout guarantees the UI never sits on a blank cover forever. */
  const vCover={
    mounted(el){
      el.decoding='async'; el.referrerPolicy='no-referrer';
      if(!el.loading) el.loading='lazy';
      const box=el.closest('.lc-cover');
      if(box){ el._coverBox=box; box.classList.add('lc-loading'); }
      if(el.complete && el.naturalWidth>0){ _coverDone(el); el.classList.add('lc-loaded'); return; } // already cached
      el._coverTo=setTimeout(()=>{ _coverDone(el); el.style.display='none'; }, COVER_FALLBACK_MS);
    },
    unmounted(el){ if(el._coverTo){ clearTimeout(el._coverTo); el._coverTo=null; } }
  };
  /* Open Library public search API (CORS-enabled) — feeds the catalogue from a real book database */
  async function openLibrarySearch(q, limit){
    limit=limit||12;
    const url='https://openlibrary.org/search.json?q='+encodeURIComponent(q)+'&limit='+(limit*2)+
      '&fields=title,author_name,first_publish_year,isbn,cover_i,edition_count';
    const res=await fetch(url);
    if(!res.ok) throw new Error('Open Library HTTP '+res.status);
    const data=await res.json();
    const seen=new Set(); const out=[];
    for(const d of (data.docs||[])){
      const title=String(d.title||'').trim(); if(!title) continue;
      const key=(title+'|'+((d.author_name&&d.author_name[0])||'')).toLowerCase();
      if(seen.has(key)) continue; seen.add(key);
      const isbns=(d.isbn||[]).filter(x=>x.length===13);
      out.push({title, author:(d.author_name&&d.author_name[0])||'Unknown', year:d.first_publish_year||'',
        isbn:isbns[0]||'', editions:d.edition_count||0});
      if(out.length>=limit) break;
    }
    return out;
  }
