/* ==========================================================================
   Records Portal — Application Logic (سجلات أعضاء الكشاف)
   ========================================================================== */

(function () {
  'use strict';

  // ─── Configuration & Defaults ───────────────────────────────────────────
  const SUPABASE_URL = window.SUPABASE_URL || 'https://mrszebhgnnskbjszwvlc.supabase.co';
  const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1yc3plYmhnbm5za2Jqc3p3dmxjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI0OTYyNDQsImV4cCI6MjA5ODA3MjI0NH0.oqZournAhYI18C2_0Cef_dZstd9z-M9qgJdsVqoWktE';

  let supabaseClient = null;
  if (typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function') {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }

  // ─── State ─────────────────────────────────────────────────────────────
  const state = {
    members: [],
    memberMilestones: [],
    badges: [],
    badgeDefs: [],
    activeFilter: 'All',
    searchQuery: '',
    sortBy: 'name-asc',
    viewMode: 'grid', // 'grid' or 'table'
    isLoading: true
  };

  // ─── Unit Metadata & Mappings ──────────────────────────────────────────
  const UNIT_CONFIG = {
    Beavers: { key: 'Beavers', ar: 'قنادس', en: 'Beavers', icon: '🦫', cssClass: 'beavers' },
    Cubs: { key: 'Cubs', ar: 'جراء وأشبال', en: 'Cubs', icon: '🐺', cssClass: 'cubs' },
    Boyscouts: { key: 'Boyscouts', ar: 'كشافة / فتيان', en: 'Scouts', icon: '⚜️', cssClass: 'boyscouts' },
    Girlscouts: { key: 'Girlscouts', ar: 'مرشدات / فتيات', en: 'Girlscouts', icon: '🌸', cssClass: 'girlscouts' },
    Pioneers: { key: 'Pioneers', ar: 'متقدم', en: 'Pioneers', icon: '🏕️', cssClass: 'pioneers' },
    Rovers: { key: 'Rovers', ar: 'جوالة', en: 'Rovers', icon: '🧭', cssClass: 'rovers' }
  };

  function canonicalUnit(raw) {
    if (!raw) return 'Boyscouts';
    const s = String(raw).toLowerCase().replace(/[\s_\-]+/g, '');
    const map = {
      beavers: 'Beavers', beaver: 'Beavers',
      cubs: 'Cubs', cub: 'Cubs', cubscouts: 'Cubs', cubscout: 'Cubs',
      boyscouts: 'Boyscouts', boyscout: 'Boyscouts', scouts: 'Boyscouts', scout: 'Boyscouts',
      girlscouts: 'Girlscouts', girlscout: 'Girlscouts', girls: 'Girlscouts',
      pioneers: 'Pioneers', pioneer: 'Pioneers',
      rovers: 'Rovers', rover: 'Rovers'
    };
    return map[s] || 'Boyscouts';
  }

  function getUnitLabel(unitKey) {
    const u = canonicalUnit(unitKey);
    return UNIT_CONFIG[u] ? UNIT_CONFIG[u].ar : (unitKey || 'كشافة');
  }

  function getUnitClass(unitKey) {
    const u = canonicalUnit(unitKey);
    return UNIT_CONFIG[u] ? UNIT_CONFIG[u].cssClass : 'boyscouts';
  }

  // ─── Date & Age Utilities ──────────────────────────────────────────────
  function calcAge(dobStr) {
    if (!dobStr) return null;
    const birth = new Date(dobStr);
    if (isNaN(birth.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      age--;
    }
    return age >= 0 ? age : null;
  }

  function formatDate(dStr) {
    if (!dStr) return '—';
    const str = String(dStr).trim();
    if (str.length >= 10 && str.includes('-')) {
      return str.substring(0, 10);
    }
    return str || '—';
  }

  function escapeHtml(unsafe) {
    if (unsafe == null) return '';
    return String(unsafe)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function escapeXml(unsafe) {
    if (unsafe == null) return '';
    return String(unsafe)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  // ─── Toast Notifications ───────────────────────────────────────────────
  function showToast(message, type = 'info', duration = 3500) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    
    let icon = 'ℹ️';
    if (type === 'success') icon = '✓';
    if (type === 'error') icon = '✕';
    if (type === 'warning') icon = '⚠️';

    toast.innerHTML = `<span style="font-size:16px;">${icon}</span><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, duration);
  }

  // ─── Data Fetching ─────────────────────────────────────────────────────
  async function loadAllRecordsData() {
    if (!supabaseClient) {
      showToast('تعذر الاتصال بقاعدة البيانات. تأكد من إعدادات Supabase.', 'error', 5000);
      state.isLoading = false;
      renderApp();
      return;
    }

    state.isLoading = true;
    renderSkeletons();

    try {
      const [membersRes, msRes, badgesRes, defsRes] = await Promise.all([
        supabaseClient.from('members').select('*').order('created_at', { ascending: false }),
        supabaseClient.from('member_milestones').select('*'),
        supabaseClient.from('badges').select('*'),
        supabaseClient.from('badge_definitions').select('*')
      ]);

      if (membersRes.error) throw membersRes.error;

      // Map Members
      state.members = (membersRes.data || []).map(row => {
        const parts = [row.first_name, row.middle_name, row.last_name].filter(Boolean);
        const fullName = (row.full_name || parts.join(' ')).trim() || 'عضو غير مسمى';
        return {
          id: String(row.id),
          firstName: row.first_name || '',
          middleName: row.middle_name || '',
          lastName: row.last_name || '',
          fullName: fullName,
          unit: canonicalUnit(row.unit),
          rawUnit: row.unit || '',
          gender: row.gender || '',
          dob: row.dob || '',
          age: calcAge(row.dob),
          bloodType: row.blood_type || '',
          phone: row.phone || '',
          parentType: row.parent_type || '',
          parentPhone: row.parent_phone || '',
          nationality: row.nationality || 'Lebanese',
          email: row.email || '',
          createdAt: row.created_at || ''
        };
      });

      state.memberMilestones = msRes.data || [];
      state.badges = badgesRes.data || [];
      state.badgeDefs = defsRes.data || [];

      // Update UI Header Stats
      updateHeaderStats();

      // Show connection status
      const dot = document.getElementById('connectionDot');
      const txt = document.getElementById('connectionText');
      if (dot) dot.classList.add('active');
      if (txt) txt.textContent = 'متصل بالنظام';

      state.isLoading = false;
      renderApp();
      showToast(`تم تحميل ${state.members.length} عضواً بنجاح`, 'success', 2500);
    } catch (err) {
      console.error('[Records Load Error]', err);
      showToast('خطأ أثناء جلب السجلات: ' + (err.message || err), 'error', 5000);
      state.isLoading = false;
      renderApp();
    }
  }

  // ─── Header Stats ──────────────────────────────────────────────────────
  function updateHeaderStats() {
    const totalEl = document.getElementById('totalMembersCount');
    const cubsEl = document.getElementById('totalCubsCount');
    const scoutsEl = document.getElementById('totalScoutsCount');
    const roversEl = document.getElementById('totalRoversCount');

    if (totalEl) totalEl.textContent = state.members.length;
    if (cubsEl) cubsEl.textContent = state.members.filter(m => m.unit === 'Cubs').length;
    if (scoutsEl) scoutsEl.textContent = state.members.filter(m => m.unit === 'Boyscouts' || m.unit === 'Girlscouts').length;
    if (roversEl) roversEl.textContent = state.members.filter(m => m.unit === 'Rovers' || m.unit === 'Pioneers').length;

    // Update filter pills counters
    document.querySelectorAll('.unit-pill[data-unit]').forEach(pill => {
      const u = pill.dataset.unit;
      const countSpan = pill.querySelector('.count');
      if (!countSpan) return;
      if (u === 'All') {
        countSpan.textContent = state.members.length;
      } else {
        const cnt = state.members.filter(m => m.unit === u).length;
        countSpan.textContent = cnt;
      }
    });
  }

  // ─── Filter & Sort Pipeline ───────────────────────────────────────────
  function getFilteredAndSortedMembers() {
    let list = state.members.slice();

    // 1. Unit Filter
    if (state.activeFilter && state.activeFilter !== 'All') {
      list = list.filter(m => m.unit === state.activeFilter);
    }

    // 2. Search Query Filter
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase();
      list = list.filter(m => {
        const name = (m.fullName || '').toLowerCase();
        const phone = (m.phone || '').toLowerCase();
        const parentPhone = (m.parentPhone || '').toLowerCase();
        const email = (m.email || '').toLowerCase();
        const unit = (m.unit || '').toLowerCase();
        return name.includes(q) || phone.includes(q) || parentPhone.includes(q) || email.includes(q) || unit.includes(q);
      });
    }

    // 3. Sorting
    list.sort((a, b) => {
      if (state.sortBy === 'name-asc') {
        return a.fullName.localeCompare(b.fullName, 'ar');
      }
      if (state.sortBy === 'name-desc') {
        return b.fullName.localeCompare(a.fullName, 'ar');
      }
      if (state.sortBy === 'unit') {
        return a.unit.localeCompare(b.unit);
      }
      if (state.sortBy === 'age-desc') {
        return (b.age || 0) - (a.age || 0);
      }
      if (state.sortBy === 'age-asc') {
        return (a.age || 99) - (b.age || 99);
      }
      if (state.sortBy === 'recent') {
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      }
      return 0;
    });

    return list;
  }

  // ─── Rendering Engine ─────────────────────────────────────────────────
  function renderApp() {
    const list = getFilteredAndSortedMembers();

    // Update results info bar
    const resultsCountEl = document.getElementById('filteredResultsCount');
    if (resultsCountEl) {
      resultsCountEl.innerHTML = `عرض <span>${list.length}</span> من أصل <span>${state.members.length}</span> عضو`;
    }

    const gridContainer = document.getElementById('membersGrid');
    const tableContainer = document.getElementById('tableContainer');
    const tableBody = document.getElementById('membersTableBody');
    const emptyState = document.getElementById('emptyState');

    if (list.length === 0) {
      if (gridContainer) gridContainer.style.display = 'none';
      if (tableContainer) tableContainer.style.display = 'none';
      if (emptyState) emptyState.style.display = 'block';
      return;
    }

    if (emptyState) emptyState.style.display = 'none';

    if (state.viewMode === 'grid') {
      if (tableContainer) tableContainer.style.display = 'none';
      if (gridContainer) {
        gridContainer.style.display = 'grid';
        gridContainer.innerHTML = list.map(m => renderMemberCardHtml(m)).join('');
      }
    } else {
      if (gridContainer) gridContainer.style.display = 'none';
      if (tableContainer && tableBody) {
        tableContainer.style.display = 'block';
        tableBody.innerHTML = list.map((m, idx) => renderMemberTableRowHtml(m, idx + 1)).join('');
      }
    }
  }

  function renderMemberCardHtml(m) {
    const memberBadges = state.badges.filter(b => String(b.member_id || b.memberId) === m.id);
    const badgesCount = memberBadges.length;
    const unitClass = getUnitClass(m.unit);
    const unitLabel = getUnitLabel(m.unit);
    const genderClass = m.gender && m.gender.toLowerCase().startsWith('f') ? 'female' : 'male';
    const genderLabel = m.gender ? (genderClass === 'female' ? 'أنثى' : 'ذكر') : 'كشاف';

    // Get initials for avatar
    const initials = m.fullName.split(' ').filter(Boolean).slice(0, 2).map(p => p[0]).join('');

    return `
      <div class="member-card" data-member-id="${m.id}">
        <div>
          <div class="member-card-header">
            <div class="member-avatar-name">
              <div class="avatar ${genderClass}">${escapeHtml(initials || '⚜️')}</div>
              <div class="name-details">
                <h3>${escapeHtml(m.fullName)}</h3>
                <span class="gender-pill">${escapeHtml(genderLabel)}</span>
              </div>
            </div>
            <span class="unit-tag ${unitClass}">${escapeHtml(unitLabel)}</span>
          </div>

          <div class="member-info-grid">
            <div class="info-item">
              <span class="info-label">📅 تاريخ الولادة</span>
              <span class="info-value">
                ${m.dob ? escapeHtml(formatDate(m.dob)) : '—'}
                ${m.age !== null ? `<small style="color:var(--text-muted); font-size:11px;">(${m.age} سنة)</small>` : ''}
              </span>
            </div>

            <div class="info-item">
              <span class="info-label">🩸 فئة الدم</span>
              <span class="info-value">${escapeHtml(m.bloodType || '—')}</span>
            </div>

            <div class="info-item">
              <span class="info-label">📱 هاتف الكشاف</span>
              <span class="info-value">
                ${m.phone ? `<a href="tel:${escapeHtml(m.phone)}" dir="ltr">${escapeHtml(m.phone)}</a>` : '—'}
              </span>
            </div>

            <div class="info-item">
              <span class="info-label">👨‍👩‍👧 ولي الأمر</span>
              <span class="info-value">
                ${m.parentPhone ? `<a href="tel:${escapeHtml(m.parentPhone)}" dir="ltr">${escapeHtml(m.parentPhone)}</a> <small style="font-size:10.5px;color:var(--text-muted);">(${escapeHtml(m.parentType || 'أهل')})</small>` : '—'}
              </span>
            </div>

            <div class="info-item">
              <span class="info-label">🌍 الجنسية</span>
              <span class="info-value">${escapeHtml(m.nationality || 'Lebanese')}</span>
            </div>

            <div class="info-item">
              <span class="info-label">🎖️ الشارات</span>
              <span class="info-value">
                <span class="badges-count-pill">${badgesCount} شارة</span>
              </span>
            </div>

            ${m.email ? `
            <div class="info-item full-width">
              <span class="info-label">✉️ البريد الإلكتروني</span>
              <span class="info-value"><a href="mailto:${escapeHtml(m.email)}">${escapeHtml(m.email)}</a></span>
            </div>` : ''}
          </div>
        </div>

        <div class="member-card-footer">
          <button type="button" class="btn-download-record" onclick="window.RecordsApp.downloadRecord('${m.id}', this)" title="تنزيل سجل فرد رسمي بتنسيق Excel">
            <span>📥</span>
            <span>تنزيل سجل فرد (Excel)</span>
          </button>
          <button type="button" class="btn-view-profile" onclick="window.RecordsApp.openMemberDetails('${m.id}')" title="عرض السجل والتفاصيل">
            <span>👁️</span>
          </button>
        </div>
      </div>
    `;
  }

  function renderMemberTableRowHtml(m, index) {
    const memberBadges = state.badges.filter(b => String(b.member_id || b.memberId) === m.id);
    const unitClass = getUnitClass(m.unit);
    const unitLabel = getUnitLabel(m.unit);

    return `
      <tr data-member-id="${m.id}">
        <td style="color:var(--text-muted); font-size:12px; font-weight:700;">${index}</td>
        <td>
          <div class="table-member-name">
            <span>${escapeHtml(m.fullName)}</span>
          </div>
        </td>
        <td>
          <span class="unit-tag ${unitClass}">${escapeHtml(unitLabel)}</span>
        </td>
        <td>
          ${m.dob ? escapeHtml(formatDate(m.dob)) : '—'}
          ${m.age !== null ? `<br><small style="color:var(--text-muted); font-size:11px;">${m.age} سنة</small>` : ''}
        </td>
        <td>
          <strong>${escapeHtml(m.bloodType || '—')}</strong>
        </td>
        <td>
          ${m.phone ? `<a href="tel:${escapeHtml(m.phone)}" dir="ltr">${escapeHtml(m.phone)}</a>` : '—'}
        </td>
        <td>
          ${m.parentPhone ? `<a href="tel:${escapeHtml(m.parentPhone)}" dir="ltr">${escapeHtml(m.parentPhone)}</a> <small>(${escapeHtml(m.parentType || 'أهل')})</small>` : '—'}
        </td>
        <td>
          <span class="badges-count-pill">${memberBadges.length} شارة</span>
        </td>
        <td>
          <div style="display:flex; gap:6px;">
            <button type="button" class="btn-download-record" style="padding:6px 10px; font-size:12px;" onclick="window.RecordsApp.downloadRecord('${m.id}', this)">
              <span>📥</span>
              <span>تنزيل Excel</span>
            </button>
            <button type="button" class="btn-view-profile" style="padding:6px 9px;" onclick="window.RecordsApp.openMemberDetails('${m.id}')">
              <span>👁️</span>
            </button>
          </div>
        </td>
      </tr>
    `;
  }

  function renderSkeletons() {
    const gridContainer = document.getElementById('membersGrid');
    if (!gridContainer) return;
    gridContainer.style.display = 'grid';
    gridContainer.innerHTML = Array(6).fill('<div class="skeleton-card"></div>').join('');
  }

  // ─── Modal Details Dialog ──────────────────────────────────────────────
  function openMemberDetails(memberId) {
    const m = state.members.find(x => x.id === String(memberId));
    if (!m) return;

    const modal = document.getElementById('memberModal');
    const content = document.getElementById('memberModalBody');
    const title = document.getElementById('memberModalTitle');
    const footerBtn = document.getElementById('modalDownloadRecordBtn');

    if (title) title.textContent = `سجل الكشاف: ${m.fullName}`;

    // Get badges
    const memberBadges = state.badges.filter(b => String(b.member_id || b.memberId) === m.id);
    const mssRow = (state.memberMilestones || []).find(r => String(r.member_id || r.memberId) === m.id);

    // Badges HTML
    let badgesHtml = '<div style="color:var(--text-muted); font-size:13px;">لا توجد شارات مسجلة بعد.</div>';
    if (memberBadges.length > 0) {
      badgesHtml = '<div class="badges-badge-grid">' + memberBadges.map(b => {
        const bName = b.badge_name || b.badgeName || 'شارة';
        const bDate = b.awarded_date || b.awardedDate || '';
        return `
          <div class="badge-tag-chip">
            <span>⚜️</span>
            <span><strong>${escapeHtml(bName)}</strong></span>
            ${bDate ? `<span style="font-size:10px; color:var(--text-muted);">(${escapeHtml(formatDate(bDate))})</span>` : ''}
          </div>
        `;
      }).join('') + '</div>';
    }

    // Milestones summary
    let milestonesSummaryHtml = '<div style="color:var(--text-muted); font-size:13px;">لا توجد مراحل مسجلة بعد.</div>';
    if (mssRow) {
      const items = [];
      if (mssRow.join_year) items.push(`سنة الانتساب: <strong>${escapeHtml(mssRow.join_year)}</strong>`);
      if (mssRow.yellow_passed) items.push(`مرحلة الأشبال (الصفراء): <strong>منجز ✓</strong>`);
      if (mssRow.green_passed) items.push(`مرحلة الكشافة (الخضراء): <strong>منجز ✓</strong>`);
      if (mssRow.green_consecration_year) items.push(`سنة التكريس (الكشافة): <strong>${escapeHtml(mssRow.green_consecration_year)}</strong>`);
      if (mssRow.red_passed) items.push(`مرحلة الجوالة (الحمراء): <strong>منجز ✓</strong>`);
      if (mssRow.red_consecration_year) items.push(`سنة التكريس (الجوالة): <strong>${escapeHtml(mssRow.red_consecration_year)}</strong>`);
      if (mssRow.red_departure_year) items.push(`سهرة الرحيل: <strong>${escapeHtml(mssRow.red_departure_year)}</strong>`);

      if (items.length > 0) {
        milestonesSummaryHtml = '<ul style="padding-right:20px; font-size:13px; line-height:1.8;">' + items.map(it => `<li>${it}</li>`).join('') + '</ul>';
      }
    }

    if (content) {
      content.innerHTML = `
        <div>
          <div class="modal-section-title">👤 المعلومات الشخصية والاتصال</div>
          <table class="modal-info-table">
            <tr><td class="key">الاسم الثلاثي:</td><td class="val">${escapeHtml(m.fullName)}</td></tr>
            <tr><td class="key">الفرقة الكشفية:</td><td class="val"><span class="unit-tag ${getUnitClass(m.unit)}">${escapeHtml(getUnitLabel(m.unit))}</span></td></tr>
            <tr><td class="key">الجنس:</td><td class="val">${m.gender ? escapeHtml(m.gender) : '—'}</td></tr>
            <tr><td class="key">تاريخ الولادة:</td><td class="val">${m.dob ? escapeHtml(formatDate(m.dob)) : '—'} ${m.age !== null ? `(${m.age} سنة)` : ''}</td></tr>
            <tr><td class="key">فئة الدم:</td><td class="val">${escapeHtml(m.bloodType || '—')}</td></tr>
            <tr><td class="key">الجنسية:</td><td class="val">${escapeHtml(m.nationality || 'Lebanese')}</td></tr>
            <tr><td class="key">هاتف الكشاف:</td><td class="val">${m.phone ? `<a href="tel:${escapeHtml(m.phone)}" dir="ltr">${escapeHtml(m.phone)}</a>` : '—'}</td></tr>
            <tr><td class="key">هاتف ولي الأمر:</td><td class="val">${m.parentPhone ? `<a href="tel:${escapeHtml(m.parentPhone)}" dir="ltr">${escapeHtml(m.parentPhone)}</a> (${escapeHtml(m.parentType || 'أهل')})` : '—'}</td></tr>
            <tr><td class="key">البريد الإلكتروني:</td><td class="val">${m.email ? `<a href="mailto:${escapeHtml(m.email)}">${escapeHtml(m.email)}</a>` : '—'}</td></tr>
          </table>
        </div>

        <div>
          <div class="modal-section-title">🎖️ الشارات المكتسبة (${memberBadges.length})</div>
          ${badgesHtml}
        </div>

        <div>
          <div class="modal-section-title">🚀 المسيرة الكشفية والمراحل</div>
          ${milestonesSummaryHtml}
        </div>
      `;
    }

    if (footerBtn) {
      footerBtn.onclick = () => window.RecordsApp.downloadRecord(m.id, footerBtn);
    }

    if (modal) modal.classList.add('open');
  }

  function closeMemberDetails() {
    const modal = document.getElementById('memberModal');
    if (modal) modal.classList.remove('open');
  }

  // ─── Official Excel Record Generation (سجل فرد) ───────────────────────
  async function downloadRecord(memberId, btnElement) {
    const m = state.members.find(x => x.id === String(memberId));
    if (!m) {
      showToast('العضو غير موجود', 'error');
      return;
    }

    if (typeof JSZip === 'undefined') {
      showToast('مكتبة JSZip غير متوفرة بعد، يرجى الانتظار لحظة...', 'warning');
      return;
    }

    const templateB64 = window.WASSIM_EXCEL_TEMPLATE_BASE64;
    if (!templateB64) {
      showToast('قالب سجل الفرد الرسمي غير متوفر في الصفحة!', 'error');
      return;
    }

    // Button loading state
    let originalHtml = '';
    if (btnElement) {
      originalHtml = btnElement.innerHTML;
      btnElement.disabled = true;
      btnElement.innerHTML = `<span class="spinner"></span><span>جاري إنشاء السجل...</span>`;
    }

    showToast(`جاري تجهيز سجل الفرد الرسمي لـ ${m.fullName}...`, 'info', 2000);

    try {
      const zip = await JSZip.loadAsync(templateB64, { base64: true });
      let sharedXml = await zip.file('xl/sharedStrings.xml').async('string');
      let sheetXml = await zip.file('xl/worksheets/sheet1.xml').async('string');

      const mssRow = (state.memberMilestones || []).find(r => String(r.member_id || r.memberId) === String(memberId));
      const badges = state.badges.filter(b => String(b.member_id || b.memberId) === String(memberId));

      const replacements = [
        ['{members.first_name} {members.middle_name} {members.last_name}', m.fullName || ''],
        ['{members.blood_type}', m.bloodType || ''],
        ['{members.nationality}', m.nationality || 'Lebanese'],
        ['{members.dob}', m.dob ? formatDate(m.dob) : ''],
        ['{members.parent_phone}', m.parentPhone || ''],
        ['{members.phone}', m.phone || ''],
        ['{members.email}', m.email || ''],
        ['{members_milestones.join_year}', (mssRow && mssRow.join_year) ? String(mssRow.join_year) : ''],
        ['{members.unit}', getUnitLabel(m.unit)]
      ];

      replacements.forEach(([key, val]) => {
        sharedXml = sharedXml.replaceAll(key, escapeXml(val));
      });

      const branchHeaderCleanups = [
        ['قنادس {do not add anything here}', 'قنادس'],
        ['قطيع {if yellow unit}', 'قطيع'],
        ['فرقة {if green uint}', 'فرقة'],
        ['عشيرة {if red unit}', 'عشيرة'],
        ['{date}', '']
      ];

      branchHeaderCleanups.forEach(([k, v]) => {
        sharedXml = sharedXml.replaceAll(k, escapeXml(v));
      });

      sharedXml = sharedXml.replaceAll('{badges.badge_name}', '');

      const badgeNameList = badges.map(b => {
        const rawName = (typeof b === 'string') ? b : (b.badge_name || b.badgeName || b.name || (state.badgeDefs.find(d => String(d.id) === String(b.badge_id || b.badgeId))?.name));
        return String(rawName || '').trim();
      }).filter(Boolean);

      const joinYear = (mssRow && mssRow.join_year) ? String(mssRow.join_year).trim() : '';
      const groupAssocStr = joinYear ? `${joinYear} - فوج صيدا الاول` : 'فوج صيدا الاول';

      sheetXml = replaceRankDateCellsInSheetXml(sheetXml, mssRow);
      sheetXml = replaceBadgeCellsInSheetXml(sheetXml, badgeNameList);
      sheetXml = replaceCellInSheetXml(sheetXml, 'D26', groupAssocStr);

      zip.file('xl/sharedStrings.xml', sharedXml);
      zip.file('xl/worksheets/sheet1.xml', sheetXml);

      const blob = await zip.generateAsync({
        type: 'blob',
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      });

      // Trigger download
      const cleanName = m.fullName.replace(/[\/\\:*?"<>|]/g, '_').trim();
      const filename = `${cleanName}_Sajel_Fard.xlsx`;

      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);

      showToast(`تم تنزيل سجل فرد ${m.fullName} بنجاح!`, 'success');
    } catch (err) {
      console.error('[XLSX Export Error]', err);
      showToast('فشل في تصدير سجل الفرد: ' + err.message, 'error', 4000);
    } finally {
      if (btnElement) {
        btnElement.disabled = false;
        btnElement.innerHTML = originalHtml;
      }
    }
  }

  // ─── Helper for Rank & Badge Cells Mapping in Excel XML ────────────────
  function replaceBadgeCellsInSheetXml(sheetXml, badgeNames) {
    const badgeCellRefs = [];
    for (let r = 49; r <= 66; r++) {
      badgeCellRefs.push('D' + r);
      badgeCellRefs.push('G' + r);
      badgeCellRefs.push('J' + r);
    }

    const formattedBadgeList = [];
    if (badgeNames.length <= 54) {
      for (let i = 0; i < 54; i++) {
        formattedBadgeList.push(badgeNames[i] || '');
      }
    } else {
      for (let i = 0; i < 53; i++) {
        formattedBadgeList.push(badgeNames[i] || '');
      }
      const overflowBadges = badgeNames.slice(53).join('، ');
      formattedBadgeList.push(overflowBadges);
    }

    badgeCellRefs.forEach((cellRef, idx) => {
      const badgeName = formattedBadgeList[idx] || '';
      const escapedVal = escapeXml(badgeName);

      const cellRegex = new RegExp(`(<c[^>]*r="${cellRef}"[^>]*>)([\\s\\S]*?)(<\\/c>)`, 'g');

      sheetXml = sheetXml.replace(cellRegex, (match, openTag, content, closeTag) => {
        let newOpenTag = openTag;
        if (newOpenTag.includes('t="')) {
          newOpenTag = newOpenTag.replace(/t="[^"]*"/, 't="inlineStr"');
        } else {
          newOpenTag = newOpenTag.replace('<c ', '<c t="inlineStr" ');
        }

        let newContent = content.replace(/<v>[\s\S]*?<\/v>/g, '');
        newContent += `<is><t>${escapedVal}</t></is>`;
        return newOpenTag + newContent + closeTag;
      });
    });

    return sheetXml;
  }

  function normalizeRank(name) {
    if (!name) return '';
    return String(name)
      .trim()
      .toLowerCase()
      .replace(/^ال/, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[\.\s_-]+/g, '');
  }

  function getRankDateFromMap(targetRankAliases, ranksArr, rankDatesMap) {
    if (!ranksArr) ranksArr = [];
    if (!rankDatesMap) rankDatesMap = {};

    const normalizedAliases = targetRankAliases.map(a => normalizeRank(a));

    for (let key in rankDatesMap) {
      const normKey = normalizeRank(key);
      if (normalizedAliases.includes(normKey)) {
        return rankDatesMap[key] || '';
      }
    }

    for (let r of ranksArr) {
      const normR = normalizeRank(r);
      if (normalizedAliases.includes(normR)) {
        return rankDatesMap[r] || '✓';
      }
    }

    return '';
  }

  function replaceRankDateCellsInSheetXml(sheetXml, mssRow) {
    if (!mssRow) return sheetXml;

    const yellowRanks = mssRow.yellow_ranks || [];
    const yellowDates = mssRow.yellow_rank_dates || {};

    const greenRanks = mssRow.green_ranks || [];
    const greenDates = mssRow.green_rank_dates || {};

    const redRanks = mssRow.red_ranks || [];
    const redDates = mssRow.red_rank_dates || {};

    const rankCellDefinitions = [
      // Yellow (Cubs) - Col C labels, Col E dates (E32..E42)
      { cell: 'E32', aliases: ['المرشح', 'مرشح'], ranks: yellowRanks, dates: yellowDates },
      { cell: 'E33', aliases: ['القدم اللينة', 'قدم لينة'], ranks: yellowRanks, dates: yellowDates },
      { cell: 'E34', aliases: ['الوعد', 'وعد'], ranks: yellowRanks, dates: yellowDates },
      { cell: 'E35', aliases: ['المبتدىء', 'مبتدئ', 'المبتدئ', 'مبتدىء'], ranks: yellowRanks, dates: yellowDates },
      { cell: 'E36', aliases: ['النجم الأول', 'نجم اول', 'النجم الاول'], ranks: yellowRanks, dates: yellowDates },
      { cell: 'E37', aliases: ['النجم الثاني', 'نجم ثاني'], ranks: yellowRanks, dates: yellowDates },
      { cell: 'E38', aliases: ['م. رئيس سداسي', 'مساعد رئيس سداسي', 'م رئيس سداسي'], ranks: yellowRanks, dates: yellowDates },
      { cell: 'E39', aliases: ['رئيس سداسي'], ranks: yellowRanks, dates: yellowDates },
      { cell: 'E40', aliases: ['سداسي أول', 'سداسي اول'], ranks: yellowRanks, dates: yellowDates },
      { cell: 'E41', aliases: ['جرموز فضي'], ranks: yellowRanks, dates: yellowDates },
      { cell: 'E42', aliases: ['جرموز ذهبي'], ranks: yellowRanks, dates: yellowDates },

      // Green (Scouts) - Col F labels, Col G dates (G32..G42)
      { cell: 'G32', aliases: ['المرشح', 'مرشح'], ranks: greenRanks, dates: greenDates },
      { cell: 'G33', aliases: ['المبتدىء', 'مبتدئ', 'المبتدئ', 'مبتدىء'], ranks: greenRanks, dates: greenDates },
      { cell: 'G34', aliases: ['الوعد', 'وعد'], ranks: greenRanks, dates: greenDates },
      { cell: 'G35', aliases: ['كشاف ثاني'], ranks: greenRanks, dates: greenDates },
      { cell: 'G36', aliases: ['كشاف أول', 'كشاف اول'], ranks: greenRanks, dates: greenDates },
      { cell: 'G37', aliases: ['كشاف رائد'], ranks: greenRanks, dates: greenDates },
      { cell: 'G38', aliases: ['كشاف نسر'], ranks: greenRanks, dates: greenDates },
      { cell: 'G39', aliases: ['م.عريف', 'مساعد عريف', 'م عريف'], ranks: greenRanks, dates: greenDates },
      { cell: 'G40', aliases: ['عريف', 'عريف طليعة'], ranks: greenRanks, dates: greenDates },
      { cell: 'G41', aliases: ['عريف أول', 'عريف اول'], ranks: greenRanks, dates: greenDates },
      { cell: 'G42', aliases: ['كُرس عريف', 'كرس عريف', 'التكريس', 'تكريس'], ranks: greenRanks, dates: greenDates, override: mssRow.green_consecration_year },

      // Red (Rovers) - Col H labels, Col I dates (I32..I42)
      { cell: 'I32', aliases: ['المرشح', 'مرشح'], ranks: redRanks, dates: redDates },
      { cell: 'I33', aliases: ['الوعد', 'وعد'], ranks: redRanks, dates: redDates },
      { cell: 'I34', aliases: ['جوال'], ranks: redRanks, dates: redDates },
      { cell: 'I35', aliases: ['جوال ناضج'], ranks: redRanks, dates: redDates },
      { cell: 'I36', aliases: ['جوال قائد'], ranks: redRanks, dates: redDates },
      { cell: 'I37', aliases: ['سهرة الرحيل'], ranks: redRanks, dates: redDates },
      { cell: 'I38', aliases: ['الرحيل'], ranks: redRanks, dates: redDates, override: mssRow.red_departure_year },
      { cell: 'I39', aliases: ['م. رائد رهط', 'مساعد رائد رهط', 'م رائد رهط'], ranks: redRanks, dates: redDates },
      { cell: 'I40', aliases: ['رائد رهط'], ranks: redRanks, dates: redDates },
      { cell: 'I41', aliases: ['رائد أكبر', 'رائد اكبر'], ranks: redRanks, dates: redDates },
      { cell: 'I42', aliases: ['كرس رائد', 'التكريس', 'تكريس'], ranks: redRanks, dates: redDates, override: mssRow.red_consecration_year }
    ];

    rankCellDefinitions.forEach(def => {
      const dateVal = def.override || getRankDateFromMap(def.aliases, def.ranks, def.dates);
      const escapedVal = escapeXml(dateVal);
      const cellRegex = new RegExp(`(<c[^>]*r="${def.cell}"[^>]*>)([\\s\\S]*?)(<\\/c>)`, 'g');

      sheetXml = sheetXml.replace(cellRegex, (match, openTag, content, closeTag) => {
        let newOpenTag = openTag;
        if (newOpenTag.includes('t="')) {
          newOpenTag = newOpenTag.replace(/t="[^"]*"/, 't="inlineStr"');
        } else {
          newOpenTag = newOpenTag.replace('<c ', '<c t="inlineStr" ');
        }

        let newContent = content.replace(/<v>[\s\S]*?<\/v>/g, '');
        newContent += `<is><t>${escapedVal}</t></is>`;
        return newOpenTag + newContent + closeTag;
      });
    });

    return sheetXml;
  }

  function replaceCellInSheetXml(sheetXml, cellRef, value) {
    const escapedVal = escapeXml(value);
    const cellRegex = new RegExp(`(<c[^>]*r="${cellRef}"[^>]*>)([\\s\\S]*?)(<\\/c>)`, 'g');
    if (!cellRegex.test(sheetXml)) return sheetXml;
    return sheetXml.replace(cellRegex, (match, openTag, content, closeTag) => {
      let newOpenTag = openTag;
      if (newOpenTag.includes('t="')) {
        newOpenTag = newOpenTag.replace(/t="[^"]*"/, 't="inlineStr"');
      } else {
        newOpenTag = newOpenTag.replace('<c ', '<c t="inlineStr" ');
      }
      let newContent = content.replace(/<v>[\s\S]*?<\/v>/g, '');
      newContent += `<is><t>${escapedVal}</t></is>`;
      return newOpenTag + newContent + closeTag;
    });
  }

  // ─── Export Full Members Spreadsheet (Excel Table) ─────────────────────
  function exportAllMembersSpreadsheet() {
    if (typeof XLSX === 'undefined') {
      showToast('مكتبة SheetJS غير جاهزة، يرجى المحاولة بعد قليل', 'warning');
      return;
    }

    const list = getFilteredAndSortedMembers();
    if (list.length === 0) {
      showToast('لا توجد بيانات لتصديرها', 'warning');
      return;
    }

    showToast('جاري إنشاء ملف الإكسل الشامل...', 'info', 2000);

    const rows = list.map((m, idx) => {
      const memberBadges = state.badges
        .filter(b => String(b.member_id || b.memberId) === m.id)
        .map(b => b.badge_name || b.badgeName)
        .filter(Boolean);

      const mssRow = (state.memberMilestones || []).find(r => String(r.member_id || r.memberId) === m.id);

      return {
        'الرقم': idx + 1,
        'الاسم الكامل': m.fullName,
        'الفرقة': getUnitLabel(m.unit),
        'الجنس': m.gender || '—',
        'تاريخ الولادة': m.dob || '—',
        'العمر': m.age !== null ? m.age : '—',
        'فئة الدم': m.bloodType || '—',
        'هاتف الكشاف': m.phone || '—',
        'ولي الأمر': m.parentType || '—',
        'هاتف ولي الأمر': m.parentPhone || '—',
        'الجنسية': m.nationality || 'Lebanese',
        'البريد الإلكتروني': m.email || '—',
        'سنة الانتساب': mssRow?.join_year || '—',
        'عدد الشارات المكتسبة': memberBadges.length,
        'قائمة الشارات': memberBadges.join('، ')
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(rows);

    // Auto-fit column widths
    const colWidths = [
      { wch: 6 },  // الرقم
      { wch: 26 }, // الاسم
      { wch: 16 }, // الفرقة
      { wch: 8 },  // الجنس
      { wch: 14 }, // الولادة
      { wch: 8 },  // العمر
      { wch: 9 },  // فئة الدم
      { wch: 16 }, // هاتف الكشاف
      { wch: 14 }, // ولي الأمر
      { wch: 16 }, // هاتف ولي الأمر
      { wch: 14 }, // الجنسية
      { wch: 24 }, // البريد
      { wch: 14 }, // سنة الانتساب
      { wch: 20 }, // عدد الشارات
      { wch: 40 }  // قائمة الشارات
    ];
    worksheet['!cols'] = colWidths;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'سجل الأعضاء');

    const filterName = state.activeFilter === 'All' ? 'الكل' : getUnitLabel(state.activeFilter);
    const dateStr = new Date().toISOString().slice(0, 10);
    const filename = `Scout_Members_Records_${filterName}_${dateStr}.xlsx`;

    XLSX.writeFile(workbook, filename);
    showToast(`تم تنزيل ملف الإكسل الشامل (${list.length} عضو) بنجاح!`, 'success');
  }

  // ─── Bulk ZIP Export for All Individual Records ─────────────────────────
  async function downloadAllIndividualRecordsZip(btnElement) {
    if (typeof JSZip === 'undefined') {
      showToast('مكتبة JSZip غير جاهزة بعد', 'warning');
      return;
    }

    const templateB64 = window.WASSIM_EXCEL_TEMPLATE_BASE64;
    if (!templateB64) {
      showToast('قالب سجل الفرد غير متوفر', 'error');
      return;
    }

    const list = getFilteredAndSortedMembers();
    if (list.length === 0) {
      showToast('لا يوجد أعضاء لتصديرهم', 'warning');
      return;
    }

    let originalHtml = '';
    if (btnElement) {
      originalHtml = btnElement.innerHTML;
      btnElement.disabled = true;
    }

    showToast(`جاري حزم سجلات ${list.length} عضواً في ملف ZIP واحد...`, 'info', 4000);

    const masterZip = new JSZip();
    let processed = 0;

    try {
      for (const m of list) {
        processed++;
        if (btnElement) {
          btnElement.innerHTML = `<span class="spinner"></span><span>جاري تجهيز ${processed}/${list.length}...</span>`;
        }

        const zip = await JSZip.loadAsync(templateB64, { base64: true });
        let sharedXml = await zip.file('xl/sharedStrings.xml').async('string');
        let sheetXml = await zip.file('xl/worksheets/sheet1.xml').async('string');

        const mssRow = (state.memberMilestones || []).find(r => String(r.member_id || r.memberId) === m.id);
        const badges = state.badges.filter(b => String(b.member_id || b.memberId) === m.id);

        const replacements = [
          ['{members.first_name} {members.middle_name} {members.last_name}', m.fullName || ''],
          ['{members.blood_type}', m.bloodType || ''],
          ['{members.nationality}', m.nationality || 'Lebanese'],
          ['{members.dob}', m.dob ? formatDate(m.dob) : ''],
          ['{members.parent_phone}', m.parentPhone || ''],
          ['{members.phone}', m.phone || ''],
          ['{members.email}', m.email || ''],
          ['{members_milestones.join_year}', (mssRow && mssRow.join_year) ? String(mssRow.join_year) : ''],
          ['{members.unit}', getUnitLabel(m.unit)]
        ];

        replacements.forEach(([key, val]) => {
          sharedXml = sharedXml.replaceAll(key, escapeXml(val));
        });

        const branchHeaderCleanups = [
          ['قنادس {do not add anything here}', 'قنادس'],
          ['قطيع {if yellow unit}', 'قطيع'],
          ['فرقة {if green uint}', 'فرقة'],
          ['عشيرة {if red unit}', 'عشيرة'],
          ['{date}', '']
        ];

        branchHeaderCleanups.forEach(([k, v]) => {
          sharedXml = sharedXml.replaceAll(k, escapeXml(v));
        });

        sharedXml = sharedXml.replaceAll('{badges.badge_name}', '');

        const badgeNameList = badges.map(b => {
          const rawName = (typeof b === 'string') ? b : (b.badge_name || b.badgeName || b.name || (state.badgeDefs.find(d => String(d.id) === String(b.badge_id || b.badgeId))?.name));
          return String(rawName || '').trim();
        }).filter(Boolean);

        const joinYear = (mssRow && mssRow.join_year) ? String(mssRow.join_year).trim() : '';
        const groupAssocStr = joinYear ? `${joinYear} - فوج صيدا الاول` : 'فوج صيدا الاول';

        sheetXml = replaceRankDateCellsInSheetXml(sheetXml, mssRow);
        sheetXml = replaceBadgeCellsInSheetXml(sheetXml, badgeNameList);
        sheetXml = replaceCellInSheetXml(sheetXml, 'D26', groupAssocStr);

        zip.file('xl/sharedStrings.xml', sharedXml);
        zip.file('xl/worksheets/sheet1.xml', sheetXml);

        const singleBlob = await zip.generateAsync({
          type: 'blob',
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });

        const cleanName = m.fullName.replace(/[\/\\:*?"<>|]/g, '_').trim();
        masterZip.file(`${cleanName}_Sajel_Fard.xlsx`, singleBlob);
      }

      if (btnElement) {
        btnElement.innerHTML = `<span class="spinner"></span><span>ضغط ملف الـ ZIP...</span>`;
      }

      const zipBlob = await masterZip.generateAsync({ type: 'blob' });
      const dateStr = new Date().toISOString().slice(0, 10);
      const zipFilename = `All_Members_Sajel_Fard_Records_${dateStr}.zip`;

      const link = document.createElement('a');
      link.href = URL.createObjectURL(zipBlob);
      link.download = zipFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(link.href);

      showToast(`تم تنزيل جميع سجلات الأعضاء (${list.length} سجل فرد) بنجاح!`, 'success', 5000);
    } catch (err) {
      console.error('[Bulk Zip Error]', err);
      showToast('خطأ أثناء إنشاء ملف ZIP: ' + err.message, 'error', 4000);
    } finally {
      if (btnElement) {
        btnElement.disabled = false;
        btnElement.innerHTML = originalHtml;
      }
    }
  }

  // ─── Event Listeners Setup ─────────────────────────────────────────────
  function setupEvents() {
    // Search input
    const searchInput = document.getElementById('searchInput');
    const searchClear = document.getElementById('searchClearBtn');

    if (searchInput) {
      searchInput.addEventListener('input', e => {
        state.searchQuery = (e.target.value || '').trim();
        if (searchClear) searchClear.style.display = state.searchQuery ? 'block' : 'none';
        renderApp();
      });
    }

    if (searchClear) {
      searchClear.addEventListener('click', () => {
        if (searchInput) {
          searchInput.value = '';
          state.searchQuery = '';
          searchClear.style.display = 'none';
          searchInput.focus();
          renderApp();
        }
      });
    }

    // Unit filter pills
    document.querySelectorAll('.unit-pill[data-unit]').forEach(pill => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('.unit-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        state.activeFilter = pill.dataset.unit || 'All';
        renderApp();
      });
    });

    // Sort select
    const sortSelect = document.getElementById('sortSelect');
    if (sortSelect) {
      sortSelect.addEventListener('change', e => {
        state.sortBy = e.target.value;
        renderApp();
      });
    }

    // View toggle buttons
    const btnGridView = document.getElementById('btnGridView');
    const btnTableView = document.getElementById('btnTableView');

    if (btnGridView && btnTableView) {
      btnGridView.addEventListener('click', () => {
        state.viewMode = 'grid';
        btnGridView.classList.add('active');
        btnTableView.classList.remove('active');
        renderApp();
      });

      btnTableView.addEventListener('click', () => {
        state.viewMode = 'table';
        btnTableView.classList.add('active');
        btnGridView.classList.remove('active');
        renderApp();
      });
    }

    // Export Master Spreadsheet Button
    const exportSheetBtn = document.getElementById('exportSheetBtn');
    if (exportSheetBtn) {
      exportSheetBtn.addEventListener('click', exportAllMembersSpreadsheet);
    }

    // Bulk Zip Button
    const exportZipBtn = document.getElementById('exportZipBtn');
    if (exportZipBtn) {
      exportZipBtn.addEventListener('click', () => downloadAllIndividualRecordsZip(exportZipBtn));
    }

    // Refresh Button
    const refreshBtn = document.getElementById('refreshBtn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        showToast('جاري تحديث السجلات من قاعدة البيانات...', 'info', 1500);
        loadAllRecordsData();
      });
    }

    // Modal Close
    const modalCloseBtn = document.getElementById('modalCloseBtn');
    const modalBackdrop = document.getElementById('memberModal');
    if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeMemberDetails);
    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', e => {
        if (e.target === modalBackdrop) closeMemberDetails();
      });
    }

    // ESC key closes modal
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeMemberDetails();
    });
  }

  // ─── Public API ────────────────────────────────────────────────────────
  window.RecordsApp = {
    downloadRecord,
    openMemberDetails,
    closeMemberDetails,
    exportAllMembersSpreadsheet,
    downloadAllIndividualRecordsZip,
    refreshData: loadAllRecordsData
  };

  // ─── Initialization on DOM Ready ───────────────────────────────────────
  document.addEventListener('DOMContentLoaded', () => {
    setupEvents();
    loadAllRecordsData();
  });

})();
