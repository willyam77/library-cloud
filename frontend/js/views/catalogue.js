/* =====================================================================
 * Library-Cloud — frontend/js/views/catalogue.js
 * Catalogue view (guest-friendly)
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * ===================================================================== */

  /* ---- Catalogue (guest-friendly · covers from Open Library) ---- */
  const CatalogueView={
    template:`<div>
      <div class="lc-page-title">
        <div><h2>{{ t('Book Catalogue') }}</h2><div class="desc">{{ t('Search the shelf and borrow an available copy — the borrow flow crosses gateway → loan → reader → book (Feign). Guests browse freely.') }}</div></div>
        <el-tag v-if="!isLoggedIn" type="warning" effect="light" round>{{ t('Browsing as guest · sign in to borrow') }}</el-tag>
      </div>
      <div class="lc-card">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
          <el-input v-model="q" :placeholder="t('Title / author / category / ISBN')" clearable style="max-width:300px" @keyup.enter="search" :prefix-icon="Search"></el-input>
          <el-select v-model="cat" :placeholder="t('Category')" clearable style="width:170px" @change="search">
            <el-option v-for="c in cats" :key="c" :label="c" :value="c"></el-option>
          </el-select>
          <el-button type="primary" @click="search" :icon="Search">{{ t('Search') }}</el-button>
          <el-button @click="reset">{{ t('Reset') }}</el-button>
          <span class="lc-muted" style="font-size:12px;margin-left:auto">{{ t('{n} title(s)', {n:data.total}) }}</span>
        </div>
        <el-alert v-if="!isLoggedIn" type="info" :closable="false" show-icon style="margin-top:12px"
          :title="t('Browsing as a guest — no account needed')"
          :description="t('Open any book for details, stock and its live Redis cache state. Sign in with a demo account to borrow.')"></el-alert>
      </div>

      <div v-if="loading" class="lc-grid" style="grid-template-columns:repeat(auto-fill,minmax(182px,1fr))">
        <div class="lc-skel-card" v-for="i in 8" :key="'sk'+i">
          <el-skeleton animated>
            <template #template>
              <el-skeleton-item variant="image" class="sq"></el-skeleton-item>
              <el-skeleton-item variant="text" style="width:85%"></el-skeleton-item>
              <el-skeleton-item variant="text" style="width:55%"></el-skeleton-item>
            </template>
          </el-skeleton>
        </div>
      </div>

      <div v-else class="lc-grid" style="grid-template-columns:repeat(auto-fill,minmax(182px,1fr))">
        <div class="lc-card lc-book-card" v-for="b in data.items" :key="b.id" style="margin-bottom:0;cursor:pointer;display:flex;flex-direction:column" @click="open(b)">
          <div class="lc-cover" :style="coverPh(b.title)">
            <div class="ph"><span class="big">{{initialsOf(b.title)}}</span><span class="sm">{{b.title}}</span></div>
            <img v-if="b.isbn" v-cover :src="coverUrl(b.isbn)" loading="lazy" :alt="b.title" @error="coverFail" @load="coverOk">
            <span class="stock" :class="{out:b.available<=0}">{{ b.available>0 ? t('{n} available', {n:b.available}) : t('out of stock') }}</span>
          </div>
          <div class="lc-book-title">{{b.title}}</div>
          <div class="lc-book-author">{{b.author}}</div>
          <div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">
            <el-tag size="small" effect="plain" round>{{b.category}}</el-tag>
            <el-tag size="small" effect="plain" round class="mono">{{b.isbn}}</el-tag>
          </div>
          <div style="margin-top:auto;padding-top:12px;display:flex;gap:8px">
            <el-button size="small" style="flex:1" @click.stop="open(b)">{{ t('Detail') }}</el-button>
            <el-button size="small" type="primary" style="flex:1" :disabled="!isLoggedIn||b.available<=0" @click.stop="borrow(b)" :loading="borrowing===b.id">{{ t('Borrow') }}</el-button>
          </div>
        </div>
      </div>
      <div v-if="!loading&&data.items.length===0" class="lc-empty">{{ t('No books match your search.') }}</div>
      <div v-if="!loading&&data.total>data.items.length" class="lc-empty" style="padding:8px">
        <el-button text type="primary" @click="loadMore">{{ t('Load more ({n} more)', {n:data.total-data.items.length}) }}</el-button>
      </div>

      <el-dialog v-model="dlg" :title="detail?detail.title:''" width="700">
        <div v-if="detail" style="display:flex;gap:20px;flex-wrap:wrap">
          <div class="lc-cover" style="width:150px;flex:0 0 150px" :style="coverPh(detail.title)">
            <div class="ph"><span class="big">{{initialsOf(detail.title)}}</span><span class="sm">{{detail.title}}</span></div>
            <img v-if="detail.isbn" v-cover :src="coverUrl(detail.isbn,'L')" :alt="detail.title" @error="coverFail" @load="coverOk">
          </div>
          <div style="flex:1;min-width:230px">
            <div class="kv" style="grid-template-columns:100px 1fr">
              <span class="k">{{ t('Author') }}</span><span>{{detail.author}}</span>
              <span class="k">{{ t('Category') }}</span><span>{{detail.category}}</span>
              <span class="k">{{ t('ISBN') }}</span><span class="mono">{{detail.isbn}}</span>
              <span class="k">{{ t('Shelf') }}</span><span>{{detail.shelf}}</span>
              <span class="k">{{ t('Copies') }}</span><span><b>{{detail.available}}</b> / {{detail.total}} {{ t('available') }}</span>
            </div>
            <div style="margin-top:10px">
              <a v-if="detail.isbn" class="lc-muted" style="font-size:11.5px" :href="'https://openlibrary.org/isbn/'+detail.isbn" target="_blank" rel="noopener">{{ t('View on Open Library ↗') }}</a>
            </div>
            <el-divider style="margin:12px 0"></el-divider>
            <div style="font-size:12.5px"><strong>Spring Cache · Redis</strong>
              <div style="margin-top:6px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                <span class="lc-muted">{{ t('cache state:') }}</span>
                <el-tag size="small" round :type="cacheState==='HIT'?'success':'warning'">{{cacheState}}</el-tag>
                <span class="lc-muted">{{ t('TTL left:') }}</span>
                <div class="ttlbar" style="flex:1;min-width:120px;max-width:220px"><i :style="{width:ttlPct+'%'}"></i></div>
                <span class="mono" style="font-size:11px">{{ttlSec}}s</span>
              </div>
            </div>
          </div>
        </div>
        <template #footer>
          <el-button @click="dlg=false">{{ t('Close') }}</el-button>
          <el-button type="primary" :disabled="!isLoggedIn||!detail||detail.available<=0" @click="borrow(detail)" :loading="borrowing===detail.id">{{ t('Borrow this book') }}</el-button>
        </template>
      </el-dialog>
    </div>`,
    setup(){
      const Search=ElementPlusIconsVue.Search;
      const q=ref(''), cat=ref('');
      const cats=['Software','Programming','Management','Databases','Networks','General'];
      const data=reactive({items:[],total:0,page:1,size:24});
      const dlg=ref(false), detail=ref(null);
      const cacheState=ref('MISS'), ttlSec=ref(0), ttlPct=ref(0);
      const borrowing=ref(null);
      const loading=ref(false);
      let ttlTimer=null;

      const reload=async(append)=>{
        loading.value=!append;
        const page=append?data.page+1:1;
        const res=await callResult(http.get('/api/book/api/book/list',{keyword:q.value,category:cat.value,page:page,size:data.size}));
        if(res.code===CODES.OK){
          data.total=res.data.total;
          data.items=append?data.items.concat(res.data.items):res.data.items;
          data.page=page;
        }
        loading.value=false;
      };
      const search=()=>reload(false);
      const loadMore=()=>reload(true);
      const reset=()=>{q.value='';cat.value='';reload(false);};

      const open=async(b)=>{
        dlg.value=true; detail.value=null; cacheState.value='MISS'; ttlSec.value=0; ttlPct.value=0;
        const res=await callResult(http.get('/api/book/api/book/'+b.id));
        if(res.code===CODES.OK){
          detail.value=res.data;
          // detect cache hit from log tail
          const last=LogStore.lines.filter(l=>l.tag==='BOOK').slice(-1)[0];
          cacheState.value = (last&&/cache MISS/.test(last.msg))?'MISS':'HIT';
          tickTtl();
        }
      };
      const tickTtl=()=>{
        if(ttlTimer)clearInterval(ttlTimer);
        const upd=()=>{ if(!detail.value){return;} const tl=Redis.ttl('book:detail', detail.value.id); ttlSec.value=tl; ttlPct.value=tl?clamp(Math.round(tl/300*100),0,100):0; if(tl<=0){clearInterval(ttlTimer);} };
        upd(); ttlTimer=setInterval(upd,1000);
      };

      const borrow=async(b)=>{
        const res=await callResult(http.post('/api/loan/api/order/borrow/'+b.id), t('Borrowed: {n}', {n:b.title}));
        if(res.code===CODES.OK){
          borrowing.value=b.id;
          setTimeout(()=>{borrowing.value=null; reload(false);}, 250);
          // refresh my loans count + catalogue availability
          if(Session.profile){ http.get('/api/reader/api/reader/me').then(r=>{ if(r.code===CODES.OK) Session.profile={...Session.profile, activeLoans:r.data.activeLoans}; }); }
          dlg.value=false;
        }
      };
      onMounted(reload);
      return {q,cat,cats,data,search,reset,loadMore,loading,dlg,detail,open,borrow,borrowing,cacheState,ttlSec,ttlPct,isLoggedIn,Search,coverUrl,coverPh,initialsOf,coverFail,coverOk};
    }
  };
