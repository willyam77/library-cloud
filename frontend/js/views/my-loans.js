/* =====================================================================
 * Library-Cloud — frontend/js/views/my-loans.js
 * My Loans view (aggregated OrderVO)
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * ===================================================================== */

  /* ---- My Loans ---- */
  const MyLoansView={
    template:`<div>
      <div class="lc-page-title">
        <div><h2>{{ t('My Loans') }}</h2><div class="desc">{{ t('Aggregated OrderVO (loan + reader + book) returned by one request to the orchestrating loan service.') }}</div></div>
        <el-button @click="reload" :icon="Refresh">{{ t('Refresh') }}</el-button>
      </div>
      <el-table :data="loans" v-loading="loading" :empty-text="t('You have no loans yet — borrow from the catalogue.')" style="width:100%">
        <el-table-column :label="t('Book')" min-width="220">
          <template #default="{row}">
            <div style="display:flex;gap:10px;align-items:center">
              <div class="lc-cover" style="width:34px;flex:0 0 34px;border-radius:6px" :style="coverPh(row.book.title)">
                <div class="ph"><span class="big" style="font-size:11px">{{initialsOf(row.book.title)}}</span></div>
                <img v-if="row.book.isbn" v-cover :src="coverUrl(row.book.isbn,'S')" :alt="row.book.title" @error="coverFail" @load="coverOk">
              </div>
              <div style="min-width:0"><strong>{{row.book.title}}</strong><div class="lc-muted" style="font-size:11.5px">{{row.book.author}}</div></div>
            </div>
          </template>
        </el-table-column>
        <el-table-column :label="t('Status')" width="120">
          <template #default="{row}"><span class="st-pill" :class="'st-'+row.status">{{row.status}}</span></template>
        </el-table-column>
        <el-table-column :label="t('Borrowed')" width="150"><template #default="{row}"><span class="mono">{{fmt(row.borrowTime)}}</span></template></el-table-column>
        <el-table-column :label="t('Due')" width="150"><template #default="{row}"><span class="mono">{{fmt(row.dueTime)}}</span><div v-if="row.status==='OVERDUE'" style="color:#c0392b;font-size:11px">{{ t('overdue by {n}d', {n:lateDays(row)}) }}</div></template></el-table-column>
        <el-table-column :label="t('Renewed')" width="90" align="center"><template #default="{row}">{{row.renewCount}}/2</template></el-table-column>
        <el-table-column :label="t('Actions')" width="190" align="right">
          <template #default="{row}">
            <el-button size="small" :disabled="row.status!=='BORROWED'" @click="renew(row)">{{ t('Renew') }}</el-button>
            <el-button size="small" type="warning" :disabled="row.status==='RETURNED'" @click="ret(row)">{{ t('Return') }}</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>`,
    setup(){
      const Refresh=ElementPlusIconsVue.Refresh;
      const loans=ref([]), loading=ref(false);
      const fmt=fmtDate;
      const lateDays=r=>Math.max(0,daysBetween(r.dueTime, nowSec()));
      const reload=async()=>{ loading.value=true; const res=await callResult(http.get('/api/loan/api/order/my')); loading.value=false; if(res.code===CODES.OK) loans.value=res.data; };
      const renew=async(r)=>{ const res=await callResult(http.post('/api/loan/api/order/renew/'+r.loanId), t('Renewed +15 days')); if(res.code===CODES.OK){reload(); http.get('/api/reader/api/reader/me').then(x=>{if(x.code===CODES.OK)Session.profile={...Session.profile,activeLoans:x.data.activeLoans};});} };
      const ret=async(r)=>{ try{await ElMsgBox.confirm(t('Return "{n}"? Stock will be restored.', {n:r.book.title}), t('Confirm'), {type:'warning'});}catch(e){return;} const res=await callResult(http.post('/api/loan/api/order/return/'+r.loanId)); if(res.code===CODES.OK){ ElMsg.success(t('Returned · ')+(res.data.daysLate>0 ? t('{n} day(s) late', {n:res.data.daysLate}) : t('on time'))); reload(); http.get('/api/reader/api/reader/me').then(x=>{if(x.code===CODES.OK)Session.profile={...Session.profile,activeLoans:x.data.activeLoans};}); } };
      onMounted(reload);
      return {loans,loading,reload,renew,ret,fmt,lateDays,Refresh,coverUrl,coverPh,initialsOf,coverFail,coverOk};
    }
  };
