/* =====================================================================
 * Library-Cloud — frontend/js/views/admin-books.js
 * Admin · Books view (CRUD + Open Library import)
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * ===================================================================== */

  /* ---- Admin · Books (CRUD + stock + Open Library import) ---- */
  const AdminBooksView={
    template:`<div>
      <div class="lc-page-title">
        <div><h2>{{ t('Admin · Books & Stock') }}</h2><div class="desc">{{ t('FR-07 — create/edit books and adjust total copies; available copies change accordingly. Feed the catalogue from Open Library.') }}</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <el-button :icon="Download" @click="olDlg=true">{{ t('Import from Open Library') }}</el-button>
          <el-button type="primary" :icon="Plus" @click="add">{{ t('New book') }}</el-button>
        </div>
      </div>
      <div class="lc-card">
        <el-input v-model="q" :placeholder="t('Filter')" clearable style="max-width:240px;margin-bottom:10px" :prefix-icon="Search" @input="reload"></el-input>
        <el-table :data="data.items" v-loading="loading" size="small" style="width:100%">
          <el-table-column :label="t('Cover')" width="64">
            <template #default="{row}">
              <div class="lc-cover" style="width:36px;border-radius:6px" :style="coverPh(row.title)">
                <div class="ph"><span class="big" style="font-size:11px">{{initialsOf(row.title)}}</span></div>
                <img v-if="row.isbn" v-cover :src="coverUrl(row.isbn,'S')" :alt="row.title" @error="coverFail" @load="coverOk">
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="id" label="ID" width="60"></el-table-column>
          <el-table-column :label="t('Title')" min-width="180"><template #default="{row}"><strong>{{row.title}}</strong></template></el-table-column>
          <el-table-column prop="author" :label="t('Author')" min-width="150"></el-table-column>
          <el-table-column prop="category" :label="t('Category')" width="110"></el-table-column>
          <el-table-column :label="t('Stock')" width="110" align="center"><template #default="{row}"><b>{{row.available}}</b>/{{row.total}}</template></el-table-column>
          <el-table-column prop="isbn" label="ISBN" width="140" class-name="mono"></el-table-column>
          <el-table-column label="" width="90" align="right"><template #default="{row}"><el-button size="small" text @click="edit(row)">{{ t('Edit') }}</el-button></template></el-table-column>
        </el-table>
      </div>
      <el-dialog v-model="dlg" :title="form.id ? t('Edit book') : t('New book')" width="540">
        <el-form :model="form" label-width="120px">
          <el-form-item :label="t('Title')"><el-input v-model="form.title"></el-input></el-form-item>
          <el-form-item :label="t('Author')"><el-input v-model="form.author"></el-input></el-form-item>
          <el-form-item :label="t('Category')"><el-select v-model="form.category" style="width:100%"><el-option v-for="c in cats" :key="c" :label="c" :value="c"></el-option></el-select></el-form-item>
          <el-form-item :label="t('ISBN')"><el-input v-model="form.isbn" class="mono"></el-input></el-form-item>
          <el-form-item :label="t('Shelf')"><el-input v-model="form.shelf"></el-input></el-form-item>
          <el-form-item :label="t('Total copies')"><el-input-number v-model="form.total" :min="0" :max="50"></el-input-number></el-form-item>
          <el-form-item :label="t('Available')"><el-input-number v-model="form.available" :min="0" :max="form.total"></el-input-number></el-form-item>
        </el-form>
        <template #footer><el-button @click="dlg=false">{{ t('Cancel') }}</el-button><el-button type="primary" @click="save" :loading="saving">{{ t('Save') }}</el-button></template>
      </el-dialog>

      <el-dialog v-model="olDlg" :title="t('Import from Open Library')" width="680">
        <p class="lc-muted" style="margin:0 0 12px;font-size:12.5px" v-html="t('Search the public <b>Open Library</b> database (openlibrary.org) and import any title straight into your catalogue through the gateway — imported books get a live cover automatically.')"></p>
        <div style="display:flex;gap:8px">
          <el-input v-model="olQ" :placeholder="olPlaceholder" clearable :prefix-icon="Search" @keyup.enter="olSearch"></el-input>
          <el-button type="primary" :loading="olLoading" @click="olSearch">{{ t('Search') }}</el-button>
        </div>
        <el-alert v-if="olErr" :title="olErr" type="warning" :closable="false" style="margin-top:10px"></el-alert>
        <div v-loading="olLoading" :element-loading-text="t('Querying openlibrary.org…')" style="min-height:140px;margin-top:6px;max-height:420px;overflow-y:auto">
          <div v-for="r in olResults" :key="r.isbn+r.title" class="ol-row">
            <div class="lc-cover" :style="coverPh(r.title)">
              <div class="ph"><span class="big" style="font-size:13px">{{initialsOf(r.title)}}</span></div>
              <img v-if="r.isbn" v-cover :src="coverUrl(r.isbn,'S')" :alt="r.title" @error="coverFail" @load="coverOk">
            </div>
            <div style="flex:1;min-width:0">
              <div class="t">{{r.title}}</div>
              <div class="m">{{r.author}}<span v-if="r.year"> · {{r.year}}</span><span v-if="r.editions"> · {{ t('{n} editions', {n:r.editions}) }}</span></div>
              <div class="m mono">{{r.isbn||t('no ISBN — gradient cover')}}</div>
            </div>
            <el-button size="small" type="primary" plain :disabled="olImported.has(r.isbn+r.title)" @click="olImport(r)">{{ olImported.has(r.isbn+r.title) ? t('Imported ✓') : t('Import') }}</el-button>
          </div>
          <div v-if="!olLoading&&!olResults.length&&!olErr" class="lc-empty" style="padding:26px">{{ t('Results from Open Library appear here.') }}</div>
        </div>
        <template #footer><el-button @click="olDlg=false">{{ t('Done') }}</el-button></template>
      </el-dialog>
    </div>`,
    setup(){
      const Plus=ElementPlusIconsVue.Plus, Search=ElementPlusIconsVue.Search, Download=ElementPlusIconsVue.Download;
      const q=ref(''), data=reactive({items:[],total:0}), loading=ref(false);
      const cats=['Software','Programming','Management','Databases','Networks','General'];
      const dlg=ref(false), saving=ref(false);
      const blank=()=>({id:null,title:'',author:'',category:'Software',isbn:'',shelf:'',total:1,available:1});
      const form=reactive(blank());
      const olPlaceholder=computed(()=>t('e.g. clean code, toni morrison, 9780132350884'));
      const reload=async()=>{ loading.value=true; const res=await http.get('/api/book/api/book/list',{keyword:q.value,page:1,size:50}); loading.value=false; if(res.code===CODES.OK)data.items=res.data.items; };
      const add=()=>{Object.assign(form,blank());dlg.value=true;};
      const edit=b=>{Object.assign(form,{...b});dlg.value=true;};
      const save=async()=>{ saving.value=true; const res=await callResult(http.put('/api/book/api/book',form), t('Saved')); saving.value=false; if(res.code===CODES.OK){dlg.value=false;reload();} };

      /* Open Library import */
      const olDlg=ref(false), olQ=ref(''), olLoading=ref(false), olErr=ref('');
      const olResults=ref([]);
      const olImported=reactive(new Set());
      const olSearch=async()=>{
        if(!olQ.value.trim()){ElMsg.warning(t('Type a search query first'));return;}
        olLoading.value=true; olErr.value=''; olResults.value=[];
        try{
          olResults.value=await openLibrarySearch(olQ.value.trim(),10);
          if(!olResults.value.length) olErr.value=t('No results on Open Library for this query — try another wording.');
        }catch(e){
          olErr.value=t('Open Library unreachable ({n}) — check your internet connection.', {n:(e&&e.message||e)});
        }
        olLoading.value=false;
      };
      const olImport=async(b)=>{
        const payload={title:b.title,author:b.author,category:'General',isbn:b.isbn,shelf:'WEB',total:1,available:1};
        const res=await callResult(http.put('/api/book/api/book',payload), t('Imported: {n}', {n:b.title}));
        if(res.code===CODES.OK){ olImported.add(b.isbn+b.title); reload(); }
      };
      onMounted(reload);
      return {q,data,loading,reload,add,edit,save,form,dlg,saving,cats,Plus,Search,Download,olDlg,olQ,olLoading,olErr,olResults,olImported,olSearch,olImport,coverUrl,coverPh,initialsOf,coverFail,coverOk,olPlaceholder};
    }
  };
