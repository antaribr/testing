/* Presentation enhancements, shared by both dashboard entry points. */
(() => {
  'use strict';
  const dashboard = document.getElementById('dashboard');
  if (!dashboard) return;
  const charts = dashboard.querySelector('.stats-charts-grid');
  const secondaryStats = dashboard.querySelector('.stats-cards-row');
  if (charts && secondaryStats) {
    const details = document.createElement('details');
    details.className = 'insights-details';
    const summary = document.createElement('summary');
    summary.innerHTML = 'More group insights <span>Age, nationalities, and member demographics</span>';
    details.append(summary, secondaryStats);
    const extraCharts = document.createElement('div');
    extraCharts.className = 'secondary-charts stats-charts-grid';
    [...charts.children].slice(2).forEach(card => extraCharts.append(card));
    details.append(extraCharts);
    dashboard.append(details);
    details.addEventListener('toggle', () => {
      if (details.open && typeof window.renderStatisticsPage === 'function') window.renderStatisticsPage();
    });
  }
  document.querySelectorAll('[data-shortcut]').forEach(button => {
    button.addEventListener('click', () => {
      const target = button.dataset.shortcut;
      const config = target.endsWith('-tab');
      const view = config ? 'configuration' : target;
      const nav = document.querySelector(`.menu-item[data-view="${view}"], .mobile-nav-item[data-view="${view}"]`);
      if (nav) nav.click();
      else if (typeof window.switchView === 'function') window.switchView(view);
      if (config) document.querySelector(`[data-config-tab="${target}"]`)?.click();
      if (target === 'members-tab') document.querySelector('#memberForm input')?.focus();
      document.getElementById(view)?.scrollIntoView({ block:'start', behavior:'instant' });
    });
  });
  // Labels wrap existing controls so names, IDs, and form submission stay intact.
  const labels = {dob:'Date of birth',firstName:'First name',middleName:'Middle name',lastName:'Last name',unit:'Unit',gender:'Gender',phone:'Phone number',parentType:'Parent or guardian',parentPhone:'Parent phone',bloodType:'Blood type',nationality:'Nationality',email:'Email address',fullName:'Full name',joinDate:'Join date',role:'Role',year:'Year',amount:'Amount',status:'Status',paymentDate:'Payment date',notes:'Notes',memberId:'Member',leaderId:'Leader'};
  document.querySelectorAll('.form-grid > input:not([type="hidden"]):not([type="file"]), .form-grid > select, .form-grid > textarea').forEach(control => {
    if (control.id && document.querySelector(`label[for="${control.id}"]`)) return;
    const label = document.createElement('label');
    label.className = 'field-wrap';
    if (control.classList.contains('span-2')) {label.classList.add('span-2');control.classList.remove('span-2');}
    const text = document.createElement('span');
    text.className = 'field-label';
    text.textContent = (labels[control.name] || control.placeholder || control.options?.[0]?.textContent || control.name || 'Details').replace(/\*$/, '') + (control.required ? ' *' : '');
    control.before(label);
    label.append(text, control);
  });
  document.querySelectorAll('.table-wrap').forEach(wrap => {
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', 'Scrollable records table');
  });
  const sidebar = document.getElementById('sidebar');
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && sidebar?.classList.contains('open')) {
      document.getElementById('sidebarOverlay')?.click();
      document.getElementById('hamburgerBtn')?.focus();
    }
  });
})();
