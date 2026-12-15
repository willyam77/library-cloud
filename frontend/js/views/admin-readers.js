/* =====================================================================
 * Library-Cloud — frontend/js/views/admin-readers.js
 * Admin · Readers view (list + overdue scan)
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * ===================================================================== */

  /* ---- Admin · Readers (list + overdue scan) ---- */
  const AdminReadersView={
    template:`<div>
      <div class="lc-page-title">
        <div><h2>{{ t('Admin · Readers') }}</h2><div class="desc">{{ t('FR-04 reader list (admin) and FR-14 overdue scan trigger.') }}</div></div>
        <el-button type="warning" :icon="AlarmClock" :loading="scanning" @click="scan">{{ t('Run overdue scan') }}</el-button>
      </div>
      <div class="lc-grid" style="grid-template-columns:2fr 1fr;gap:14px">
        <div class="lc-card" style="margin-bottom:0">
          <el-table :data="readers" v-loading="loading" size="small" style="width:100%">
            <el-table-column prop="id" label="ID" width="60"></el-table-column>
            <el-table-column :label="t('Reader')" min-width="160"><template #default="{row}"><strong>{{row.realName}}</strong><div class="lc-muted" style="font-size:11px">{{row.username}}</div></template></el-table-column>
            <el-table-column :label="t('Role')" width="100"><template #default="{row}"><span class="role-badge" :class="'role-'+row.role.toLowerCase()">{{row.role}}</span></template></el-table-column>
            <el-table-column :label="t('Status')" width="110"><template #default="{row}"><el-tag size="small" :type="row.status==='ACTIVE'?'success':'danger'">{{row.status}}</el-tag></template></el-table-column>
            <el-table-column :label="t('Active loans')" width="120" align="center"><template #default="{row}">{{activeOf(row.id)}}</template></el-table-column>
          </el-table>
        </div>
        <div class="lc-card" style="margin-bottom:0">
          <div class="lc-card-title">{{ t('Overdue scan result') }}</div>
          <div v-if="lastScan" style="font-size:13px">
            <p>{{ t('Marked') }} <b style="color:#c0392b">{{lastScan.marked}}</b> {{ t('loan(s) BORROWED → OVERDUE.') }}</p>
            <p class="lc-muted mono" style="font-size:11px">{{ t('scannedAt:') }} {{fmt(lastScan.scannedAt)}}</p>
          </div>
          <div v-else class="lc-muted" style="font-size:12.5px">{{ t('No scan run yet. The scheduler also runs automatically every 60 s.') }}</div>
          <el-divider></el-divider>
          <div class="lc-card-title" style="margin-bottom:6px">{{ t('Loan-limit (Nacos config)') }}</div>
          <div style="font-size:12.5px;line-height:1.8">
            <div>max-active: <b>{{limit.maxActive}}</b></div>
            <div>loan-days: <b>{{limit.loanDays}}</b></div>
            <div>renew-days: <b>{{limit.renewDays}}</b></div>
            <div>max-renewals: <b>{{limit.maxRenewals}}</b></div>
            <div class="lc-muted" style="font-size:11px;margin-top:4px">{{ t('Hot-refreshable in the Governance Lab.') }}</div>
          </div>
        </div>
      </div>
    </div>`,
    setup(){
      const AlarmClock=ElementPlusIconsVue.AlarmClock;
      const readers=ref([]), loading=ref(false), scanning=ref(false);
      const lastScan=ref(null);
      const limit=reactive({maxActive:5,loanDays:30,renewDays:15,maxRenewals:2});
      const fmt=fmtDate;
      const activeOf=id=>DB.loan.filter(l=>l.readerId===id&&(l.status==='BORROWED'||l.status==='OVERDUE')).length;
      const reload=async()=>{ loading.value=true; const res=await callResult(http.get('/api/reader/api/reader/list')); loading.value=false; if(res.code===CODES.OK)readers.value=res.data; const lc=await http.get('/api/book/api/book/config/loan-limit'); if(lc.code===CODES.OK)Object.assign(limit, lc.data); };
      const scan=async()=>{ scanning.value=true; const res=await callResult(http.post('/api/loan/api/order/overdue/scan'), t('Scan complete')); scanning.value=false; if(res.code===CODES.OK){lastScan.value=res.data;} };
      onMounted(reload);
      return {readers,loading,reload,scan,scanning,lastScan,limit,activeOf,fmt,AlarmClock};
    }
  };
