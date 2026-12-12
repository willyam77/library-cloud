/* =====================================================================
 * Library-Cloud — frontend/js/globals.js
 * Shared SPA globals: Vue 3 composition API + Element Plus messaging.
 * Loaded FIRST (before the backend runtime modules) because the simulated
 * Nacos / Redis / Sentinel stores are built on Vue's reactive().
 * Extracted verbatim from the original single-file build (library-cloud.html).
 * ===================================================================== */

  const { createApp, ref, reactive, computed, shallowRef, onMounted, watch, nextTick } = Vue;
  const ElMsg = ElementPlus.ElMessage;
  const ElMsgBox = ElementPlus.ElMessageBox;
  const ElNotif = ElementPlus.ElNotification;
