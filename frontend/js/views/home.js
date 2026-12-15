/* =====================================================================
 * Library-Cloud — frontend/js/views/home.js
 * Home landing view (guests + signed-in)
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * ===================================================================== */

  /* ---- Home (landing page for guests + signed-in users) ---- */
  const HomeView={
    template:`<div>
      <section class="lc-hero">
        <div class="lc-hero-inner">
          <div class="lc-hero-text">
            <span class="lc-hero-badge">Distributed library · live microservice simulation</span>
            <h1>Your library, <span class="grad">in the cloud</span>.</h1>
            <p>Borrow, renew and return books through a real distributed pipeline — an API gateway with JWT auth, service discovery, load balancing, flow control, circuit breaking and Redis caching — all running live in your browser. No account needed to browse the shelf.</p>
            <div class="lc-hero-cta">
              <el-button size="large" type="primary" @click="go('catalogue')">Browse the catalogue →</el-button>
              <el-button v-if="!isLoggedIn" size="large" @click="go('login')">Sign in</el-button>
              <el-button v-else size="large" @click="go('loans')">My loans</el-button>
            </div>
            <div class="lc-hero-chips">
              <span>Nacos :8848</span><span>Gateway :7000</span><span>OpenFeign</span><span>LoadBalancer</span><span>Sentinel :8858</span><span>Redis :6379</span>
            </div>
          </div>
          <div class="lc-hero-art">
            <div class="hc" v-for="b in heroBooks" :key="b.id" :style="coverPh(b.title)">
              <img v-if="b.isbn" v-cover :src="coverUrl(b.isbn)" :alt="b.title" @error="coverFail" @load="coverOk">
            </div>
          </div>
        </div>
      </section>

      <div class="lc-stat-grid" v-loading="loading">
        <div class="lc-stat-tile" v-for="t in tiles" :key="t.l">
          <div class="ico" :style="{background:t.bg}">{{t.ico}}</div>
          <div class="v">{{t.v}}</div>
          <div class="l">{{t.l}}</div>
        </div>
      </div>

      <div class="lc-card">
        <div class="lc-card-title">On the shelf now
          <el-button text type="primary" style="margin-left:auto" @click="go('catalogue')">View all {{stats.titles}} titles →</el-button>
        </div>
        <div style="min-height:120px">
          <div class="lc-grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">
            <div v-for="b in featured" :key="b.id" class="lc-book-card" style="cursor:pointer" @click="go('catalogue')">
              <div class="lc-cover" :style="coverPh(b.title)">
                <div class="ph"><span class="big">{{initialsOf(b.title)}}</span><span class="sm">{{b.title}}</span></div>
                <img v-if="b.isbn" v-cover :src="coverUrl(b.isbn)" loading="lazy" :alt="b.title" @error="coverFail" @load="coverOk">
              </div>
              <div class="lc-book-title" style="font-size:12.5px">{{b.title}}</div>
              <div class="lc-book-author">{{b.author}}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="lc-card">
        <div class="lc-card-title">Request path — every click travels the whole pipeline</div>
        <div class="lc-arch">
          <div class="lc-arch-box"><div class="t">🖥 Browser SPA</div><div class="d">Vue 3 + Element Plus · single page, no build step</div></div>
          <div class="lc-arch-arrow">→</div>
          <div class="lc-arch-box" style="border-color:#c7d2fe;background:#f5f7ff"><div class="t">🔐 Gateway :7000</div><div class="d">JWT filter · route prefixes · RBAC · CORS</div></div>
          <div class="lc-arch-arrow">→</div>
          <div class="lc-arch-box"><div class="t">⚙️ Loan :8091</div><div class="d">Orchestrator · business rules · Sentinel resources</div></div>
          <div class="lc-arch-arrow">→</div>
          <div class="lc-arch-box"><div class="t">👥 Reader :8071/:8072</div><div class="d">Auth + profiles · 2 instances behind LoadBalancer</div></div>
          <div class="lc-arch-arrow">→</div>
          <div class="lc-arch-box"><div class="t">📚 Book :8081</div><div class="d">Catalogue + stock · Redis-cached details</div></div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:12px">
          <el-tag size="small" effect="plain" round>Nacos · discovery + config :8848</el-tag>
          <el-tag size="small" effect="plain" round>Redis · Spring Cache :6379</el-tag>
          <el-tag size="small" effect="plain" round>Sentinel · flow + circuit :8858</el-tag>
          <el-tag size="small" effect="plain" round>Open Library · covers + import</el-tag>
        </div>
      </div>

      <div class="lc-grid" style="grid-template-columns:repeat(auto-fit,minmax(250px,1fr))">
        <div class="lc-card lc-book-card role-card" style="margin-bottom:0" @click="go('catalogue')" role="button">
          <div class="role-card-ico" style="background:#eef2ff">👀</div>
          <h3>For guests</h3>
          <p>Browse and search the whole catalogue without an account. Open any book for stock, shelf location and its live Redis cache state.</p>
          <el-button text type="primary">Open the catalogue →</el-button>
        </div>
        <div class="lc-card lc-book-card role-card" style="margin-bottom:0" @click="isLoggedIn?go('loans'):go('login')" role="button">
          <div class="role-card-ico" style="background:#e6f7ed">📖</div>
          <h3>For readers</h3>
          <p>Sign in to borrow available copies, renew loans (up to 2 × 15 days) and return anytime. Business rules BR-1…BR-8 guard every step.</p>
          <el-button text type="primary">{{isLoggedIn?'My loans →':'Sign in →'}}</el-button>
        </div>
        <div class="lc-card lc-book-card role-card" style="margin-bottom:0" @click="go('governance')" role="button">
          <div class="role-card-ico" style="background:#fdecec">🛠️</div>
          <h3>For admins</h3>
          <p>Manage books and stock, run the overdue scan, hot-push Nacos config and fire Sentinel flow/circuit demos in the Governance Lab.</p>
          <el-button text type="primary">Open the Governance Lab →</el-button>
        </div>
      </div>
    </div>`,
    setup(){
      const loading=ref(false);
      const stats=reactive({titles:0,copies:0,available:0,activeLoans:0,readers:0,servicesUp:0});
      const featured=ref([]);
      const heroBooks=computed(()=>featured.value.slice(0,4));
      const load=async()=>{
        loading.value=true;
        const [s,list]=await Promise.all([
          http.get('/api/book/api/book/stats'),
          http.get('/api/book/api/book/list',{page:1,size:24})
        ]);
        if(s.code===CODES.OK) Object.assign(stats,s.data);
        if(list.code===CODES.OK) featured.value=list.data.items.filter(b=>b.available>0).slice(0,6);
        loading.value=false;
      };
      const bgs=['#eef2ff','#fff7e6','#e6f7ed','#fef2f2','#eff6ff','#ecfdf5'];
      const icos=['📚','📦','✅','🔁','👥','🟢'];
      const labels=['Titles','Copies on shelf','Available now','Active loans','Readers','Services UP'];
      const tiles=computed(()=>[stats.titles,stats.copies,stats.available,stats.activeLoans,stats.readers,stats.servicesUp].map((v,i)=>({ico:icos[i],v,l:labels[i],bg:bgs[i]})));
      onMounted(load);
      return {stats,featured,heroBooks,loading,tiles,go,isLoggedIn,Session,coverUrl,coverPh,initialsOf,coverFail,coverOk};
    }
  };

  /* =========================== ROOT APP =========================== */
