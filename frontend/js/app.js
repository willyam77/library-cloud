/* =====================================================================
 * Library-Cloud — frontend/js/app.js
 * Root component + application mount
 * Shell layout (collapsible sidebar, glass topbar) · registers icons, v-cover directive,
view components and the global error handler, then mounts #app
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * Runtime model: gateway :7000 -> service-loan :8091 -> service-reader :8071/:8072
 *                                              \--> service-book  :8081
 *         platform: Nacos :8848 · Redis :6379 · Sentinel :8858 · JWT HS256
 * ===================================================================== */

  const App={
    template:`<div class="lc-shell">
      <!-- sidebar -->
      <aside class="lc-aside" :class="{collapsed}">
        <div class="lc-brand">
          <div class="lc-logo">📚</div>
          <div v-if="!collapsed">
            <div class="lc-brand-title">Library-Cloud</div>
            <div class="lc-brand-sub">SPRING CLOUD · 231091005</div>
          </div>
        </div>
        <nav class="lc-nav">
          <div v-for="r in nav" :key="r.name" class="lc-nav-item" :class="{active:current===r.name}" @click="go(r.name)">
            <span class="ico"><el-icon><component :is="r.icon"/></el-icon></span>
            <span class="lc-nav-label">{{r.label}}</span>
          </div>
          <div v-if="!isLoggedIn" class="lc-nav-item" :class="{active:current==='login'}" @click="go('login')">
            <span class="ico"><el-icon><component :is="'UserFilled'"/></el-icon></span>
            <span class="lc-nav-label">Sign in</span>
          </div>
        </nav>
        <div class="lc-aside-foot">
          <div>WALID EL KOUTI · SOLO</div>
          <div>RAD v1.1 · 2025-11-26</div>
          <div style="margin-top:4px;color:#8fa7ff">guests browse free</div>
        </div>
      </aside>

      <!-- main -->
      <div class="lc-main">
        <header class="lc-topbar">
          <el-button text @click="collapsed=!collapsed" style="padding:6px"><el-icon :size="20"><component :is="collapsed?'Expand':'Fold'"/></el-icon></el-button>
          <h1>{{title}}</h1>
          <template v-if="isLoggedIn">
            <span class="lc-chip ok"><span class="dot"></span>{{Session.profile.realName}}</span>
            <span class="role-badge" :class="'role-'+Session.profile.role.toLowerCase()">{{Session.profile.role}}</span>
            <span v-if="Session.profile.activeLoans!=null" class="lc-chip">{{Session.profile.activeLoans}} active</span>
            <el-button text type="danger" @click="logout">Sign out</el-button>
          </template>
          <template v-else>
            <span class="lc-chip">visitor</span>
            <el-button type="primary" size="small" @click="go('login')">Sign in</el-button>
          </template>
        </header>
        <main class="lc-views">
          <div class="lc-container">
            <transition name="lc-fade" mode="out-in">
              <component :is="viewComp"></component>
            </transition>
          </div>
        </main>
      </div>

      <!-- Libby — floating AI assistant (all roles incl. guest) -->
      <chatbot-widget></chatbot-widget>
    </div>`,
    setup(){
      const collapsed=ref(window.innerWidth<860);
      const iconNames={home:'HomeFilled',catalogue:'Reading',loans:'Tickets','admin-books':'Box','admin-readers':'User',governance:'Cpu'};
      const nav=computed(()=>ROUTES.filter(r=>{ const role=Session.profile?Session.profile.role:'VISITOR'; return r.roles.includes(role); }).map(r=>({...r,icon:iconNames[r.name]})));
      const current=computed(()=>guardRole());
      const viewComp=computed(()=>{
        const c=current.value;
        if(c==='home')return HomeView;
        if(c==='login')return LoginView;
        if(c==='catalogue')return CatalogueView;
        if(c==='loans')return MyLoansView;
        if(c==='admin-books')return AdminBooksView;
        if(c==='admin-readers')return AdminReadersView;
        if(c==='governance')return GovernanceView;
        return HomeView;
      });
      const titleMap={home:'Home',login:'Sign in',catalogue:'Book Catalogue',loans:'My Loans','admin-books':'Admin · Books & Stock','admin-readers':'Admin · Readers',governance:'Governance Lab'};
      const title=computed(()=>titleMap[current.value]||'Library-Cloud');
      const logout=()=>{ clearSession(); ElMsg.success('Signed out'); go('home'); };

      onMounted(()=>{ syncHash(); if(!location.hash)go('home'); });
      return {collapsed,nav,current,viewComp,title,isLoggedIn,Session,go,logout};
    }
  };

  const app=createApp(App);
  app.use(ElementPlus);
  for(const [k,comp] of Object.entries(ElementPlusIconsVue)) app.component(k, comp);
  app.directive('cover', vCover);
  app.component('LoginView',LoginView);
  app.component('HomeView',HomeView);
  app.component('CatalogueView',CatalogueView);
  app.component('MyLoansView',MyLoansView);
  app.component('AdminBooksView',AdminBooksView);
  app.component('AdminReadersView',AdminReadersView);
  app.component('GovernanceView',GovernanceView);
  app.component('ChatbotWidget',ChatbotWidget);
  app.config.errorHandler=(err)=>{ console.error('[App error]', err); };
  app.mount('#app');
