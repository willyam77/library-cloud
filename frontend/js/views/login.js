/* =====================================================================
 * Library-Cloud — frontend/js/views/login.js
 * Login view
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * ===================================================================== */

  /* ---- Login ---- */
  const LoginView={
    template:`<div class="lc-card" style="max-width:440px;margin:40px auto">
      <div style="text-align:center;margin-bottom:18px">
        <div class="lc-logo" style="width:54px;height:54px;margin:0 auto 12px;font-size:26px">📚</div>
        <h2 style="margin:0;font-size:21px">Library-Cloud</h2>
        <p class="lc-muted" style="margin:6px 0 0;font-size:12.5px">{{ t('A distributed library lending system · Spring Cloud governance stack') }}</p>
      </div>
      <el-form :model="form" label-position="top" @submit.prevent="doLogin">
        <el-form-item :label="t('Username')">
          <el-input v-model="form.username" placeholder="admin / reader1 / reader2 / reader3" size="large" :prefix-icon="User"></el-input>
        </el-form-item>
        <el-form-item :label="t('Password')">
          <el-input v-model="form.password" type="password" placeholder="admin123 / reader123" size="large" show-password :prefix-icon="Lock" @keyup.enter="doLogin"></el-input>
        </el-form-item>
        <el-button type="primary" size="large" style="width:100%" :loading="loading" @click="doLogin">{{ t('Sign in') }}</el-button>
      </el-form>
      <el-divider>{{ t('Quick demo accounts') }}</el-divider>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center">
        <el-button v-for="a in accounts" :key="a.u" size="small" @click="quick(a)">{{a.u}}<span class="lc-muted" style="margin-left:4px">{{ a.tag==='(blocked)' ? t('(blocked)') : a.tag }}</span></el-button>
      </div>
      <p class="lc-muted" style="font-size:11.5px;margin-top:14px;text-align:center" v-html="t('JWT HS256 · 2h expiry · Authorization header only.<br/>Guests can browse the whole catalogue without an account — signing in unlocks borrowing.')"></p>
    </div>`,
    setup(){
      const User=ElementPlusIconsVue.User, Lock=ElementPlusIconsVue.Lock;
      const form=reactive({username:'', password:''});
      const loading=ref(false);
      const accounts=[{u:'admin',p:'admin123',tag:'(ADMIN)'},{u:'reader1',p:'reader123',tag:''},{u:'reader2',p:'reader123',tag:''},{u:'reader3',p:'reader123',tag:'(blocked)'}];
      const quick=a=>{form.username=a.u;form.password=a.p;};
      const doLogin=async()=>{
        if(!form.username||!form.password){ElMsg.warning(t('Enter username and password'));return;}
        loading.value=true;
        const res=await callResult(http.post('/api/reader/auth/login',{username:form.username,password:form.password}));
        loading.value=false;
        if(res.code===CODES.OK){ setSession(res.data.token, res.data.profile); ElMsg.success(t('Welcome, {n}', {n:res.data.profile.realName})); go('home'); }
      };
      return {form,loading,accounts,quick,doLogin,User,Lock};
    }
  };
