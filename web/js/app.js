// ─── HabitFlow SPA ──────────────────────────────────────────────
(function () {
 'use strict';

 const $ = (s, p) => (p || document).querySelector(s);
 const $$ = (s, p) => [...(p || document).querySelectorAll(s)];
 const app = () => $('#app');

 // ── Toast ──
 // Errors stay until dismissed (they carry information the user must act on);
 // success/info auto-dismiss. Each toast is its own live region so it is
 // announced without the container double-announcing.
 const TOAST_LIFE = { success: 4000, info: 4000, error: 0 };

 function toast(msg, type = 'success', opts = {}) {
 const c = $('#toast-container');
 if (!c) return () => {};

 const isError = type === 'error';
 const colors = { success: 'bg-primary', error: 'bg-[#ff5757]', info: 'bg-white' };

 const el = document.createElement('div');
 el.setAttribute('role', isError ? 'alert' : 'status');
 el.className = `toast-in pointer-events-auto max-w-xs break-words ${colors[type] || colors.info} text-black px-4 py-2.5 rounded-xl shadow-[4px_4px_0_#000] text-sm font-medium flex items-start gap-3 text-left`;

 const text = document.createElement('span');
 text.className = 'flex-1';
 text.textContent = msg;
 el.appendChild(text);

 let timer = null;
 const dismiss = () => {
 if (timer) { clearTimeout(timer); timer = null; }
 if (!el.isConnected) return;
 el.classList.replace('toast-in', 'toast-out');
 setTimeout(() => el.remove(), 300);
 };

 if (opts.actionLabel && typeof opts.onAction === 'function') {
 const action = document.createElement('button');
 action.type = 'button';
 action.className = 'shrink-0 font-bold underline underline-offset-2 hover:no-underline cursor-pointer';
 action.textContent = opts.actionLabel;
 action.onclick = () => { dismiss(); opts.onAction(); };
 el.appendChild(action);
 }

 const close = document.createElement('button');
 close.type = 'button';
 close.setAttribute('aria-label', 'Tutup notifikasi');
 close.className = 'shrink-0 -mr-1 -mt-0.5 size-5 flex items-center justify-center rounded-full hover:bg-black/15 cursor-pointer';
 close.innerHTML = '<span class="material-symbols-outlined text-base leading-none">close</span>';
 close.onclick = dismiss;
 el.appendChild(close);

 c.appendChild(el);

 const life = Number.isFinite(opts.duration) ? opts.duration : (TOAST_LIFE[type] ?? 4000);
 if (life > 0) timer = setTimeout(dismiss, life);

 return dismiss;
 }

 // ── Confirm dialog ──
 // Replaces native confirm() so dialogs match the design system, are never
 // suppressed by the host, and can be styled/keyboard-driven. Resolves true
 // when confirmed, false on cancel/Escape/backdrop click.
 function confirmDialog({ title, message, confirmLabel = 'Hapus', cancelLabel = 'Batal', destructive = true }) {
 return new Promise((resolve) => {
 const previouslyFocused = document.activeElement;

 const overlay = document.createElement('div');
 overlay.className = 'fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/40';
 overlay.innerHTML = `
 <div role="alertdialog" aria-modal="true" aria-labelledby="nb-confirm-title" aria-describedby="nb-confirm-desc"
 class="w-full max-w-sm bg-white border-[3px] border-black rounded-xl shadow-[6px_6px_0_#000] p-5">
 <h2 id="nb-confirm-title" class="text-base font-bold text-black mb-2">${escapeHtml(title)}</h2>
 <p id="nb-confirm-desc" class="text-sm text-black/70 mb-5">${escapeHtml(message)}</p>
 <div class="flex items-center justify-end gap-3">
 <button type="button" data-act="cancel" class="px-4 py-2.5 text-sm font-bold rounded-lg bg-white border-2 border-black text-black shadow-[2px_2px_0_#000] hover:translate-x-px hover:translate-y-px hover:shadow-none transition-all cursor-pointer">${escapeHtml(cancelLabel)}</button>
 <button type="button" data-act="confirm" class="px-4 py-2.5 text-sm font-bold rounded-lg border-2 border-black text-black shadow-[2px_2px_0_#000] hover:translate-x-px hover:translate-y-px hover:shadow-none transition-all cursor-pointer ${destructive ? 'bg-[#ff5757]' : 'bg-primary'}">${escapeHtml(confirmLabel)}</button>
 </div>
 </div>`;

 document.body.appendChild(overlay);

 const cancelBtn = overlay.querySelector('[data-act="cancel"]');
 const confirmBtn = overlay.querySelector('[data-act="confirm"]');

 function close(result) {
 document.removeEventListener('keydown', onKey, true);
 overlay.remove();
 if (previouslyFocused && previouslyFocused.isConnected && previouslyFocused.focus) previouslyFocused.focus();
 resolve(result);
 }

 function onKey(e) {
 if (e.key === 'Escape') { e.preventDefault(); close(false); return; }
 if (e.key !== 'Tab') return;
 // Trap focus inside the dialog (cancel <-> confirm).
 if (e.shiftKey && document.activeElement === cancelBtn) { e.preventDefault(); confirmBtn.focus(); }
 else if (!e.shiftKey && document.activeElement === confirmBtn) { e.preventDefault(); cancelBtn.focus(); }
 }

 cancelBtn.onclick = () => close(false);
 confirmBtn.onclick = () => close(true);
 overlay.onclick = (e) => { if (e.target === overlay) close(false); };
 document.addEventListener('keydown', onKey, true);

 // Focus cancel first: Enter on a destructive dialog should not destroy data.
 cancelBtn.focus();
 });
 }

 function escapeHtml(str) {
 if (str == null) return '';
 return String(str)
 .replace(/&/g, '&amp;')
 .replace(/</g, '&lt;')
 .replace(/>/g, '&gt;')
 .replace(/"/g, '&quot;')
 .replace(/'/g, '&#39;');
 }

 // ── Field validation ──
 // Native validation bubbles are English-only and disappear on blur, so forms
 // validate in JS and render a persistent Indonesian message per field.
 const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

 function setFieldError(input, message) {
 if (!input) return;
 const box = document.getElementById(input.id + '-error');
 input.setAttribute('aria-invalid', message ? 'true' : 'false');
 if (message) input.setAttribute('aria-describedby', input.id + '-error');
 else input.removeAttribute('aria-describedby');
 if (!box) return;
 box.textContent = message || '';
 box.classList.toggle('hidden', !message);
 }

 function clearFieldErrors(form) {
 if (!form) return;
 $$('[aria-invalid]', form).forEach(el => setFieldError(el, ''));
 }

 // Show the message, move focus to the offending field, and report invalid.
 function invalid(input, message) {
 setFieldError(input, message);
 if (input) input.focus();
 return false;
 }

 // Renders the per-field error slot. role="alert" so it is announced on fill.
 function fieldErrorSlot(inputId) {
 return `<p id="${inputId}-error" role="alert" class="hidden text-xs text-red-600 mt-1 font-medium"></p>`;
 }

 // ── Date helpers ──
 const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
 const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

 function formatDateID(d) {
 const dt = d ? new Date(d) : new Date();
 return `${dayNames[dt.getDay()]}, ${dt.getDate()} ${monthNames[dt.getMonth()]} ${dt.getFullYear()}`;
 }

 function formatDateShort(dateStr) {
 if (!dateStr) return '';
 const parts = dateStr.split('-');
 const d = new Date(parts[0], parts[1] - 1, parts[2]);
 return `${d.getDate()} ${monthNames[d.getMonth()].slice(0, 3)}`;
 }

 function dateStr(d) {
 return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
 }

 // ── Category helpers ──
 function categoryColor(cat) {
 const map = {
 health: { bg: 'bg-[#ffe5e5]', text: 'text-red-600', light: 'bg-[#ffe5e5] text-red-600' },
 fitness: { bg: 'bg-[#ffe8d6]', text: 'text-[#b2410a]', light: 'bg-[#ffe8d6] text-[#b2410a]' },
 learning: { bg: 'bg-[#f0e6ff]', text: 'text-[#7c3aed]', light: 'bg-[#f0e6ff] text-[#7c3aed]' },
 productivity: { bg: 'bg-[#ffe8d6]', text: 'text-[#b2410a]', light: 'bg-[#ffe8d6] text-[#b2410a]' },
 mindfulness: { bg: 'bg-primary/20', text: 'text-primary', light: 'bg-[#d9f7f3] text-primary' },
 finance: { bg: 'bg-[#dcfce7]', text: 'text-[#15803d]', light: 'bg-[#dcfce7] text-[#15803d]' },
 social: { bg: 'bg-[#ffe0ec]', text: 'text-[#db2777]', light: 'bg-[#ffe0ec] text-[#db2777]' },
 general: { bg: 'bg-white', text: 'text-black/60', light: 'bg-[#ece7d9] text-black/50' },
 spiritual: { bg: 'bg-primary/20', text: 'text-primary', light: 'bg-[#d9f7f3] text-primary' },
 creative: { bg: 'bg-[#ffe0ec]', text: 'text-[#db2777]', light: 'bg-[#ffe0ec] text-[#db2777]' },
 };
 return map[cat] || map.general;
 }
 function categoryLabel(cat) {
 const map = { health: 'Kesehatan', fitness: 'Olahraga', learning: 'Belajar', productivity: 'Produktivitas', mindfulness: 'Mindfulness', finance: 'Keuangan', social: 'Sosial', general: 'Lainnya', spiritual: 'Mindfulness', creative: 'Kreatif' };
 return map[cat] || 'Lainnya';
 }
 function getCategoryMaterialIcon(cat) {
 switch ((cat || '').toLowerCase()) {
 case 'fitness':
 case 'kebugaran':
 case 'olahraga': return 'fitness_center';
 case 'health':
 case 'kesehatan': return 'favorite';
 case 'mindfulness':
 case 'spiritual': return 'self_improvement';
 case 'learning':
 case 'belajar':
 case 'pengembangan': return 'school';
 case 'productivity':
 case 'produktivitas': return 'bolt';
 case 'finance':
 case 'keuangan': return 'account_balance_wallet';
 case 'social':
 case 'sosial': return 'group';
 case 'creative':
 case 'kreativitas': return 'palette';
 case 'general':
 case 'umum':
 case 'lainnya': return 'auto_awesome';
 default: return 'task_alt';
 }
 }
 const LEVEL_CONFIG = [
 {
 level: 1,
 title: 'Pemula Bersemangat',
 minXP: 0,
 icon: 'eco',
 bgColor: '#D1FAE5',
 textColor: '#064E3B',
 accentColor: '#10B981',
 badgeBg: 'bg-[#D1FAE5]',
 badgeText: 'text-[#064E3B]',
 desc: 'Benih pertama yang baru bertunas di tanah kebiasaan.'
 },
 {
 level: 2,
 title: 'Pencari Ritme',
 minXP: 150,
 icon: 'graphic_eq',
 bgColor: '#BAE6FD',
 textColor: '#0C4A6E',
 accentColor: '#0EA5E9',
 badgeBg: 'bg-[#BAE6FD]',
 badgeText: 'text-[#0C4A6E]',
 desc: 'Mulai menemukan tempo dan ketukan harian yang pas.'
 },
 {
 level: 3,
 title: 'Pembangun Kebiasaan',
 minXP: 400,
 icon: 'architecture',
 bgColor: '#FDE68A',
 textColor: '#78350F',
 accentColor: '#F59E0B',
 badgeBg: 'bg-[#FDE68A]',
 badgeText: 'text-[#78350F]',
 desc: 'Menyusun bata demi bata fondasi rutinitas yang kokoh.'
 },
 {
 level: 4,
 title: 'Penjaga Momentum',
 minXP: 800,
 icon: 'speed',
 bgColor: '#FED7AA',
 textColor: '#7C2D12',
 accentColor: '#F97316',
 badgeBg: 'bg-[#FED7AA]',
 badgeText: 'text-[#7C2D12]',
 desc: 'Roda inersia sudah berputar kencang dan sulit dihentikan.'
 },
 {
 level: 5,
 title: 'Ksatria Disiplin',
 minXP: 1400,
 icon: 'shield',
 bgColor: '#FECDD3',
 textColor: '#881337',
 accentColor: '#F43F5E',
 badgeBg: 'bg-[#FECDD3]',
 badgeText: 'text-[#881337]',
 desc: 'Mampu menepis distraksi dan rasa malas harian dengan tangguh.'
 },
 {
 level: 6,
 title: 'Master Kebiasaan',
 minXP: 2200,
 icon: 'workspace_premium',
 bgColor: '#2ec2b3',
 textColor: '#00201d',
 accentColor: '#14b8a6',
 badgeBg: 'bg-[#2ec2b3]',
 badgeText: 'text-[#00201d]',
 desc: 'Menguasai seni konsistensi jangka panjang tanpa beban.'
 },
 {
 level: 7,
 title: 'Titan Konsistensi',
 minXP: 3200,
 icon: 'fort',
 bgColor: '#DDD6FE',
 textColor: '#4C1D95',
 accentColor: '#8B5CF6',
 badgeBg: 'bg-[#DDD6FE]',
 badgeText: 'text-[#4C1D95]',
 desc: 'Konsistensi kokoh tak tergoyahkan layaknya benteng pertahanan.'
 },
 {
 level: 8,
 title: 'Legenda Disiplin',
 minXP: 4400,
 icon: 'crown',
 bgColor: '#C7D2FE',
 textColor: '#312E81',
 accentColor: '#6366F1',
 badgeBg: 'bg-[#C7D2FE]',
 badgeText: 'text-[#312E81]',
 desc: 'Disiplin sudah melekat menjadi identitas alami dirimu.'
 },
 {
 level: 9,
 title: 'Grandmaster Flow',
 minXP: 5800,
 icon: 'all_inclusive',
 bgColor: '#F5D0FE',
 textColor: '#701A75',
 accentColor: '#D946EF',
 badgeBg: 'bg-[#F5D0FE]',
 badgeText: 'text-[#701A75]',
 desc: 'Mencapai kondisi flow sempurna tanpa gesekan psikologis.'
 },
 {
 level: 10,
 title: 'Dewa Kebiasaan',
 minXP: 7500,
 icon: 'sunny',
 bgColor: '#FFD02F',
 textColor: '#451A03',
 accentColor: '#EAB308',
 badgeBg: 'bg-[#FFD02F]',
 badgeText: 'text-[#451A03]',
 desc: 'Puncak tertinggi penguasaan diri dan inspirasi bagi sekitar.'
 }
 ];

 function getLevelConfig(lvl) {
 const num = Math.max(1, Math.min(10, parseInt(lvl, 10) || 1));
 return LEVEL_CONFIG[num - 1] || LEVEL_CONFIG[0];
 }

 function showLevelRoadmapModal(stats) {
 const currentLevel = stats?.level || 1;
 const totalXP = stats?.total_xp || 0;
 const currentTier = getLevelConfig(currentLevel);
 const previouslyFocused = document.activeElement;

 const overlay = document.createElement('div');
 overlay.className = 'fixed inset-0 z-[200] flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto';

 const levelsHtml = LEVEL_CONFIG.map((tier) => {
 const isCurrent = tier.level === currentLevel;
 const isCompleted = tier.level < currentLevel;
 const isLocked = tier.level > currentLevel;
 const xpNeeded = tier.minXP - totalXP;

 let cardBg = tier.bgColor;
 let textCol = tier.textColor;
 let borderStyle = 'border-2 border-black shadow-[3px_3px_0_#000]';
 let statusBadge = '';

 if (isCurrent) {
 borderStyle = 'border-[3px] border-black shadow-[5px_5px_0_#000] ring-2 ring-black/20';
 statusBadge = `
 <div class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black text-white text-[11px] font-bold uppercase tracking-wider">
 <span class="material-symbols-outlined text-xs text-[#FFD02F] animate-pulse">star</span>
 Level Kamu Saat Ini
 </div>`;
 } else if (isCompleted) {
 statusBadge = `
 <div class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/90 border border-black text-black text-[11px] font-bold">
 <span class="material-symbols-outlined text-xs text-emerald-600">verified</span>
 Tercapai
 </div>`;
 } else {
 cardBg = '#F3F4F6';
 textCol = '#6B7280';
 borderStyle = 'border-2 border-black/30 opacity-70 grayscale';
 statusBadge = `
 <div class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/5 text-gray-600 text-[11px] font-semibold">
 <span class="material-symbols-outlined text-xs">lock</span>
 Butuh ${xpNeeded > 0 ? xpNeeded.toLocaleString('id-ID') : 0} XP lagi
 </div>`;
 }

 return `
 <div class="relative rounded-xl p-3.5 flex flex-col gap-2 transition-all"
 style="background-color: ${cardBg}; ${borderStyle}">
 <div class="flex items-center justify-between gap-2">
 <div class="flex items-center gap-2.5">
 <div class="w-10 h-10 rounded-lg border-2 border-black flex items-center justify-center shrink-0 shadow-[2px_2px_0_#000]"
 style="background-color: ${isLocked ? '#E5E7EB' : tier.bgColor}; color: ${isLocked ? '#9CA3AF' : tier.textColor};">
 <span class="material-symbols-outlined text-xl" style="font-variation-settings: 'FILL' 1;">${tier.icon}</span>
 </div>
 <div>
 <div class="flex items-center gap-1.5">
 <span class="text-xs font-black px-1.5 py-0.2 rounded border border-black bg-white text-black">Lv.${tier.level}</span>
 <h4 class="font-bold text-sm leading-snug" style="color: ${textCol}">${escapeHtml(tier.title)}</h4>
 </div>
 <p class="text-[11px] text-black/60 font-medium">${tier.minXP.toLocaleString('id-ID')} XP minimal</p>
 </div>
 </div>
 <div>
 ${statusBadge}
 </div>
 </div>
 <p class="text-xs text-black/75 pl-0.5 leading-relaxed">${escapeHtml(tier.desc)}</p>
 ${isCurrent ? `
 <div class="mt-1 pt-2 border-t border-black/20">
 <div class="flex items-center justify-between text-[11px] font-bold text-black mb-1">
 <span>Progres menuju level berikutnya</span>
 <span>${stats?.current_level_xp || 0} / ${stats?.next_level_xp || 0} XP (${stats?.level_progress_pct || 0}%)</span>
 </div>
 <div class="w-full h-2.5 rounded-full bg-white/70 border border-black overflow-hidden p-0.5">
 <div class="h-full rounded-full bg-black transition-all" style="width: ${stats?.level_progress_pct || 0}%;"></div>
 </div>
 </div>` : ''}
 </div>
 `;
 }).join('');

 overlay.innerHTML = `
 <div role="dialog" aria-modal="true" aria-labelledby="roadmap-title"
 class="w-full max-w-lg bg-surface border-[3px] border-black rounded-2xl shadow-[8px_8px_0_#000] p-4 sm:p-6 my-auto max-h-[90vh] flex flex-col animate-in fade-in zoom-in-95 duration-200">
 <!-- Header -->
 <div class="flex items-start justify-between gap-3 pb-3 border-b-2 border-black">
 <div>
 <div class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#FFD02F] border border-black text-black text-[11px] font-black uppercase tracking-wider mb-1">
 <span class="material-symbols-outlined text-xs">workspace_premium</span>
 Roadmap 10 Level & Gelar
 </div>
 <h2 id="roadmap-title" class="font-headline-sm text-lg sm:text-xl font-black text-black leading-tight">Tangga Disiplin HabitFlow</h2>
 <p class="text-xs text-black/60 mt-0.5">Setiap check-in, streak, dan konsistensi memberimu XP untuk naik level.</p>
 </div>
 <button type="button" id="btn-close-roadmap"
 class="w-8 h-8 rounded-lg bg-white border-2 border-black flex items-center justify-center text-black shadow-[2px_2px_0_#000] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none transition-all cursor-pointer shrink-0"
 aria-label="Tutup Roadmap">
 <span class="material-symbols-outlined text-lg">close</span>
 </button>
 </div>

 <!-- Current User Summary Banner -->
 <div class="my-3 p-3 rounded-xl border-2 border-black flex items-center justify-between gap-2 shadow-[3px_3px_0_#000]"
 style="background-color: ${currentTier.bgColor}; color: ${currentTier.textColor};">
 <div class="flex items-center gap-2.5">
 <div class="w-10 h-10 rounded-lg border-2 border-black flex items-center justify-center bg-white text-black shadow-[2px_2px_0_#000]">
 <span class="material-symbols-outlined text-2xl" style="font-variation-settings: 'FILL' 1;">${currentTier.icon}</span>
 </div>
 <div>
 <span class="text-[11px] uppercase tracking-wider font-extrabold text-black/60">Gelar Kamu Saat Ini</span>
 <h3 class="font-black text-sm sm:text-base leading-tight">Lv. ${currentLevel} • ${escapeHtml(currentTier.title)}</h3>
 </div>
 </div>
 <div class="text-right">
 <span class="text-[11px] uppercase tracking-wider font-extrabold text-black/60">Total XP</span>
 <div class="font-black text-sm sm:text-base text-black bg-white px-2 py-0.5 rounded border border-black shadow-[1px_1px_0_#000]">
 ${totalXP.toLocaleString('id-ID')} XP
 </div>
 </div>
 </div>

 <!-- Scrollable Level List -->
 <div class="flex-1 overflow-y-auto pr-1 flex flex-col gap-2.5 py-1">
 ${levelsHtml}
 </div>

 <!-- Footer note -->
 <div class="mt-3 pt-3 border-t-2 border-black flex items-center justify-between text-xs text-black/60">
 <span>Capai Lv. 10 untuk gelar Dewa Kebiasaan.</span>
 <button type="button" id="btn-close-roadmap-footer"
 class="px-3.5 py-1.5 rounded-lg bg-black text-white font-bold text-xs shadow-[2px_2px_0_#000] hover:bg-neutral-800 transition-all cursor-pointer">
 Tutup
 </button>
 </div>
 </div>
 `;

 function dismiss() {
 document.removeEventListener('keydown', onKey);
 overlay.remove();
 if (previouslyFocused && typeof previouslyFocused.focus === 'function') {
 previouslyFocused.focus();
 }
 }

 function onKey(e) {
 if (e.key === 'Escape') {
 e.preventDefault();
 dismiss();
 }
 }

 overlay.addEventListener('click', (e) => {
 if (e.target === overlay) dismiss();
 });

 document.addEventListener('keydown', onKey);
 document.body.appendChild(overlay);

 const closeBtn = overlay.querySelector('#btn-close-roadmap');
 if (closeBtn) closeBtn.onclick = dismiss;
 const footerCloseBtn = overlay.querySelector('#btn-close-roadmap-footer');
 if (footerCloseBtn) footerCloseBtn.onclick = dismiss;

 if (closeBtn) closeBtn.focus();
 }

 function categorySVG(cat) {
 const svgs = {
 health: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>',
 fitness: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.4 14.4 9.6 9.6"/><path d="M18.657 21.485a2 2 0 1 1-2.829-2.828l-1.767 1.768a2 2 0 1 1-2.829-2.829l6.364-6.364a2 2 0 1 1 2.829 2.829l-1.768 1.767a2 2 0 1 1 2.828 2.829z"/><path d="m21.5 21.5-1.4-1.4"/><path d="M3.9 3.9 2.5 2.5"/><path d="M6.404 12.768a2 2 0 1 1-2.829-2.829l1.768-1.767a2 2 0 1 1-2.828-2.829l2.828-2.828a2 2 0 1 1 2.829 2.828l1.767-1.768a2 2 0 1 1 2.829 2.829z"/></svg>',
 learning: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
 productivity: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
 mindfulness: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/><path d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4"/><path d="M12 18v-5.5"/><path d="M9.5 9 11 14.5"/><path d="M14.5 9 13 14.5"/></svg>',
 finance: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/></svg>',
 social: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
 general: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>',
 };
 if (cat === 'spiritual') return svgs.mindfulness;
 if (cat === 'creative') return svgs.general;
 return svgs[cat] || svgs.general;
 }
 const chevronDownSVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

 function initCategoryDropdown() {
 const trigger = $('#category-trigger');
 const panel = $('#category-panel');
 const hiddenInput = $('#f-category');
 const display = $('#category-display');
 const chevron = $('#category-chevron');
 if (!trigger || !panel) return;
 let isOpen = false;
 const options = $$('.category-option', panel);
 let focusIdx = -1;

 function open() {
 isOpen = true;
 panel.classList.remove('hidden');
 panel.classList.add('dropdown-enter');
 chevron.classList.add('rotate-180');
 trigger.setAttribute('aria-expanded', 'true');
 focusIdx = -1;
 }
 function close() {
 isOpen = false;
 panel.classList.add('dropdown-exit');
 chevron.classList.remove('rotate-180');
 trigger.setAttribute('aria-expanded', 'false');
 setTimeout(() => {
 panel.classList.add('hidden');
 panel.classList.remove('dropdown-enter', 'dropdown-exit');
 }, 150);
 focusIdx = -1;
 }
 function selectOption(opt) {
 const value = opt.dataset.value;
 const svg = categorySVG(value);
 const text = categoryLabel(value);
 display.innerHTML = svg + '<span>' + text + '</span>';
 hiddenInput.value = value;
 options.forEach(o => o.classList.remove('bg-primary/10', 'text-primary'));
 opt.classList.add('bg-primary/10', 'text-primary');
 close();
 trigger.focus();
 }
 function focusOption(idx) {
 if (idx < 0) idx = options.length - 1;
 if (idx >= options.length) idx = 0;
 focusIdx = idx;
 options.forEach(o => o.classList.remove('bg-primary/10'));
 options[focusIdx].classList.add('bg-primary/10');
 options[focusIdx].scrollIntoView({ block: 'nearest' });
 }

 trigger.addEventListener('click', (e) => { e.preventDefault(); isOpen ? close() : open(); });
 options.forEach(opt => {
 opt.addEventListener('click', (e) => { e.preventDefault(); selectOption(opt); });
 });
 document.addEventListener('click', (e) => {
 if (isOpen && !trigger.contains(e.target) && !panel.contains(e.target)) close();
 });
 trigger.addEventListener('keydown', (e) => {
 if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!isOpen) open(); focusOption(e.key === 'ArrowDown' ? 0 : options.length - 1); }
 if (e.key === 'Escape' && isOpen) { e.preventDefault(); close(); }
 if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); isOpen ? close() : open(); }
 });
 panel.addEventListener('keydown', (e) => {
 if (e.key === 'ArrowDown') { e.preventDefault(); focusOption(focusIdx + 1); }
 else if (e.key === 'ArrowUp') { e.preventDefault(); focusOption(focusIdx - 1); }
 else if ((e.key === 'Enter' || e.key === ' ') && focusIdx >= 0) { e.preventDefault(); selectOption(options[focusIdx]); }
 else if (e.key === 'Escape') { e.preventDefault(); close(); trigger.focus(); }
 else if (e.key === 'Tab') { close(); }
 });
 // Mark initial selected option
 const currentVal = hiddenInput.value;
 options.forEach(o => { if (o.dataset.value === currentVal) o.classList.add('bg-primary/10', 'text-primary'); });
 }

 // ── Time Dropdown helpers ──
 const clockSVG = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>';
 const timeSVGs = {
 sunrise: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v8"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m8 6 4-4 4 4"/><path d="M16 18a4 4 0 0 0-8 0"/></svg>',
 sun: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>',
 sunset: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 10V2"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m8 6 4 4 4-4"/><path d="M16 18a4 4 0 0 0-8 0"/></svg>',
 moon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>',
 none: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/></svg>',
 };
 function timeIcon(hour) {
 if (hour < 0) return timeSVGs.none;
 if (hour < 10) return timeSVGs.sunrise;
 if (hour < 15) return timeSVGs.sun;
 if (hour < 18) return timeSVGs.sunset;
 return timeSVGs.moon;
 }
 function timeLabel(hour) {
 if (hour < 10) return 'Pagi';
 if (hour < 15) return 'Siang';
 if (hour < 18) return 'Sore';
 return 'Malam';
 }
 const notifyTimes = [
 { value: '', label: 'Tidak ada notifikasi', hour: -1 },
 { value: '05:00', label: '05:00', hour: 5 },
 { value: '06:00', label: '06:00', hour: 6 },
 { value: '07:00', label: '07:00', hour: 7 },
 { value: '08:00', label: '08:00', hour: 8 },
 { value: '09:00', label: '09:00', hour: 9 },
 { value: '10:00', label: '10:00', hour: 10 },
 { value: '11:00', label: '11:00', hour: 11 },
 { value: '12:00', label: '12:00', hour: 12 },
 { value: '13:00', label: '13:00', hour: 13 },
 { value: '14:00', label: '14:00', hour: 14 },
 { value: '15:00', label: '15:00', hour: 15 },
 { value: '16:00', label: '16:00', hour: 16 },
 { value: '17:00', label: '17:00', hour: 17 },
 { value: '18:00', label: '18:00', hour: 18 },
 { value: '19:00', label: '19:00', hour: 19 },
 { value: '20:00', label: '20:00', hour: 20 },
 { value: '21:00', label: '21:00', hour: 21 },
 { value: '22:00', label: '22:00', hour: 22 },
 ];

 function isPresetNotifyTime(val) {
 return notifyTimes.some(t => t.value === (val || ''));
 }

 function notifyTimeDisplayHTML(val) {
 if (!val) return timeSVGs.none + '<span class="text-black/60">Tidak ada notifikasi</span>';
 const t = notifyTimes.find(t => t.value === val);
 const hour = t ? t.hour : parseInt(val.split(':')[0], 10);
 return timeIcon(hour) + '<span>' + val + ' — ' + timeLabel(hour) + '</span>';
 }
 function buildTimeOptions(selected) {
 let prevGroup = '';
 return notifyTimes.map(t => {
 let separator = '';
 let group = '';
 if (t.hour < 0) group = '';
 else if (t.hour < 10) group = 'Pagi';
 else if (t.hour < 15) group = 'Siang';
 else if (t.hour < 18) group = 'Sore';
 else group = 'Malam';
 if (group && group !== prevGroup) {
 separator = `<div class="px-4 pt-3 pb-1 text-[11px] font-bold uppercase tracking-widest text-black/50">${group}</div>`;
 prevGroup = group;
 }
 const isSelected = t.value === (selected || '');
 return separator + `
 <button type="button" class="time-option mx-2 my-0.5 w-[calc(100%-1rem)] rounded-lg border-transparent
 flex items-center justify-between gap-3 px-3 py-2.5
 text-sm text-black/80 hover:bg-primary/10 hover:border-primary/20
 transition-colors
 ${isSelected ? 'bg-primary/10 text-primary border-primary/30 time-option-selected' : ''}"
 data-value="${t.value}" role="option">
 <span class="flex items-center gap-3">
 ${timeIcon(t.hour)}
 <span>${t.hour < 0 ? 'Tidak ada notifikasi' : t.label + ' — ' + timeLabel(t.hour)}</span>
 </span>
 <span class="time-option-check ${isSelected ? 'opacity-100' : 'opacity-0'}">${Icons.check(16, 'currentColor')}</span>
 </button>`;
 }).join('');
 }

 function customTimeDisplayHTML(val) {
 if (!val) return clockSVG + '<span class="text-black/60">Pilih waktu sendiri</span>';
 const hour = parseInt(val.split(':')[0], 10);
 return timeIcon(hour) + '<span>' + val + ' — ' + timeLabel(hour) + '</span>';
 }

 function buildCustomTimeOptions(selected) {
 const selectedValue = selected || '';
 const manualBadge = selectedValue
 ? `<span class="text-[11px] px-2 py-1 rounded-md bg-primary/15 text-primary font-semibold">Dipilih: ${selectedValue}</span>`
 : '<span class="text-[11px] text-black/50">Masukkan jam dan menit bebas</span>';

 return `
 <div class="px-3 pt-2 pb-2 border-b-2 border-black">
 <div class="rounded-xl border-2 border-black bg-white px-3 py-3">
 <div class="flex items-center justify-between mb-2">
 <p class="text-xs font-semibold tracking-wide text-black/70">Waktu Bebas</p>
 ${manualBadge}
 </div>
 <div class="flex items-center gap-2">
 <input id="custom-hour-input" type="text" inputmode="numeric" maxlength="2" placeholder="09"
 class="custom-time-field w-14 h-10 rounded-lg border-2 border-black bg-white text-center text-sm font-semibold text-black">
 <span class="text-black/60 font-bold">:</span>
 <input id="custom-minute-input" type="text" inputmode="numeric" maxlength="2" placeholder="30"
 class="custom-time-field w-14 h-10 rounded-lg border-2 border-black bg-white text-center text-sm font-semibold text-black">
 <button type="button" id="custom-time-apply"
 class="ml-auto h-10 px-3 rounded-lg bg-primary/90 text-black text-xs font-semibold hover:bg-primary transition-colors">
 Terapkan
 </button>
 </div>
 </div>
 </div>
 `;
 }

 function initTimeDropdown() {
 const trigger = $('#time-trigger');
 const panel = $('#time-panel');
 const hiddenInput = $('#f-notify');
 const display = $('#time-display');
 const chevron = $('#time-chevron');
 if (!trigger || !panel) return;
 let isOpen = false;
 const options = $$('.time-option', panel);
 let focusIdx = -1;

 function open() {
 isOpen = true;
 panel.classList.remove('hidden');
 panel.classList.add('dropdown-enter');
 chevron.classList.add('rotate-180');
 trigger.setAttribute('aria-expanded', 'true');
 focusIdx = -1;
 // Scroll to selected option
 const sel = panel.querySelector('.bg-primary\\/10');
 if (sel) setTimeout(() => sel.scrollIntoView({ block: 'nearest' }), 50);
 }
 function close() {
 isOpen = false;
 panel.classList.add('dropdown-exit');
 chevron.classList.remove('rotate-180');
 trigger.setAttribute('aria-expanded', 'false');
 setTimeout(() => {
 panel.classList.add('hidden');
 panel.classList.remove('dropdown-enter', 'dropdown-exit');
 }, 150);
 focusIdx = -1;
 }
 function selectOption(opt) {
 const value = opt.dataset.value;
 display.innerHTML = notifyTimeDisplayHTML(value);
 hiddenInput.value = value;
 hiddenInput.dispatchEvent(new Event('change', { bubbles: true }));
 options.forEach(o => {
 o.classList.remove('bg-primary/10', 'text-primary', 'border-primary/30', 'time-option-selected');
 const check = o.querySelector('.time-option-check');
 if (check) check.classList.remove('opacity-100');
 if (check) check.classList.add('opacity-0');
 });
 opt.classList.add('bg-primary/10', 'text-primary', 'border-primary/30', 'time-option-selected');
 const selectedCheck = opt.querySelector('.time-option-check');
 if (selectedCheck) {
 selectedCheck.classList.remove('opacity-0');
 selectedCheck.classList.add('opacity-100');
 }
 close();
 trigger.focus();
 }
 function focusOption(idx) {
 if (idx < 0) idx = options.length - 1;
 if (idx >= options.length) idx = 0;
 focusIdx = idx;
 options.forEach(o => o.classList.remove('time-option-focus'));
 options[focusIdx].classList.add('time-option-focus');
 options[focusIdx].scrollIntoView({ block: 'nearest' });
 }

 trigger.addEventListener('click', (e) => { e.preventDefault(); isOpen ? close() : open(); });
 options.forEach(opt => {
 opt.addEventListener('click', (e) => { e.preventDefault(); selectOption(opt); });
 });
 document.addEventListener('click', (e) => {
 if (isOpen && !trigger.contains(e.target) && !panel.contains(e.target)) close();
 });
 trigger.addEventListener('keydown', (e) => {
 if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!isOpen) open(); focusOption(e.key === 'ArrowDown' ? 0 : options.length - 1); }
 if (e.key === 'Escape' && isOpen) { e.preventDefault(); close(); }
 if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); isOpen ? close() : open(); }
 });
 panel.addEventListener('keydown', (e) => {
 if (e.key === 'ArrowDown') { e.preventDefault(); focusOption(focusIdx + 1); }
 else if (e.key === 'ArrowUp') { e.preventDefault(); focusOption(focusIdx - 1); }
 else if ((e.key === 'Enter' || e.key === ' ') && focusIdx >= 0) { e.preventDefault(); selectOption(options[focusIdx]); }
 else if (e.key === 'Escape') { e.preventDefault(); close(); trigger.focus(); }
 else if (e.key === 'Tab') { close(); }
 });
 }

 function skeleton(n) { return Array(n).fill('<div class="skeleton h-20 w-full mb-3"></div>').join(''); }

 // Failed page load: plain explanation plus a way back (Nielsen #9: recovery).
 function showLoadError(container, message, retry) {
 if (!container) return;
 const isGrid = container.classList && container.classList.contains('grid');
 const spanClass = isGrid ? 'col-span-full ' : '';
 container.innerHTML = `
 <div class="${spanClass}rounded-2xl bg-white border-2 border-black p-10 text-center my-4 shadow-[4px_4px_0_#000]">
 <span class="material-symbols-outlined text-4xl text-black/40 mb-3">cloud_off</span>
 <p class="text-sm font-medium text-black/70 mb-4">${escapeHtml(message)}</p>
 <button type="button" data-retry class="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary border-2 border-black text-sm font-bold text-black shadow-[2px_2px_0_#000] hover:translate-x-px hover:translate-y-px hover:shadow-none transition-all cursor-pointer">
 <span class="material-symbols-outlined text-base leading-none">refresh</span> Coba Lagi
 </button>
 </div>`;
 const btn = container.querySelector('[data-retry]');
 if (btn) btn.onclick = retry;
 }

 // ── SVG Helpers ──


 // ════════════════════════════════════════════════════════════════
 // ROUTER
 // ════════════════════════════════════════════════════════════════
 function route() {
 const hash = location.hash || (API.isLoggedIn() ? '#/dashboard' : '#/login');
 const path = hash.slice(1);
 if (path === '/login') return renderLogin();
 if (path === '/register') return renderRegister();
 if (!API.isLoggedIn() && path !== '/login' && path !== '/register') { location.hash = '#/login'; return; }
 if (API.isLoggedIn() && (path === '/login' || path === '/register')) { location.hash = '#/dashboard'; return; }
 if (path === '/onboarding') return renderOnboarding();
 if (path === '/dashboard' || path === '/') return renderDashboard();
 if (path === '/habits') return renderHabits();
 if (path === '/habits/new') return renderHabitForm();
 if (path.match(/^\/habits\/\d+\/edit$/)) return renderHabitForm(path.match(/\d+/)[0]);
 if (path === '/report') return renderReport();
 if (path === '/settings') return renderSettings();
 return renderDashboard();
 }
 window.addEventListener('hashchange', route);
 window.addEventListener('DOMContentLoaded', route);

 // ════════════════════════════════════════════════════════════════
 // LAYOUT COMPONENTS
 // ════════════════════════════════════════════════════════════════
 function sidebarNav(active) {
 const items = [
 { id: 'dashboard', icon: 'space_dashboard', label: 'Hari Ini' },
 { id: 'habits', icon: 'checklist', label: 'Kebiasaan' },
 { id: 'report', icon: 'bar_chart', label: 'Laporan' },
 { id: 'settings', icon: 'person', label: 'Pengaturan' },
 ];
 return items.map(i => {
 const a = active === i.id;
 return `<a href="#/${i.id}" class="flex items-center gap-3 px-4 py-3 rounded-2xl transition-all ${a ? ' bg-primary/20 text-primary font-bold border-2 border-black shadow-none' : 'text-black/60 hover:text-black/80 hover:bg-white'}">
 <span class="material-symbols-outlined text-xl leading-none ${a ? 'text-primary' : 'text-black/60'}">${i.icon}</span>
 <span class="text-sm tracking-tight">${i.label}</span></a>`;
 }).join('');
 }

 function mobileNav(active) {
 const isDashboard = active === 'dashboard';
 const isHabits = active === 'habits';
 const isReport = active === 'report';
 const isSettings = active === 'settings';

 return `
 <nav class="fixed bottom-0 w-full z-50 pb-safe pointer-events-none md:hidden" data-active-classes="text-primary scale-105">
 <div class="mx-auto max-w-md px-4 mb-2 pointer-events-auto">
 <div class="h-16 px-3 bg-white/90 rounded-full shadow-[4px_4px_0_#000] border-2 border-black flex items-center justify-between">
 <a class="flex-1 flex flex-col items-center justify-center min-h-[48px] ${isDashboard ? 'text-primary font-bold scale-105' : 'text-black/60 hover:text-black/80'} transition-all" href="#/dashboard">
 <span class="material-symbols-outlined text-2xl leading-none">space_dashboard</span>
 <span class="text-[10px] font-semibold mt-0.5 tracking-tight">Hari Ini</span>
 </a>
 <a class="flex-1 flex flex-col items-center justify-center min-h-[48px] ${isHabits ? 'text-primary font-bold scale-105' : 'text-black/60 hover:text-black/80'} transition-all" href="#/habits">
 <span class="material-symbols-outlined text-2xl leading-none">checklist</span>
 <span class="text-[10px] font-semibold mt-0.5 tracking-tight">Kebiasaan</span>
 </a>
 <div class="relative -top-3.5 flex items-center justify-center px-1">
 <a class="size-14 rounded-full bg-primary border-2 border-black text-black flex items-center justify-center shadow-[4px_4px_0_#000] transition-transform active:scale-95 hover:scale-105" href="#/habits/new" title="Tambah Kebiasaan">
 <span class="material-symbols-outlined text-3xl font-bold leading-none text-black">add</span>
 </a>
 </div>
 <a class="flex-1 flex flex-col items-center justify-center min-h-[48px] ${isReport ? 'text-primary font-bold scale-105' : 'text-black/60 hover:text-black/80'} transition-all" href="#/report">
 <span class="material-symbols-outlined text-2xl leading-none">bar_chart</span>
 <span class="text-[10px] font-semibold mt-0.5 tracking-tight">Laporan</span>
 </a>
 <a class="flex-1 flex flex-col items-center justify-center min-h-[48px] ${isSettings ? 'text-primary font-bold scale-105' : 'text-black/60 hover:text-black/80'} transition-all" href="#/settings">
 <span class="material-symbols-outlined text-2xl leading-none">person</span>
 <span class="text-[10px] font-semibold mt-0.5 tracking-tight">Profil</span>
 </a>
 </div>
 </div>
 </nav>`;
 }

 function appShell(activePage, headerHTML, contentHTML) {
 const user = API.getUser();
 const initials = (user?.name || 'U').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
 return `
 <div class="flex h-screen overflow-hidden bg-background">
 <aside class="hidden md:flex w-64 flex-col bg-white border-r-2 border-black shrink-0">
 <div class="p-6 flex items-center gap-3">
 <div class="size-9 bg-primary border-2 border-black rounded-lg flex items-center justify-center text-black shadow-none">
 ${Icons.repeat(22, '#000')}
 </div>
 <div>
 <div class="text-xl font-extrabold tracking-tight text-black leading-tight">Habit<span class="text-primary">Flow</span></div>
 <p class="text-[10px] font-semibold text-primary uppercase tracking-wider">Momentum HUD</p>
 </div>
 </div>
 <div class="px-4 mb-4">
 <a href="#/habits/new" class="w-full py-2.5 px-4 rounded-2xl bg-primary border-2 border-black text-black font-bold text-xs flex items-center justify-center gap-2 shadow-[4px_4px_0_#000] hover:brightness-110 transition-all active:scale-[0.98]">
 <span class="material-symbols-outlined text-lg leading-none">add</span> Tambah Kebiasaan
 </a>
 </div>
 <nav class="flex-1 px-4 space-y-1.5">${sidebarNav(activePage)}</nav>
 <div class="p-4 mt-auto">
 <div class="stitch-card p-3.5 flex items-center gap-3">
 <div class="size-10 rounded-full bg-primary/20 border-2 border-black flex items-center justify-center text-primary font-bold text-sm shadow-none">${initials}</div>
 <div class="overflow-hidden min-w-0">
 <p class="text-sm font-bold text-black truncate">${escapeHtml(user?.name || 'User')}</p>
 <p class="text-[11px] text-black/60 truncate">${escapeHtml(user?.email || '')}</p>
 </div>
 </div>
 </div>
 </aside>
 <main class="flex-1 flex flex-col min-w-0 overflow-hidden relative">
 <header class="bg-background/85 sticky top-0 z-20 px-6 py-4 border-b-2 border-black flex items-center justify-between">${headerHTML}</header>
 <div class="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 pb-28 md:pb-8 hide-scrollbar">${contentHTML}</div>
 </main>
 ${mobileNav(activePage)}
 </div>`;
 }

 // ════════════════════════════════════════════════════════════════
 // PAGE: LOGIN
 // ════════════════════════════════════════════════════════════════
 function renderLogin() {
 app().innerHTML = `
 <div class="relative flex min-h-screen w-full flex-col items-center justify-center overflow-x-hidden p-4">
 <div class="fixed inset-0 z-0 overflow-hidden pointer-events-none nb-dots"></div>
 <div class="relative z-10 w-full max-w-[440px] flex flex-col items-center">
 <div class="mb-8 flex flex-col items-center gap-2">
 <div class="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-black shadow-[4px_4px_0_#000]">
 ${Icons.repeat(32, '#000')}
 </div>
 <h1 class="text-2xl font-bold tracking-tight text-black">HabitFlow</h1>
 </div>
 <div class="w-full rounded-2xl bg-white p-8 shadow-[4px_4px_0_#000] border-2 border-black">
 <div class="mb-6">
 <h2 class="text-2xl font-bold leading-tight text-black">Masuk ke HabitFlow</h2>
 <p class="mt-2 text-black/60">Silakan masukkan detail akun Anda</p>
 </div>
 <div class="mb-6 p-4 rounded-xl border-2 border-black bg-amber-100/70 shadow-[2px_2px_0_#000]">
 <div class="flex items-center justify-between gap-2 mb-2">
 <div class="flex items-center gap-1.5 font-bold text-xs text-black">
 <span class="material-symbols-outlined text-sm">badge</span>
 <span>Akun Demo</span>
 </div>
 <button type="button" id="btn-fill-demo" class="text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-black hover:bg-neutral-100 shadow-[1px_1px_0_#000] cursor-pointer">
 Gunakan Akun Demo
 </button>
 </div>
 <p class="text-xs text-black/70 mb-2">Coba langsung aplikasi tanpa registrasi:</p>
 <div class="space-y-1 text-xs font-mono bg-white p-2 rounded border border-black">
 <div class="flex items-center justify-between">
 <span class="text-black/60">Email:</span>
 <span class="font-bold text-black">demo@habitflow.app</span>
 </div>
 <div class="flex items-center justify-between">
 <span class="text-black/60">Password:</span>
 <span class="font-bold text-black">demo1234</span>
 </div>
 </div>
 <p class="text-[10px] text-black/60 mt-2 leading-relaxed">⚠️ Ini adalah akun demo bersama. Data dapat diubah oleh siapa saja dan akan di-reset secara berkala.</p>
 </div>
 <form id="auth-form" class="space-y-5" novalidate>
 <div class="flex flex-col gap-2">
 <label for="f-email" class="text-sm font-medium text-black/70">Email</label>
 <div class="group relative flex w-full items-center">
 <div class="absolute left-3 text-black/60 group-focus-within:text-primary transition-colors">${Icons.mail(20)}</div>
 <input id="f-email" type="email" placeholder="nama@email.com" required class="flex h-12 w-full rounded-xl border-2 border-black bg-white px-10 py-2 text-sm placeholder:text-black/60 transition-all text-black">
 </div>
 ${fieldErrorSlot('f-email')}
 </div>
 <div class="flex flex-col gap-2">
 <label for="f-password" class="text-sm font-medium text-black/70">Kata Sandi</label>
 <div class="group relative flex w-full items-center">
 <div class="absolute left-3 text-black/60 group-focus-within:text-primary transition-colors">${Icons.lock(20)}</div>
 <input id="f-password" type="password" placeholder="••••••••" required minlength="8" class="flex h-12 w-full rounded-xl border-2 border-black bg-white px-10 py-2 text-sm placeholder:text-black/60 transition-all text-black">
 <button type="button" id="btn-toggle-pw" aria-label="Tampilkan kata sandi" aria-pressed="false" class="absolute right-3 text-black/60 hover:text-black/80 cursor-pointer">${Icons.eye(20)}</button>
 </div>
 ${fieldErrorSlot('f-password')}
 </div>
 <div class="flex items-center space-x-2">
 <input class="h-4 w-4 rounded border-2 border-black bg-transparent text-primary" id="remember" type="checkbox">
 <label class="text-sm font-medium text-black/60 select-none" for="remember">Ingat saya di perangkat ini</label>
 </div>
 <button type="submit" id="btn-submit" class="flex w-full items-center justify-center rounded-lg bg-primary border-2 border-black h-12 px-4 text-sm font-bold text-black transition-all hover:bg-primary/90 active:scale-[0.98] shadow-[4px_4px_0_#000]">Masuk</button>
 </form>
 <p id="auth-error" class="text-red-600 text-xs text-center mt-3 hidden"></p>
 </div>
 <p class="mt-8 text-center text-sm text-black/60">Belum punya akun? <a href="#/register" class="font-bold text-primary hover:underline">Daftar sekarang</a></p>
 <div class="mt-12 flex gap-6 text-xs text-black/60">
 <a class="hover:text-primary" href="#">Ketentuan Layanan</a>
 <a class="hover:text-primary" href="#">Kebijakan Privasi</a>
 <a class="hover:text-primary" href="#">Bantuan</a>
 </div>
 </div>
 </div>`;
 $('#btn-toggle-pw').onclick = () => {
 const pw = $('#f-password'), btn = $('#btn-toggle-pw');
 const showing = pw.type === 'password';
 pw.type = showing ? 'text' : 'password';
 btn.innerHTML = showing ? Icons.eyeOff(20) : Icons.eye(20);
 btn.setAttribute('aria-label', showing ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi');
 btn.setAttribute('aria-pressed', showing ? 'true' : 'false');
 };
 const fillDemoBtn = $('#btn-fill-demo');
 if (fillDemoBtn) {
 fillDemoBtn.onclick = () => {
 $('#f-email').value = 'demo@habitflow.app';
 $('#f-password').value = 'demo1234';
 };
 }
 $('#auth-form').onsubmit = async (e) => {
 e.preventDefault();
 const btn = $('#btn-submit'), errEl = $('#auth-error');
 const emailInput = $('#f-email'), pwInput = $('#f-password');
 const email = emailInput.value.trim(), password = pwInput.value;

 clearFieldErrors(e.currentTarget);
 errEl.classList.add('hidden');

 if (!email) return invalid(emailInput, 'Email wajib diisi.');
 if (!EMAIL_RE.test(email)) return invalid(emailInput, 'Format email tidak valid.');
 if (!password) return invalid(pwInput, 'Kata sandi wajib diisi.');

 btn.disabled = true; btn.textContent = 'Memproses...';
 try {
 await API.login(email, password);
 toast('Selamat datang!'); location.hash = '#/dashboard';
 } catch (err) {
 errEl.textContent = err.message; errEl.classList.remove('hidden');
 btn.disabled = false; btn.textContent = 'Masuk';
 }
 };
 }

 // ════════════════════════════════════════════════════════════════
 // PAGE: REGISTER
 // ════════════════════════════════════════════════════════════════
 function renderRegister() {
 app().innerHTML = `
 <div class="min-h-screen flex flex-col bg-background">
 <header class="w-full border-b-2 border-black bg-white fixed top-0 z-50">
 <div class="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
 <div class="flex items-center gap-3">
 <div class="size-8 bg-primary rounded-lg flex items-center justify-center text-black">
 ${Icons.repeat(20, 'currentColor')}
 </div>
 <div class="text-xl font-bold tracking-tight text-primary">HabitFlow</div>
 </div>
 <a href="#/login" class="inline-flex h-9 items-center justify-center rounded-lg bg-primary/10 px-4 text-sm font-bold text-primary hover:bg-primary/20 transition-colors">Masuk</a>
 </div>
 </header>
 <main class="flex-1 flex items-center justify-center pt-24 pb-12 px-4">
 <div class="w-full max-w-[520px] bg-white rounded-xl shadow-[4px_4px_0_#000] border-2 border-black overflow-hidden">
 <div class="relative h-32 bg-primary/10 overflow-hidden">
 <div class="absolute inset-0 "></div>
 <div class="absolute -right-4 -top-4 size-32 bg-primary/10 rounded-full"></div>
 <div class="absolute left-8 bottom-4">
 <h1 class="text-3xl font-black tracking-tight text-black">Buat Akun Baru</h1>
 <p class="text-black/60 text-sm mt-1">Mulai bangun kebiasaan positif dalam 30 detik.</p>
 </div>
 </div>
 <form id="reg-form" class="p-8 space-y-5" novalidate>
 <div class="space-y-1.5">
 <label for="r-name" class="text-sm font-semibold text-black/70 ml-1">Nama Lengkap</label>
 <div class="relative group">
 <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-black/60 group-focus-within:text-primary transition-colors">${Icons.user(20)}</span>
 <input id="r-name" type="text" required minlength="2" placeholder="Masukkan nama lengkap Anda" class="w-full pl-11 pr-4 py-3.5 rounded-lg border-2 border-black bg-white transition-all placeholder:text-black/50 text-black">
 </div>
 ${fieldErrorSlot('r-name')}
 </div>
 <div class="space-y-1.5">
 <label for="r-email" class="text-sm font-semibold text-black/70 ml-1">Email</label>
 <div class="relative group">
 <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-black/60 group-focus-within:text-primary transition-colors">${Icons.mail(20)}</span>
 <input id="r-email" type="email" required placeholder="nama@email.com" class="w-full pl-11 pr-4 py-3.5 rounded-lg border-2 border-black bg-white transition-all placeholder:text-black/50 text-black">
 </div>
 ${fieldErrorSlot('r-email')}
 </div>
 <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
 <div class="space-y-1.5">
 <label for="r-password" class="text-sm font-semibold text-black/70 ml-1">Kata Sandi</label>
 <div class="relative group">
 <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-black/60 group-focus-within:text-primary transition-colors">${Icons.lock(20)}</span>
 <input id="r-password" type="password" required minlength="8" placeholder="••••••••" class="w-full pl-11 pr-4 py-3.5 rounded-lg border-2 border-black bg-white transition-all placeholder:text-black/50 text-black">
 </div>
 ${fieldErrorSlot('r-password')}
 </div>
 <div class="space-y-1.5">
 <label for="r-confirm" class="text-sm font-semibold text-black/70 ml-1">Konfirmasi Sandi</label>
 <div class="relative group">
 <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-black/60 group-focus-within:text-primary transition-colors">${Icons.lockKeyhole(20)}</span>
 <input id="r-confirm" type="password" required minlength="8" placeholder="••••••••" class="w-full pl-11 pr-4 py-3.5 rounded-lg border-2 border-black bg-white transition-all placeholder:text-black/50 text-black">
 </div>
 ${fieldErrorSlot('r-confirm')}
 </div>
 </div>
 <div class="flex items-center gap-2 px-1">
 <input class="rounded border-2 border-black text-primary cursor-pointer" id="terms" type="checkbox">
 <label class="text-xs text-black/60 leading-tight" for="terms">Saya setuju dengan <a class="text-primary hover:underline" href="#">Syarat &amp; Ketentuan</a> serta <a class="text-primary hover:underline" href="#">Kebijakan Privasi</a> HabitFlow.</label>
 </div>
 <button type="submit" id="btn-reg" class="w-full bg-primary border-2 border-black hover:bg-primary/90 text-black font-bold py-4 rounded-lg shadow-[4px_4px_0_#000] transition-all flex items-center justify-center gap-2 active:scale-[0.98]">
 Daftar Sekarang ${Icons.arrowRight(20, '#000')}
 </button>
 <p id="reg-error" class="text-red-600 text-xs text-center hidden"></p>
 <div class="pt-4 text-center"><p class="text-black/60 text-sm">Sudah punya akun? <a href="#/login" class="text-primary font-bold hover:underline ml-1">Masuk</a></p></div>
 </form>

 </div>
 </main>
 <footer class="py-6 text-center text-black/50 text-xs"><p>&copy; 2026 HabitFlow. Seluruh hak cipta dilindungi.</p></footer>
 </div>`;
 $('#reg-form').onsubmit = async (e) => {
 e.preventDefault();
 const errEl = $('#reg-error'), form = e.currentTarget;
 const btnEl = $('#btn-reg');
 const nameInput = $('#r-name'), emailInput = $('#r-email'), pwInput = $('#r-password'), confirmInput = $('#r-confirm');
 const name = nameInput.value.trim(), email = emailInput.value.trim();
 const pw = pwInput.value, confirmValue = confirmInput.value;

 clearFieldErrors(form);
 errEl.classList.add('hidden');

 let ok = true;
 if (!name) ok = invalid(nameInput, 'Nama wajib diisi.');
 else if (name.length < 2) ok = invalid(nameInput, 'Nama minimal 2 karakter.');
 else if (!email) ok = invalid(emailInput, 'Email wajib diisi.');
 else if (!EMAIL_RE.test(email)) ok = invalid(emailInput, 'Format email tidak valid.');
 else if (!pw) ok = invalid(pwInput, 'Kata sandi wajib diisi.');
 else if (pw.length < 8) ok = invalid(pwInput, 'Kata sandi minimal 8 karakter.');
 else if (pw !== confirmValue) ok = invalid(confirmInput, 'Kata sandi tidak cocok.');
 if (!ok) return;

 btnEl.disabled = true; btnEl.innerHTML = 'Memproses...';
 try {
 await API.register(name, email, pw);
 toast('Registrasi berhasil!'); location.hash = '#/onboarding';
 } catch (err) { errEl.textContent = err.message; errEl.classList.remove('hidden'); btnEl.disabled = false; btnEl.innerHTML = `Daftar Sekarang ${Icons.arrowRight(20, '#000')}`; }
 };
 }

 // ════════════════════════════════════════════════════════════════
 // PAGE: ONBOARDING
 // ════════════════════════════════════════════════════════════════
 function renderOnboarding() {
 app().innerHTML = `
 <div class="relative flex h-auto min-h-screen w-full flex-col overflow-x-hidden">
 <header class="flex items-center justify-between px-6 py-6 lg:px-40">
 <div class="flex items-center gap-3 text-primary">
 <div class="size-8 bg-primary rounded-lg flex items-center justify-center text-black">
 ${Icons.repeat(20, 'currentColor')}
 </div>
 <div class="text-black text-xl font-bold leading-tight tracking-tight">HabitFlow</div>
 </div>
 <a href="#/dashboard" class="text-black/60 hover:text-primary transition-colors text-sm font-semibold">Lewati</a>
 </header>
 <main class="flex flex-1 flex-col items-center justify-center px-6 lg:px-40 pb-12">
 <div class="flex flex-col max-w-[480px] w-full gap-8">
 <div class="flex flex-col gap-8 text-center">
 <div class="relative aspect-square w-full max-w-[320px] mx-auto bg-primary/10 rounded-full flex items-center justify-center overflow-hidden">
 <div class="w-full h-full p-8 flex flex-col justify-center items-center">
 <div class="w-full h-32 flex items-end gap-2 justify-center">
 <div class="w-6 bg-primary/20 h-12 rounded-t-lg"></div>
 <div class="w-6 bg-primary/40 h-20 rounded-t-lg"></div>
 <div class="w-6 bg-primary/60 h-16 rounded-t-lg"></div>
 <div class="w-6 bg-primary/80 h-24 rounded-t-lg"></div>
 <div class="w-6 bg-primary h-28 rounded-t-lg"></div>
 </div>
 <div class="mt-4 flex items-center gap-2 text-primary font-bold">
 ${Icons.flame(24, '#2ec2b3')}
 <span class="text-2xl">15 Hari Beruntun</span>
 </div>
 </div>
 </div>
 <div class="flex flex-col gap-3">
 <h1 class="text-2xl lg:text-3xl font-bold text-black">Lihat Konsistensimu</h1>
 <p class="text-black/60 text-base lg:text-lg leading-relaxed">Pantau kemajuan dan pertahankan ritme kebiasaanmu dengan visualisasi yang memotivasi.</p>
 </div>
 </div>
 <div class="flex items-center justify-center gap-3">
 <div class="size-2.5 rounded-full bg-white"></div>
 <div class="size-2.5 rounded-full bg-white"></div>
 <div class="w-8 h-2.5 rounded-full bg-primary"></div>
 </div>
 <div class="flex flex-col gap-4 pt-4">
 <a href="#/dashboard" class="flex w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl h-14 px-5 bg-primary text-black text-lg font-bold hover:opacity-90 transition-opacity shadow-[4px_4px_0_#000]">Mulai Sekarang</a>
 </div>
 </div>
 </main>
 <section class="hidden lg:flex px-40 py-12 border-t-2 border-black gap-8 justify-center">
 <div class="flex flex-1 flex-col gap-4 max-w-[280px] opacity-40">
 <div class="aspect-video bg-primary/10 rounded-lg flex items-center justify-center">${Icons.listChecks(40, '#2ec2b3')}</div>
 <div><p class="text-black text-sm font-bold">Tambahkan Kebiasaan</p><p class="text-black/60 text-xs">Mulai dari satu kebiasaan kecil.</p></div>
 </div>
 <div class="flex flex-1 flex-col gap-4 max-w-[280px] opacity-40">
 <div class="aspect-video bg-primary/10 rounded-lg flex items-center justify-center">${Icons.tapHand(40, '#2ec2b3')}</div>
 <div><p class="text-black text-sm font-bold">Satu Tap untuk Check-off</p><p class="text-black/60 text-xs">Selesaikan tugas harianmu dengan mudah.</p></div>
 </div>
 <div class="flex flex-1 flex-col gap-4 max-w-[280px]">
 <div class="aspect-video bg-primary/20 rounded-lg flex items-center justify-center border-2 border-primary">${Icons.chartLine(40, '#2ec2b3')}</div>
 <div><p class="text-black text-sm font-bold">Lihat Konsistensimu</p><p class="text-black/60 text-xs">Pantau kemajuan setiap harinya.</p></div>
 </div>
 </section>
 </div>`;
 }

 // ════════════════════════════════════════════════════════════════
 // PAGE: DASHBOARD (HARI INI) — REDESIGNED MOMENTUM HUD
 // ════════════════════════════════════════════════════════════════
 let dashboardHabits = [];
 let dashboardFilter = 'all';

 function getGreetingID() {
 const hour = new Date().getHours();
 if (hour >= 4 && hour < 11) return 'Selamat Pagi';
 if (hour >= 11 && hour < 15) return 'Selamat Siang';
 if (hour >= 15 && hour < 18) return 'Selamat Sore';
 return 'Selamat Malam';
 }

 async function renderDashboard() {
 const user = API.getUser();
 const greeting = getGreetingID();
 const headerHTML = `
 <div class="flex flex-col">
 <div class="flex items-center gap-2">
 <span class="inline-flex items-center justify-center w-2 h-2 rounded-full bg-secondary shadow-none animate-pulse"></span>
 <span class="text-[11px] font-bold text-secondary uppercase tracking-wider">Ritual Harian</span>
 </div>
 <h1 class="text-xl sm:text-2xl font-extrabold text-black tracking-tight mt-0.5">
 ${greeting}, ${escapeHtml(user?.name || 'User')}! <span class="material-symbols-outlined inline-block align-middle animate-bounce text-[1.1em] text-primary">waving_hand</span>
 </h1>
 <p class="text-xs text-black/60 font-medium flex items-center gap-1.5 mt-0.5" id="header-date-summary">
 <span class="material-symbols-outlined text-sm text-primary">calendar_today</span>
 <span>${formatDateID()}</span>
 </p>
 </div>
 <div class="flex items-center gap-2.5">
 <div id="header-streak-badge" class="hidden sm:flex items-center gap-1 bg-surface-container-high/80 px-3 py-1.5 rounded-full border-2 border-black shadow-none">
 <span class="material-symbols-outlined text-tertiary-container text-base animate-pulse">local_fire_department</span>
 <span class="text-xs text-tertiary-fixed font-bold"><span id="longest-streak-val">0</span> Hari</span>
 </div>
 <a href="#/habits/new" class="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border-2 border-black text-primary hover:bg-primary/20 text-xs font-bold transition-all shadow-none">
 <span class="material-symbols-outlined text-base">add</span> Habit
 </a>
 </div>`;

 const contentHTML = `
 <div id="progress-summary"><div class="skeleton h-36 w-full rounded-2xl"></div></div>
 <div id="dashboard-filter-section" class="pt-1"></div>
 <div id="habit-list" class="space-y-3 pb-24 md:pb-8">${skeleton(3)}</div>`;

 app().innerHTML = appShell('dashboard', headerHTML, contentHTML);

 try {
 const res = await API.getToday();
 dashboardHabits = res.data.habits || [];
 dashboardFilter = 'all';

 renderMomentumHUD();
 renderFilterTabs();
 renderFilteredHabits();
 } catch (err) {
 showLoadError($('#habit-list'), err.message || 'Gagal memuat kebiasaan hari ini.', renderDashboard);
 }
 }

 function renderMomentumHUD() {
 const total = dashboardHabits.length;
 const doneCount = dashboardHabits.filter(h => h.is_done_today).length;
 const remaining = Math.max(0, total - doneCount);
 const pct = total ? Math.round((doneCount / total) * 100) : 0;
 const maxStreak = dashboardHabits.reduce((m, h) => Math.max(m, h.current_streak || 0, h.longest_streak || 0), 0);
 const momentumScore = total ? Math.min(100, Math.round(pct * 0.7 + Math.min(30, maxStreak * 3))) : 0;

 const headerDateSummary = $('#header-date-summary');
 if (headerDateSummary) {
 headerDateSummary.innerHTML = `
 <span class="material-symbols-outlined text-sm text-primary">calendar_today</span>
 <span>${formatDateID()}</span>
 <span class="text-outline-variant">•</span>
 <span class="text-primary font-semibold">${doneCount} dari ${total} kebiasaan tuntas</span>`;
 }

 const streakValEl = $('#longest-streak-val');
 if (streakValEl) streakValEl.textContent = maxStreak;

 const summaryEl = $('#progress-summary');
 if (!summaryEl) return;

 if (total === 0) {
 summaryEl.innerHTML = `
 <div class="stitch-card p-6 text-center space-y-2">
 <div class="inline-flex size-12 rounded-xl bg-secondary/15 text-secondary items-center justify-center mb-1">
 <span class="material-symbols-outlined text-2xl">eco</span>
 </div>
 <h3 class="text-base font-bold text-black">Mulai Bangun Kebiasaanmu</h3>
 <p class="text-xs sm:text-sm text-black/60 max-w-sm mx-auto">
 Belum ada habit yang dijadwalkan hari ini. Buat habit pertamamu dan raih streak konsisten!
 </p>
 <div class="pt-2">
 <a href="#/habits/new" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary text-black font-bold text-xs shadow-none hover:brightness-110 transition-all">
 <span class="material-symbols-outlined text-base leading-none">add</span> Tambah Habit Sekarang
 </a>
 </div>
 </div>`;
 return;
 }

 const circumference = 251.32;
 const strokeOffset = circumference - (circumference * pct / 100);

 summaryEl.innerHTML = `
 <section class="relative w-full rounded-2xl md:rounded-3xl bg-white p-5 shadow-[4px_4px_0_#000] border-2 border-black overflow-hidden">
 <div class="absolute inset-x-0 top-0 h-px "></div>
 <div class="flex flex-col sm:flex-row items-center gap-5">
 <!-- Radial Progress Gauge (SVG) -->
 <div class="relative flex items-center justify-center shrink-0 w-24 h-24">
 <svg class="w-24 h-24 transform -rotate-90" viewBox="0 0 100 100">
 <circle class="text-surface-bright" cx="50" cy="50" fill="transparent" r="40" stroke="currentColor" stroke-width="8"></circle>
 <circle cx="50" cy="50" fill="transparent" r="40" stroke="#2ec2b3" stroke-dasharray="251.32" stroke-dashoffset="${strokeOffset}" stroke-linecap="round" stroke-width="8" class="progress-ring-fill transition-all duration-700"></circle>
 </svg>
 <div class="absolute flex flex-col items-center justify-center">
 <span class="progress-pct font-headline-sm text-lg sm:text-xl text-black font-extrabold leading-none tracking-tight">${pct}%</span>
 <span class="font-label-sm text-[10px] text-black/60 scale-90 uppercase tracking-wider mt-0.5">Selesai</span>
 </div>
 </div>
 <!-- Metrics Breakdown -->
 <div class="flex flex-col justify-center flex-1 min-w-0 w-full">
 <div class="flex items-center justify-between gap-1 mb-1.5">
 <span class="font-label-sm text-[11px] text-black/60 uppercase tracking-wider">Skor Momentum</span>
 <span class="font-label-lg text-sm text-secondary font-bold">${momentumScore}<span class="text-outline text-xs">/100</span></span>
 </div>
 <!-- Momentum Bar -->
 <div class="w-full bg-surface-bright h-1.5 rounded-full overflow-hidden mb-3">
 <div class="bg-primary h-full rounded-full transition-all duration-700" style="width: ${momentumScore}%;"></div>
 </div>
 <div class="grid grid-cols-2 gap-2 pt-0.5">
 <div class="flex flex-col bg-surface-container-lowest/60 border-2 border-black rounded-xl px-2.5 py-1.5 ">
 <span class="font-label-sm text-[11px] text-black/60">Streak Rekor</span>
 <div class="flex items-center gap-1 mt-0.5">
 <span class="material-symbols-outlined text-tertiary-container text-xs leading-none">local_fire_department</span>
 <span class="font-headline-sm text-base text-tertiary-fixed font-bold leading-none">${maxStreak}</span>
 <span class="font-label-sm text-[10px] text-outline leading-none">Hari</span>
 </div>
 </div>
 <div class="flex flex-col bg-surface-container-lowest/60 border-2 border-black rounded-xl px-2.5 py-1.5 ">
 <span class="font-label-sm text-[11px] text-black/60">Target Harian</span>
 <div class="flex items-center gap-1 mt-0.5">
 <span class="material-symbols-outlined text-primary text-xs leading-none">flag</span>
 <span class="font-headline-sm text-base text-primary font-bold leading-none">${total}</span>
 <span class="font-label-sm text-[10px] text-outline leading-none">Habit</span>
 </div>
 </div>
 </div>
 </div>
 </div>
 </section>`;
 }

 function renderFilterTabs() {
 const section = $('#dashboard-filter-section');
 if (!section) return;

 if (dashboardHabits.length === 0) {
 section.innerHTML = '';
 return;
 }

 const total = dashboardHabits.length;
 const doneCount = dashboardHabits.filter(h => h.is_done_today).length;
 const remaining = total - doneCount;

 section.innerHTML = `
 <section class="flex flex-col gap-2">
 <div class="flex items-center justify-between">
 <span class="text-base sm:text-lg text-black font-bold tracking-tight">Daftar Kebiasaan</span>
 <a href="#/habits" class="text-xs text-primary font-semibold cursor-pointer hover:underline flex items-center gap-1">
 Kelola Habit <span class="material-symbols-outlined text-sm">chevron_right</span>
 </a>
 </div>
 <div class="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar" id="statusFilters">
 <button type="button" class="filter-tab ${dashboardFilter === 'all' ? 'active' : ''} flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold transition-all shrink-0 min-h-[40px] cursor-pointer" data-filter="all">
 <span>Semua</span>
 <span class="flex items-center justify-center w-5 h-5 rounded-full bg-secondary text-on-secondary text-[11px] font-bold" id="cnt-all">${total}</span>
 </button>
 <button type="button" class="filter-tab ${dashboardFilter === 'pending' ? 'active' : ''} flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all shrink-0 min-h-[40px] cursor-pointer" data-filter="pending">
 <span>Belum Selesai</span>
 <span class="flex items-center justify-center w-5 h-5 rounded-full bg-surface-bright text-on-surface text-[11px] font-semibold" id="cnt-pending">${remaining}</span>
 </button>
 <button type="button" class="filter-tab ${dashboardFilter === 'done' ? 'active' : ''} flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all shrink-0 min-h-[40px] cursor-pointer" data-filter="done">
 <span>Selesai</span>
 <span class="flex items-center justify-center w-5 h-5 rounded-full bg-surface-bright text-on-surface text-[11px] font-semibold" id="cnt-done">${doneCount}</span>
 </button>
 </div>
 </section>`;

 $$('#statusFilters button').forEach(btn => {
 btn.onclick = () => {
 const filter = btn.dataset.filter;
 if (dashboardFilter === filter) return;
 dashboardFilter = filter;
 $$('#statusFilters button').forEach(b => b.classList.toggle('active', b === btn));
 renderFilteredHabits();
 };
 });
 }

 function renderFilteredHabits() {
 const list = $('#habit-list');
 if (!list) return;

 if (dashboardHabits.length === 0) {
 list.innerHTML = `
 <div class="stitch-card p-10 text-center space-y-3">
 <div class="inline-flex size-14 rounded-2xl bg-secondary/15 text-secondary items-center justify-center border-secondary/20">
 <span class="material-symbols-outlined text-3xl">eco</span>
 </div>
 <h3 class="text-base font-bold text-black">Belum Ada Habit Aktif</h3>
 <p class="text-xs sm:text-sm text-black/60 max-w-sm mx-auto">
 Mulai bangun rutinitas positifmu hari ini. Tambahkan kebiasaan pertamamu dalam hitungan detik!
 </p>
 <div class="pt-2">
 <a href="#/habits/new" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-primary text-black font-bold text-xs shadow-none hover:brightness-110 transition-all">
 <span class="material-symbols-outlined text-base leading-none">add</span> Tambah Habit Sekarang
 </a>
 </div>
 </div>`;
 return;
 }

 let filtered = dashboardHabits;
 if (dashboardFilter === 'pending') {
 filtered = dashboardHabits.filter(h => !h.is_done_today);
 } else if (dashboardFilter === 'done') {
 filtered = dashboardHabits.filter(h => h.is_done_today);
 }

 if (filtered.length === 0) {
 if (dashboardFilter === 'pending') {
 list.innerHTML = `
 <div class="celebration-hud p-8 rounded-2xl text-center space-y-2">
 <div class="inline-flex size-12 rounded-xl bg-primary/20 text-primary items-center justify-center">
 ${Icons.partyPopper(26, '#2ec2b3')}
 </div>
 <h3 class="text-base font-bold text-black">Semua Habit Selesai!</h3>
 <p class="text-xs text-black/70 max-w-xs mx-auto">
 Kamu telah menyelesaikan semua habit untuk hari ini. Pertahankan momentum hebat ini!
 </p>
 </div>`;
 } else if (dashboardFilter === 'done') {
 list.innerHTML = `
 <div class="stitch-card p-8 text-center space-y-2">
 <div class="inline-flex size-12 rounded-xl bg-surface-container-highest text-black/60 items-center justify-center">
 <span class="material-symbols-outlined text-2xl text-tertiary-container">local_fire_department</span>
 </div>
 <h3 class="text-sm font-bold text-black/80">Belum Ada Habit Selesai</h3>
 <p class="text-xs text-black/60 max-w-xs mx-auto">
 Check-in habit yang sudah kamu kerjakan hari ini untuk mempertahankan streak!
 </p>
 </div>`;
 }
 return;
 }

 list.innerHTML = filtered.map(h => habitCard(h)).join('');
 bindHabitCards();
 }

 function habitCard(h) {
 const done = h.is_done_today;
 const matIcon = getCategoryMaterialIcon(h.category);

 return `
 <article class="habit-item ${done ? 'completed' : 'pending'} group relative w-full rounded-2xl p-4 transition-all duration-300 flex items-center justify-between gap-3 overflow-hidden" data-id="${h.habit_id}" data-streak="${h.current_streak}" data-done="${done ? 'true' : 'false'}">
 <div class="absolute inset-0 pointer-events-none"></div>
 <div class="flex items-center gap-3.5 min-w-0">
 <!-- Interactive Tactile Check Button (Stitch Left-aligned) -->
 <button type="button" aria-label="${done ? 'Tandai belum selesai ' + escapeHtml(h.name) : 'Selesaikan ' + escapeHtml(h.name)}" class="check-btn habit-toggle-btn shrink-0 w-12 h-12 rounded-lg ${done ? 'bg-secondary text-on-secondary border-2 border-black shadow-[2px_2px_0_#000]' : 'bg-surface-container-highest hover:bg-primary-container/20 text-primary-container border-2 border-black shadow-[2px_2px_0_#000]'} flex items-center justify-center transition-all duration-200 active:scale-90 tap-target cursor-pointer" data-habit-id="${h.habit_id}" data-done="${done ? 'true' : 'false'}" tabindex="0">
 <span class="material-symbols-outlined ${done ? 'text-2xl font-bold' : 'text-xl opacity-80 group-hover:opacity-100'}">${done ? 'check' : 'circle'}</span>
 </button>
 <div class="flex flex-col min-w-0">
 <div class="flex items-center gap-2">
 <span class="font-label-sm text-[10px] sm:text-xs px-2 py-0.5 rounded-full bg-primary-container/15 text-primary font-medium tracking-wide">
 ${categoryLabel(h.category)}
 </span>
 <span class="flex items-center gap-0.5 text-tertiary-fixed font-label-sm text-[10px] sm:text-xs font-bold bg-tertiary-container/20 px-1.5 py-0.5 rounded-md text-[#b2410a]">
 <span class="material-symbols-outlined text-xs leading-none">local_fire_department</span>
 <span class="streak-count">${h.current_streak}</span> Hari
 </span>
 </div>
 <h2 class="habit-name font-headline-sm text-sm sm:text-base font-bold truncate mt-1 ${done ? 'text-on-surface/60 line-through' : 'text-on-surface'}">${escapeHtml(h.name)}</h2>
 <div class="flex items-center gap-1.5 mt-0.5 text-on-surface-variant text-xs">
 <span class="material-symbols-outlined text-sm text-secondary">${matIcon}</span>
 <span>${h.notify_time ? h.notify_time + ' WIB' : 'Setiap Hari'}</span>
 <span class="text-outline-variant">•</span>
 <span class="${done ? 'text-secondary font-semibold' : 'text-on-surface-variant'}">${done ? 'Selesai' : 'Belum Selesai'}</span>
 </div>
 </div>
 </div>
 <div class="shrink-0 flex items-center">
 <a href="#/habits/${h.habit_id}/edit" aria-label="Edit Kebiasaan" class="w-11 h-11 rounded-full flex items-center justify-center text-outline hover:text-on-surface hover:bg-surface-bright/40 transition-colors">
 <span class="material-symbols-outlined text-xl">more_vert</span>
 </a>
 </div>
 </article>`;
 }

 function updateProgressSummary(change) {
 const total = dashboardHabits.length;
 if (total === 0) return;
 const doneCount = dashboardHabits.filter(h => h.is_done_today).length;
 const remaining = Math.max(0, total - doneCount);
 const pct = total ? Math.round((doneCount / total) * 100) : 0;
 const maxStreak = dashboardHabits.reduce((m, h) => Math.max(m, h.current_streak || 0, h.longest_streak || 0), 0);
 const momentumScore = total ? Math.min(100, Math.round(pct * 0.7 + Math.min(30, maxStreak * 3))) : 0;

 const pctEl = $('.progress-pct');
 if (pctEl) pctEl.textContent = pct + '%';

 const ringEl = $('.progress-ring-fill');
 if (ringEl) {
 const circumference = 251.32;
 const strokeOffset = circumference - (circumference * pct / 100);
 ringEl.setAttribute('stroke-dashoffset', strokeOffset);
 }

 const headerDateSummary = $('#header-date-summary');
 if (headerDateSummary) {
 headerDateSummary.innerHTML = `
 <span class="material-symbols-outlined text-sm text-primary">calendar_today</span>
 <span>${formatDateID()}</span>
 <span class="text-outline-variant">•</span>
 <span class="text-primary font-semibold">${doneCount} dari ${total} kebiasaan tuntas</span>`;
 }

 const streakValEl = $('#longest-streak-val');
 if (streakValEl) streakValEl.textContent = maxStreak;

 const cntAll = $('#cnt-all');
 const cntPending = $('#cnt-pending');
 const cntDone = $('#cnt-done');
 if (cntAll) cntAll.textContent = total;
 if (cntPending) cntPending.textContent = remaining;
 if (cntDone) cntDone.textContent = doneCount;
 }

 // ── SVG icons for daily summary ──
 const trendUpSVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>';
 const trendDownSVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
 const trendSameSVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/></svg>';
 const flameSVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>';
 const compareSVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M8 3H3v5"/><path d="M12 22V8"/><path d="m21 3-9 9"/><path d="M3 3l9 9"/></svg>';

 function bindHabitCards() {
 $$('.check-btn').forEach(btn => {
 btn.onclick = async () => {
 if (btn.dataset.busy === '1') return;
 btn.dataset.busy = '1';
 const id = btn.dataset.habitId;
 const wasDone = btn.dataset.done === 'true';
 const card = btn.closest('.habit-item, .habit-card');
 const habitObj = dashboardHabits.find(x => String(x.habit_id) === String(id));

 if (wasDone) {
 // ── UNDO ──
 if (!(await confirmDialog({ title: 'Batalkan Check-in', message: 'Batalkan checkin hari ini? Streak hari ini akan dihitung ulang.', confirmLabel: 'Batalkan', destructive: false }))) { btn.dataset.busy = '0'; return; }
 const prevStreak = parseInt(card?.dataset.streak || '0', 10);

 // Optimistic UI
 btn.dataset.done = 'false';
 btn.className = 'check-btn habit-toggle-btn shrink-0 w-12 h-12 rounded-lg bg-surface-container-highest hover:bg-primary-container/20 text-primary-container border-2 border-black shadow-[2px_2px_0_#000] flex items-center justify-center transition-all duration-200 active:scale-90 tap-target cursor-pointer';
 btn.innerHTML = '<span class="material-symbols-outlined text-xl opacity-80 group-hover:opacity-100">circle</span>';
 if (card) {
 card.classList.remove('completed');
 card.classList.add('pending');
 card.dataset.done = 'false';
 const nm = card.querySelector('.habit-name');
 if (nm) {
 nm.classList.remove('line-through', 'text-on-surface/60');
 nm.classList.add('text-on-surface');
 }
 const statusLabels = card.querySelectorAll('span');
 statusLabels.forEach(s => {
 if (s.textContent.trim() === 'Selesai') {
 s.textContent = 'Belum Selesai';
 s.className = 'text-on-surface-variant';
 }
 });
 }
 if (habitObj) habitObj.is_done_today = false;
 updateProgressSummary(-1);

 try {
 await API.undoCheckin(id);
 toast('Checkin dibatalkan', 'info');
 try {
 const res = await API.getToday();
 const refreshed = (res.data.habits || []).find(x => String(x.habit_id) === String(id));
 if (refreshed) {
 if (habitObj) {
 habitObj.current_streak = refreshed.current_streak;
 habitObj.is_done_today = refreshed.is_done_today;
 }
 if (card) {
 card.dataset.streak = refreshed.current_streak;
 const sc = card.querySelector('.streak-count');
 if (sc) sc.textContent = refreshed.current_streak;
 }
 }
 } catch (_) {}
 } catch (err) {
 // Rollback
 toast(err.message, 'error');
 btn.dataset.done = 'true';
 btn.className = 'check-btn habit-toggle-btn shrink-0 w-12 h-12 rounded-lg bg-secondary text-on-secondary border-2 border-black shadow-[2px_2px_0_#000] flex items-center justify-center transition-all duration-200 active:scale-90 tap-target cursor-pointer';
 btn.innerHTML = '<span class="material-symbols-outlined text-2xl font-bold">check</span>';
 if (card) {
 card.classList.remove('pending');
 card.classList.add('completed');
 card.dataset.done = 'true';
 const nm = card.querySelector('.habit-name');
 if (nm) {
 nm.classList.add('line-through', 'text-on-surface/60');
 nm.classList.remove('text-on-surface');
 }
 card.dataset.streak = prevStreak;
 const sc = card.querySelector('.streak-count');
 if (sc) sc.textContent = prevStreak;
 }
 if (habitObj) habitObj.is_done_today = true;
 updateProgressSummary(1);
 }
 btn.dataset.busy = '0';
 } else {
 // ── CHECK-OFF ──
 const prevStreak = parseInt(card?.dataset.streak || '0', 10);

 // Optimistic UI
 btn.dataset.done = 'true';
 btn.className = 'check-btn habit-toggle-btn shrink-0 w-12 h-12 rounded-lg bg-secondary text-on-secondary border-2 border-black shadow-[2px_2px_0_#000] flex items-center justify-center transition-all duration-200 active:scale-90 tap-target cursor-pointer check-pop';
 btn.innerHTML = '<span class="material-symbols-outlined text-2xl font-bold">check</span>';
 if (card) {
 card.classList.remove('pending');
 card.classList.add('completed');
 card.dataset.done = 'true';
 const nm = card.querySelector('.habit-name');
 if (nm) {
 nm.classList.add('line-through', 'text-on-surface/60');
 nm.classList.remove('text-on-surface');
 }
 const statusLabels = card.querySelectorAll('span');
 statusLabels.forEach(s => {
 if (s.textContent.trim() === 'Belum Selesai') {
 s.textContent = 'Selesai';
 s.className = 'text-secondary font-semibold';
 }
 });

 const newStreak = prevStreak + 1;
 card.dataset.streak = newStreak;
 const sc = card.querySelector('.streak-count');
 if (sc) sc.textContent = newStreak;
 }
 if (habitObj) {
 habitObj.is_done_today = true;
 habitObj.current_streak = prevStreak + 1;
 }
 updateProgressSummary(1);

 try {
 const res = await API.checkin(id);
 const xpEarned = res?.data?.xp_earned ?? 10;
 toast(`Habit berhasil dicheckin! +${xpEarned} XP`);
 if (res.data) {
 if (habitObj) habitObj.current_streak = res.data.current_streak;
 if (card) {
 card.dataset.streak = res.data.current_streak;
 const sc = card.querySelector('.streak-count');
 if (sc) sc.textContent = res.data.current_streak;
 }
 }
 } catch (err) {
 // Rollback
 toast(err.message, 'error');
 btn.dataset.done = 'false';
 btn.className = 'check-btn habit-toggle-btn shrink-0 w-12 h-12 rounded-lg bg-surface-container-highest hover:bg-primary-container/20 text-primary-container border-2 border-black shadow-[2px_2px_0_#000] flex items-center justify-center transition-all duration-200 active:scale-90 tap-target cursor-pointer';
 btn.innerHTML = '<span class="material-symbols-outlined text-xl opacity-80 group-hover:opacity-100">circle</span>';
 if (card) {
 card.classList.remove('completed');
 card.classList.add('pending');
 card.dataset.done = 'false';
 const nm = card.querySelector('.habit-name');
 if (nm) {
 nm.classList.remove('line-through', 'text-on-surface/60');
 nm.classList.add('text-on-surface');
 }
 card.dataset.streak = prevStreak;
 const sc = card.querySelector('.streak-count');
 if (sc) sc.textContent = prevStreak;
 }
 if (habitObj) {
 habitObj.is_done_today = false;
 habitObj.current_streak = prevStreak;
 }
 updateProgressSummary(-1);
 }
 btn.dataset.busy = '0';
 }
 };
 });

 $$('.habit-item, .habit-card').forEach(card => {
 card.addEventListener('dblclick', () => {
 location.hash = '#/habits/' + card.dataset.id + '/edit';
 });
 });
 }

 // ════════════════════════════════════════════════════════════════
 // PAGE: HABIT LIST (KEBIASAAN SAYA) - STITCH BIOLUMINESCENT
 // ════════════════════════════════════════════════════════════════
 async function renderHabits() {
 const headerHTML = `
 <div class="flex items-center justify-between w-full">
 <div>
 <h1 class="text-xl sm:text-2xl font-extrabold text-black tracking-tight">Kebiasaan Saya</h1>
 <p class="text-xs text-black/60 mt-0.5">Kelola target, frekuensi, dan konsistensi harian</p>
 </div>
 <div class="flex items-center gap-2">
 <div class="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-high border-2 border-black shadow-none">
 <span class="material-symbols-outlined text-secondary text-base">eco</span>
 <span class="text-xs font-bold text-secondary" id="total-routines-badge">0 Rutinitas</span>
 </div>
 <a href="#/habits/new" class="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-black font-bold text-xs shadow-none hover:brightness-110 transition-all">
 <span class="material-symbols-outlined text-base leading-none">add</span> Tambah Habit
 </a>
 </div>
 </div>`;

 const contentHTML = `
 <div class="max-w-5xl mx-auto space-y-4">
 <!-- Search Input Component -->
 <div class="relative w-full">
 <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-outline">
 <span class="material-symbols-outlined text-xl">search</span>
 </div>
 <input class="w-full h-11 pl-11 pr-10 rounded-full bg-surface-container-low text-on-surface placeholder:text-outline text-xs sm:text-sm shadow-[4px_4px_0_#000] border-2 border-black focus:bg-surface-container focus:shadow-[4px_4px_0_#000] transition-all duration-300" id="habit-search-input" placeholder="Cari kebiasaan, kategori, atau frekuensi..." type="search" />
 <button aria-label="Bersihkan pencarian" class="absolute inset-y-0 right-0 pr-3 flex items-center text-outline hover:text-on-surface hidden transition-colors" id="clear-search-btn">
 <span class="material-symbols-outlined text-lg">cancel</span>
 </button>
 </div>

 <!-- Category Filter Horizontal Scroll -->
 <div class="flex items-center gap-2 overflow-x-auto hide-scrollbar py-1" id="category-filters-container">
 <!-- Populated dynamically -->
 </div>

 <!-- Segmented Control (Aktif vs Diarsipkan) -->
 <div class="flex items-center bg-surface-container-lowest border-2 border-black rounded-full p-1 relative max-w-xs sm:max-w-sm">
 <button type="button" class="flex-1 min-h-11 rounded-full flex items-center justify-center gap-1.5 text-xs font-bold text-primary bg-surface-container-high shadow-none transition-all duration-300 cursor-pointer" id="tab-active">
 <span class="material-symbols-outlined text-base leading-none">task_alt</span>
 <span>Aktif (<span id="badge-active">0</span>)</span>
 </button>
 <button type="button" class="flex-1 min-h-11 rounded-full flex items-center justify-center gap-1.5 text-xs font-semibold text-outline hover:text-on-surface-variant transition-all duration-300 cursor-pointer" id="tab-archived">
 <span class="material-symbols-outlined text-base leading-none">archive</span>
 <span>Diarsipkan (<span id="badge-archived">0</span>)</span>
 </button>
 </div>

 <!-- Habits Cards Grid / Stream -->
 <div id="habits-grid" class="grid grid-cols-1 md:grid-cols-2 gap-4">
 ${skeleton(4)}
 </div>
 </div>`;

 app().innerHTML = appShell('habits', headerHTML, contentHTML);

 let allHabits = [];
 let currentStatus = 'active'; // 'active' or 'archived'
 let currentCategory = 'all';

 async function fetchAndRenderHabits() {
 try {
 const res = await API.getHabits();
 allHabits = res.data || [];
 updateFilterCounters();
 renderCategoryFilters();
 renderHabitCards();
 } catch (err) {
 showLoadError($('#habits-grid'), err.message || 'Gagal memuat daftar kebiasaan.', renderHabits);
 }
 }

 function updateFilterCounters() {
 const activeCount = allHabits.filter(h => h.is_active).length;
 const archivedCount = allHabits.filter(h => !h.is_active).length;
 const totalCount = allHabits.length;

 const totalBadge = $('#total-routines-badge');
 if (totalBadge) totalBadge.textContent = `${totalCount} Rutinitas`;

 const bAct = $('#badge-active');
 if (bAct) bAct.textContent = activeCount;

 const bArc = $('#badge-archived');
 if (bArc) bArc.textContent = archivedCount;
 }

 function renderCategoryFilters() {
 const container = $('#category-filters-container');
 if (!container) return;

 const cats = ['all'];
 allHabits.forEach(h => {
 if (h.category && !cats.includes(h.category)) cats.push(h.category);
 });

 container.innerHTML = cats.map(cat => {
 const isAll = cat === 'all';
 const label = isAll ? 'Semua' : categoryLabel(cat);
 const count = isAll ? allHabits.length : allHabits.filter(h => h.category === cat).length;
 const isActive = currentCategory === cat;

 return `
 <button type="button" class="filter-tab whitespace-nowrap min-h-11 px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer shrink-0 ${isActive ? 'active' : ''}" data-cat="${cat}">
 <span>${label}</span>
 <span class="text-[10px] px-1.5 py-0.2 rounded-full ${isActive ? 'bg-secondary text-on-secondary font-bold' : 'bg-surface-bright text-black/60'}">${count}</span>
 </button>`;
 }).join('');

 $$('#category-filters-container button').forEach(btn => {
 btn.onclick = () => {
 currentCategory = btn.dataset.cat;
 $$('#category-filters-container button').forEach(b => b.classList.toggle('active', b === btn));
 renderHabitCards();
 };
 });
 }

 function renderHabitCards() {
 const grid = $('#habits-grid');
 if (!grid) return;

 const q = ($('#habit-search-input')?.value || '').toLowerCase().trim();
 let filtered = allHabits;

 // Status filter
 if (currentStatus === 'active') filtered = filtered.filter(h => h.is_active);
 else if (currentStatus === 'archived') filtered = filtered.filter(h => !h.is_active);

 // Category filter
 if (currentCategory !== 'all') filtered = filtered.filter(h => h.category === currentCategory);

 // Search query
 if (q) {
 filtered = filtered.filter(h =>
 h.name.toLowerCase().includes(q) ||
 (h.category && categoryLabel(h.category).toLowerCase().includes(q))
 );
 }

 if (filtered.length === 0) {
 grid.innerHTML = `
 <div class="col-span-full stitch-card p-10 text-center flex flex-col items-center justify-center">
 <div class="size-16 rounded-2xl bg-primary/20 border-2 border-black flex items-center justify-center text-primary mb-4 shadow-none">
 <span class="material-symbols-outlined text-3xl">checklist</span>
 </div>
 <h3 class="text-base font-bold text-black mb-1">${q ? 'Tidak ada hasil pencarian' : (currentStatus === 'active' ? 'Belum Ada Kebiasaan Aktif' : 'Belum Ada Kebiasaan Diarsipkan')}</h3>
 <p class="text-xs text-black/60 max-w-sm mb-5">${q ? `Tidak ditemukan kebiasaan dengan kata kunci "${escapeHtml(q)}"` : 'Mulai bangun momentum hidupmu dengan menambahkan kebiasaan baru.'}</p>
 ${!q ? `<a href="#/habits/new" class="btn-cyan-glow px-5 py-2.5 text-xs font-bold gap-2 tap-target"><span class="material-symbols-outlined text-base">add</span> Buat Kebiasaan Sekarang</a>` : ''}
 </div>`;
 return;
 }

 grid.innerHTML = filtered.map(h => {
 const matIcon = getCategoryMaterialIcon(h.category);
 const longest = h.longest_streak || 0;
 return `
 <article class="habit-card group relative bg-surface-container/90 rounded-2xl p-4 transition-all duration-300 shadow-[4px_4px_0_#000] hover:shadow-[6px_6px_0_#000] border-2 border-black flex flex-col justify-between gap-3" data-id="${h.id}">
 <!-- Top: Icon, Title, Category & Toggle Switch -->
 <div class="flex items-start justify-between gap-3">
 <div class="flex items-center gap-3 min-w-0">
 <div class="w-10 h-10 rounded-full flex items-center justify-center bg-secondary-container/20 border-2 border-black text-secondary-fixed shrink-0">
 <span class="material-symbols-outlined text-2xl">${matIcon}</span>
 </div>
 <div class="min-w-0">
 <h3 class="font-headline-sm text-sm sm:text-base text-on-surface font-bold tracking-tight truncate group-hover:text-primary transition-colors">${escapeHtml(h.name)}</h3>
 <div class="flex items-center gap-2 mt-0.5">
 <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary-container/15 border-2 border-black text-primary tracking-wide uppercase">${categoryLabel(h.category)}</span>
 <span class="text-xs text-on-surface-variant flex items-center gap-1">
 <span class="material-symbols-outlined text-xs text-outline">schedule</span> ${h.notify_time ? h.notify_time + ' WIB' : 'Setiap Hari'}
 </span>
 </div>
 </div>
 </div>
 <!-- Switch Button for Active/Archive Toggle with status label -->
 <div class="flex items-center gap-2 shrink-0">
 <span class="text-xs font-bold ${h.is_active ? 'text-on-surface' : 'text-on-surface-variant'}">${h.is_active ? 'Aktif' : 'Diarsipkan'}</span>
 <button type="button" aria-checked="${h.is_active ? 'true' : 'false'}" aria-label="Status kebiasaan ${escapeHtml(h.name)}" class="habit-toggle-status relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full p-0.5 ${h.is_active ? 'bg-secondary border-2 border-black' : 'bg-surface-container-highest border-2 border-black'} transition-all duration-200" role="switch" data-id="${h.id}">
 <span class="toggle-thumb pointer-events-none inline-block h-5 w-5 transform ${h.is_active ? 'translate-x-5' : 'translate-x-0'} rounded-full bg-white border-2 border-black shadow-sm transition-transform duration-200"></span>
 </button>
 </div>
 </div>

 <!-- Milestone & Streak Details -->
 <div class="pt-2.5 pb-1 bg-surface-container-low/60 rounded-xl px-3 flex items-center justify-between border-2 border-black">
 <div class="flex items-center gap-1.5 text-xs text-secondary font-semibold">
 <span class="material-symbols-outlined text-sm text-secondary">military_tech</span>
 <span>${h.is_active ? 'Jadwal Aktif' : 'Kebiasaan Diarsipkan'}</span>
 </div>
 <div class="flex items-center gap-1 bg-[#ffe8d6] border-2 border-black px-2 py-0.5 rounded-full">
 <span class="material-symbols-outlined text-tertiary-container text-xs">local_fire_department</span>
 <span class="text-xs text-[#b2410a] font-bold">${longest} Hari Rekor</span>
 </div>
 </div>

 <!-- Action Row -->
 <div class="flex items-center justify-between pt-1 border-t-2 border-black mt-auto">
 <div class="text-[11px] text-outline flex items-center gap-1">
 <span class="material-symbols-outlined text-xs">repeat</span>
 <span>Frekuensi Harian</span>
 </div>
 <div class="flex items-center gap-1">
 <a href="#/habits/${h.id}/edit" class="w-11 h-11 rounded-full flex items-center justify-center text-outline hover:text-primary hover:bg-surface-bright/40 transition-colors" title="Edit Kebiasaan">
 <span class="material-symbols-outlined text-lg">edit</span>
 </a>
 <button type="button" data-id="${h.id}" data-name="${escapeHtml(h.name)}" class="btn-delete-habit w-11 h-11 rounded-full flex items-center justify-center text-outline hover:text-red-600 hover:bg-[#ffe5e5] transition-colors cursor-pointer" title="Hapus Kebiasaan">
 <span class="material-symbols-outlined text-lg">delete</span>
 </button>
 </div>
 </div>
 </article>`;
 }).join('');

 // Bind toggle status switches
 $$('.habit-toggle-status').forEach(btn => {
 btn.onclick = async (e) => {
 e.stopPropagation();
 const habitId = btn.dataset.id;
 const habit = allHabits.find(h => String(h.id) === String(habitId));
 if (!habit) return;

 const newActive = !habit.is_active;
 try {
 await API.updateHabit(habitId, {
 name: habit.name,
 category: habit.category,
 notify_time: habit.notify_time,
 is_active: newActive,
 });
 habit.is_active = newActive;
 if (newActive) {
 toast('Kebiasaan diaktifkan', 'info');
 } else {
 // Archiving is reversible, so offer undo instead of a confirmation step.
 toast('Kebiasaan diarsipkan', 'info', {
 actionLabel: 'Urungkan',
 onAction: async () => {
 try {
 await API.updateHabit(habitId, {
 name: habit.name,
 category: habit.category,
 notify_time: habit.notify_time,
 is_active: true,
 });
 habit.is_active = true;
 updateFilterCounters();
 renderHabitCards();
 toast('Kebiasaan diaktifkan kembali');
 } catch (err) { toast(err.message, 'error'); }
 }
 });
 }
 updateFilterCounters();
 renderHabitCards();
 } catch (err) {
 toast(err.message, 'error');
 }
 };
 });

 // Bind delete buttons
 $$('.btn-delete-habit').forEach(btn => {
 btn.onclick = async (e) => {
 e.stopPropagation();
 const habitId = btn.dataset.id;
 const habitName = btn.dataset.name;
 if (!(await confirmDialog({ title: 'Hapus Kebiasaan', message: `Hapus kebiasaan "${habitName}"? Data histori dan streak akan terhapus permanen.`, confirmLabel: 'Hapus' }))) return;
 try {
 await API.deleteHabit(habitId);
 toast('Kebiasaan berhasil dihapus', 'success');
 allHabits = allHabits.filter(h => String(h.id) !== String(habitId));
 updateFilterCounters();
 renderCategoryFilters();
 renderHabitCards();
 } catch (err) {
 toast(err.message, 'error');
 }
 };
 });
 }

 await fetchAndRenderHabits();

 // Segmented tab switching (Aktif vs Diarsipkan)
 const tabActive = $('#tab-active');
 const tabArchived = $('#tab-archived');

 if (tabActive && tabArchived) {
 tabActive.onclick = () => {
 if (currentStatus === 'active') return;
 currentStatus = 'active';
 tabActive.className = 'flex-1 min-h-11 rounded-full flex items-center justify-center gap-1.5 text-xs font-bold text-primary bg-surface-container-high shadow-none transition-all duration-300 cursor-pointer';
 tabArchived.className = 'flex-1 min-h-11 rounded-full flex items-center justify-center gap-1.5 text-xs font-semibold text-outline hover:text-on-surface-variant transition-all duration-300 cursor-pointer';
 renderHabitCards();
 };

 tabArchived.onclick = () => {
 if (currentStatus === 'archived') return;
 currentStatus = 'archived';
 tabArchived.className = 'flex-1 min-h-11 rounded-full flex items-center justify-center gap-1.5 text-xs font-bold text-primary bg-surface-container-high shadow-none transition-all duration-300 cursor-pointer';
 tabActive.className = 'flex-1 min-h-11 rounded-full flex items-center justify-center gap-1.5 text-xs font-semibold text-outline hover:text-on-surface-variant transition-all duration-300 cursor-pointer';
 renderHabitCards();
 };
 }

 // Search and Clear bindings
 const searchInput = $('#habit-search-input');
 const clearSearchBtn = $('#clear-search-btn');

 if (searchInput) {
 searchInput.oninput = () => {
 if (clearSearchBtn) {
 clearSearchBtn.classList.toggle('hidden', !searchInput.value);
 }
 renderHabitCards();
 };
 }

 if (clearSearchBtn) {
 clearSearchBtn.onclick = () => {
 if (searchInput) searchInput.value = '';
 clearSearchBtn.classList.add('hidden');
 renderHabitCards();
 };
 }
 }

 // ════════════════════════════════════════════════════════════════
 // PAGE: HABIT FORM (ADD / EDIT) - Stitch Bioluminescent Obsidian
 // ════════════════════════════════════════════════════════════════
 async function renderHabitForm(editId) {
 let habit = null;
 if (editId) {
 try {
 const res = await API.getHabit(editId);
 habit = res.data;
 } catch {
 toast('Habit tidak ditemukan', 'error');
 location.hash = '#/habits';
 return;
 }
 }

 const categories = [
 { id: 'fitness', label: 'Kebugaran', icon: 'fitness_center' },
 { id: 'health', label: 'Kesehatan', icon: 'favorite' },
 { id: 'mindfulness', label: 'Mindfulness', icon: 'self_improvement' },
 { id: 'productivity', label: 'Produktivitas', icon: 'bolt' },
 { id: 'learning', label: 'Belajar', icon: 'school' },
 { id: 'finance', label: 'Keuangan', icon: 'account_balance_wallet' },
 { id: 'social', label: 'Sosial', icon: 'group' },
 { id: 'general', label: 'Umum', icon: 'auto_awesome' }
 ];

 const initialCategory = habit?.category || 'fitness';
 const initialNotify = habit?.notify_time || '';
 const initialName = habit?.name || '';

 const headerHTML = `
 <div class="flex items-center justify-between w-full">
 <div class="flex items-center gap-3">
 <a href="#/habits" class="w-11 h-11 rounded-full bg-surface-container-high border-2 border-black flex items-center justify-center text-on-surface-variant hover:text-primary transition-colors cursor-pointer" aria-label="Kembali">
 <span class="material-symbols-outlined text-xl">arrow_back_ios_new</span>
 </a>
 <div>
 <h1 class="font-headline-sm text-headline-sm text-black leading-tight">${habit ? 'Edit Kebiasaan' : 'Tambah Kebiasaan Baru'}</h1>
 <p class="font-body-sm text-body-sm text-on-surface-variant">${habit ? 'Perbarui target dan pengingat kebiasaan' : 'Bangun rutinitas positif & pantau konsistensi'}</p>
 </div>
 </div>
 <span class="material-symbols-outlined text-secondary text-2xl select-none">auto_awesome</span>
 </div>`;

 const contentHTML = `
 <div class="max-w-xl mx-auto pb-10">
 <div class="rounded-2xl sm:rounded-3xl bg-surface-container/90 border-2 border-black shadow-[4px_4px_0_#000] p-5 sm:p-7 relative overflow-hidden">
 <!-- Ambient Glow Halos -->

 <form id="habit-form" class="flex flex-col gap-5 relative z-10" novalidate>
 <input type="hidden" id="f-category" value="${initialCategory}" />
 <input type="hidden" id="f-notify" value="${initialNotify}" />

 <!-- 1. Habit Name Input -->
 <div class="flex flex-col gap-1.5">
 <label class="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider" for="f-name">
 Nama Kebiasaan
 </label>
 <div class="relative flex items-center">
 <span class="absolute left-3.5 text-primary material-symbols-outlined text-xl pointer-events-none">directions_walk</span>
 <input class="w-full h-touch-min pl-11 pr-11 bg-surface-container-lowest text-on-surface font-label-lg text-label-lg rounded-full border-2 border-black focus:shadow-[4px_4px_0_#000] transition-all placeholder:text-outline"
 id="f-name" type="text" value="${escapeHtml(initialName)}" placeholder="Contoh: Jalan Santai 5.000 Langkah" required maxlength="100" />
 <button type="button" id="btn-clear-name" aria-label="Hapus teks" class="absolute right-3.5 text-outline hover:text-on-surface transition-colors ${initialName ? '' : 'hidden'}">
 <span class="material-symbols-outlined text-lg">cancel</span>
 </button>
 </div>
 <p class="text-[11px] text-on-surface-variant/80">Buat spesifik dan mudah dimulai setiap hari.</p>
 ${fieldErrorSlot('f-name')}
 </div>

 <!-- 2. Category Pills Selector -->
 <div class="flex flex-col gap-2">
 <div class="flex items-center justify-between">
 <span class="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Pilih Kategori</span>
 <span class="font-label-sm text-label-sm text-secondary">8 Tersedia</span>
 </div>
 <div class="flex items-center gap-2 overflow-x-auto hide-scrollbar pb-1.5 pt-0.5 -mx-1 px-1" id="category-pills-list">
 ${categories.map(c => {
 const isSel = c.id === initialCategory;
 return `
 <button type="button" data-category="${c.id}" class="cat-pill shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full font-label-md text-label-md transition-all duration-200 cursor-pointer ${
 isSel
 ? 'bg-primary text-[#00201d] border-2 border-black font-bold scale-[1.02]'
 : 'bg-surface-container-high text-on-surface-variant hover:text-on-surface border-2 border-black'
 }">
 <span class="material-symbols-outlined text-base">${c.icon}</span>
 <span>${c.label}</span>
 </button>`;
 }).join('')}
 </div>
 </div>

 <!-- 3. Reminder Time & Presets -->
 <div class="flex flex-col gap-2">
 <div class="flex items-center justify-between">
 <span class="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Jam Pengingat (WIB)</span>
 <span class="font-label-sm text-label-sm text-primary" id="time-badge-text">${initialNotify ? initialNotify + ' WIB' : 'Fleksibel'}</span>
 </div>

 <!-- Quick Time Preset Pills -->
 <div class="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
 <button type="button" data-time="" class="time-preset-btn py-2 px-1 rounded-xl text-xs font-semibold text-center transition-all ${!initialNotify ? 'bg-primary-container/25 text-primary border-2 border-black shadow-none' : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface border-2 border-black'}">
 Fleksibel
 </button>
 <button type="button" data-time="06:00" class="time-preset-btn py-2 px-1 rounded-xl text-xs font-semibold text-center transition-all ${initialNotify === '06:00' ? 'bg-primary-container/25 text-primary border-2 border-black shadow-none' : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface border-2 border-black'}">
 06:00
 </button>
 <button type="button" data-time="08:00" class="time-preset-btn py-2 px-1 rounded-xl text-xs font-semibold text-center transition-all ${initialNotify === '08:00' ? 'bg-primary-container/25 text-primary border-2 border-black shadow-none' : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface border-2 border-black'}">
 08:00
 </button>
 <button type="button" data-time="12:00" class="time-preset-btn py-2 px-1 rounded-xl text-xs font-semibold text-center transition-all ${initialNotify === '12:00' ? 'bg-primary-container/25 text-primary border-2 border-black shadow-none' : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface border-2 border-black'}">
 12:00
 </button>
 <button type="button" data-time="17:00" class="time-preset-btn py-2 px-1 rounded-xl text-xs font-semibold text-center transition-all ${initialNotify === '17:00' ? 'bg-primary-container/25 text-primary border-2 border-black shadow-none' : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface border-2 border-black'}">
 17:00
 </button>
 <button type="button" data-time="21:00" class="time-preset-btn py-2 px-1 rounded-xl text-xs font-semibold text-center transition-all ${initialNotify === '21:00' ? 'bg-primary-container/25 text-primary border-2 border-black shadow-none' : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface border-2 border-black'}">
 21:00
 </button>
 </div>

 <!-- Custom time input toggle -->
 <div class="flex items-center gap-2 mt-1">
 <span class="material-symbols-outlined text-outline text-base">alarm</span>
 <input type="time" id="f-custom-time-input" aria-label="Atur jam pengingat khusus" value="${initialNotify}" class="h-9 px-3 rounded-xl bg-surface-container-lowest text-xs text-on-surface border-2 border-black transition-all cursor-pointer" />
 <span class="text-[11px] text-outline">Atur jam custom jika dibutuhkan</span>
 </div>
 </div>

 <!-- 4. Target Frequency Selector -->
 <div class="flex flex-col gap-1.5">
 <span class="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Frekuensi Target</span>
 <div class="grid grid-cols-3 gap-1.5 bg-surface-container-lowest p-1 rounded-full border-2 border-black">
 <button type="button" class="freq-btn py-2 rounded-full bg-primary text-[#00201d] border-2 border-black font-label-md text-label-md font-bold text-center transition-all cursor-pointer">
 Setiap Hari
 </button>
 <button type="button" class="freq-btn py-2 rounded-full text-on-surface-variant hover:text-on-surface font-label-md text-label-md text-center transition-all cursor-pointer">
 Hari Kerja
 </button>
 <button type="button" class="freq-btn py-2 rounded-full text-on-surface-variant hover:text-on-surface font-label-md text-label-md text-center transition-all cursor-pointer">
 Kustom
 </button>
 </div>
 </div>

 <!-- 5. Accent Colour Picker -->
 <div class="flex flex-col gap-1.5">
 <div class="flex items-center justify-between">
 <span class="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider">Warna Aksen</span>
 <span class="font-label-sm text-label-sm text-secondary" id="accent-name-label">Teal Laguna (Aktif)</span>
 </div>
 <div class="flex items-center justify-between px-3 py-2 bg-surface-container-lowest rounded-full border-2 border-black">
 <button type="button" data-accent="teal" aria-label="Warna Teal Laguna" class="accent-dot tap-44 w-8 h-8 rounded-full bg-secondary border-2 border-black flex items-center justify-center scale-110 cursor-pointer">
 <span class="material-symbols-outlined text-on-secondary text-sm font-bold">done</span>
 </button>
 <button type="button" data-accent="cyan" aria-label="Warna Electric Cyan" class="accent-dot tap-44 w-8 h-8 rounded-full bg-primary-container border-2 border-black hover:scale-105 transition-transform cursor-pointer"></button>
 <button type="button" data-accent="amber" aria-label="Warna Solar Amber" class="accent-dot tap-44 w-8 h-8 rounded-full bg-tertiary-container border-2 border-black hover:scale-105 transition-transform cursor-pointer"></button>
 <button type="button" data-accent="purple" aria-label="Warna Purple Nebula" class="accent-dot tap-44 w-8 h-8 rounded-full bg-[#c5a3ff] border-2 border-black hover:scale-105 transition-transform cursor-pointer"></button>
 <button type="button" data-accent="emerald" aria-label="Warna Emerald Reef" class="accent-dot tap-44 w-8 h-8 rounded-full bg-[#10b981] border-2 border-black hover:scale-105 transition-transform cursor-pointer"></button>
 </div>
 </div>

 <!-- 6. Interactive Live Preview Card -->
 <div class="flex flex-col gap-2 mt-1">
 <div class="flex items-center justify-between">
 <span class="font-label-md text-label-md text-on-surface-variant uppercase tracking-wider flex items-center gap-1">
 <span class="material-symbols-outlined text-sm text-secondary">visibility</span>
 Pratinjau Kartu Nyata
 </span>
 <span class="font-label-sm text-label-sm text-outline">Tampilan Dasbor</span>
 </div>
 <div class="relative p-4 rounded-2xl bg-surface-container-high/90 border-2 border-black shadow-none flex items-center justify-between gap-3 overflow-hidden">
 <!-- Tactile Check Icon -->
 <div class="w-12 h-12 shrink-0 rounded-full bg-surface-container-lowest border-2 border-black flex items-center justify-center text-secondary">
 <span class="material-symbols-outlined text-2xl">check</span>
 </div>
 <!-- Metadata -->
 <div class="flex-1 min-w-0 flex flex-col gap-1">
 <div class="flex items-center gap-2">
 <span id="preview-category" class="font-label-sm text-label-sm px-2.5 py-0.5 rounded-full bg-secondary-container/30 border-2 border-black text-secondary-fixed font-bold">
 ${categories.find(c => c.id === initialCategory)?.label || 'Kebugaran'}
 </span>
 <span id="preview-time" class="font-label-sm text-label-sm text-on-surface-variant font-medium">
 ${initialNotify ? initialNotify + ' WIB' : 'Fleksibel'}
 </span>
 </div>
 <p id="preview-title" class="font-label-lg text-label-lg font-bold text-on-surface truncate">
 ${initialName ? escapeHtml(initialName) : 'Jalan Santai 5.000 Langkah'}
 </p>
 <div class="flex items-center gap-1 text-tertiary-fixed">
 <span class="material-symbols-outlined text-tertiary-container text-sm">local_fire_department</span>
 <span class="font-label-sm text-label-sm font-semibold">${habit ? (habit.current_streak || 0) + ' Hari Streak' : 'Mulai Hari ke-1'}</span>
 </div>
 </div>
 <!-- Target Indicator -->
 <div class="shrink-0 flex flex-col items-center justify-center p-2 rounded-xl bg-surface-container-lowest/80 border-2 border-black">
 <span class="font-label-sm text-label-sm text-outline">Target</span>
 <span class="font-headline-sm text-headline-sm text-primary font-bold">1x</span>
 </div>
 </div>
 </div>

 <!-- 7. Action CTA Buttons -->
 <div class="pt-3 flex flex-col gap-2.5">
 <button type="submit" id="btn-save" class="w-full h-touch-min px-6 rounded-lg bg-primary border-2 border-black text-black font-label-lg text-label-lg font-bold flex items-center justify-center gap-2 shadow-[4px_4px_0_#000] active:scale-[0.98] transition-all cursor-pointer">
 <span class="material-symbols-outlined text-xl">add_task</span>
 <span>${habit ? 'Simpan Perubahan' : 'Simpan Kebiasaan'}</span>
 <div class="flex items-center gap-0.5 ml-1 px-2 py-0.5 rounded-full bg-[#ffe8d6] border-2 border-black text-[#b2410a] font-bold text-label-sm">
 <span class="material-symbols-outlined text-xs">local_fire_department</span>
 <span>+1</span>
 </div>
 </button>

 <a href="#/habits" class="w-full h-11 rounded-full bg-transparent hover:bg-surface-container text-on-surface-variant hover:text-on-surface font-label-lg text-label-lg transition-colors flex items-center justify-center cursor-pointer">
 Batal
 </a>

 ${habit ? `
 <div class="pt-2 border-t-2 border-black">
 <button type="button" id="btn-delete" class="w-full py-3 rounded-lg bg-[#ffe5e5] hover:bg-[#ffd0d0] border-2 border-black text-error font-label-lg text-label-lg font-bold transition-all flex items-center justify-center gap-2 cursor-pointer">
 <span class="material-symbols-outlined text-lg">delete</span>
 <span>Hapus Kebiasaan</span>
 </button>
 </div>` : ''}
 </div>
 </form>
 </div>
 </div>`;

 app().innerHTML = appShell('habits', headerHTML, contentHTML, { fab: false });

 // Interactive event bindings
 const nameInput = $('#f-name');
 const clearNameBtn = $('#btn-clear-name');
 const catInput = $('#f-category');
 const notifyInput = $('#f-notify');
 const customTimeInput = $('#f-custom-time-input');
 const previewTitle = $('#preview-title');
 const previewCat = $('#preview-category');
 const previewTime = $('#preview-time');
 const timeBadgeText = $('#time-badge-text');

 // Name input live preview & clear
 if (nameInput) {
 nameInput.addEventListener('input', (e) => {
 const val = e.target.value.trim();
 if (previewTitle) previewTitle.textContent = val || 'Jalan Santai 5.000 Langkah';
 if (clearNameBtn) clearNameBtn.classList.toggle('hidden', !val);
 });
 }

 if (clearNameBtn) {
 clearNameBtn.addEventListener('click', () => {
 if (nameInput) {
 nameInput.value = '';
 nameInput.focus();
 }
 if (previewTitle) previewTitle.textContent = 'Jalan Santai 5.000 Langkah';
 clearNameBtn.classList.add('hidden');
 });
 }

 // Category pills selection
 const catPills = $$('.cat-pill');
 catPills.forEach(pill => {
 pill.addEventListener('click', () => {
 const catId = pill.dataset.category;
 if (catInput) catInput.value = catId;
 catPills.forEach(p => {
 const isCurrent = p === pill;
 p.className = `cat-pill shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full font-label-md text-label-md transition-all duration-200 cursor-pointer ${
 isCurrent
 ? 'bg-primary text-[#00201d] border-2 border-black font-bold scale-[1.02]'
 : 'bg-surface-container-high text-on-surface-variant hover:text-on-surface border-2 border-black'
 }`;
 });
 const matched = categories.find(c => c.id === catId);
 if (previewCat && matched) previewCat.textContent = matched.label;
 });
 });

 // Preset time selection
 const timePresetBtns = $$('.time-preset-btn');
 timePresetBtns.forEach(btn => {
 btn.addEventListener('click', () => {
 const t = btn.dataset.time;
 if (notifyInput) notifyInput.value = t;
 if (customTimeInput) customTimeInput.value = t;
 if (timeBadgeText) timeBadgeText.textContent = t ? t + ' WIB' : 'Fleksibel';
 if (previewTime) previewTime.textContent = t ? t + ' WIB' : 'Fleksibel';

 timePresetBtns.forEach(b => {
 const isCur = b === btn;
 b.className = `time-preset-btn py-2 px-1 rounded-xl text-xs font-semibold text-center transition-all cursor-pointer ${
 isCur
 ? 'bg-primary-container/25 text-primary border-2 border-black shadow-none'
 : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface border-2 border-black'
 }`;
 });
 });
 });

 // Custom time input change
 if (customTimeInput) {
 customTimeInput.addEventListener('change', (e) => {
 const val = e.target.value;
 if (notifyInput) notifyInput.value = val;
 if (timeBadgeText) timeBadgeText.textContent = val ? val + ' WIB' : 'Fleksibel';
 if (previewTime) previewTime.textContent = val ? val + ' WIB' : 'Fleksibel';

 timePresetBtns.forEach(b => {
 const isCur = b.dataset.time === val;
 b.className = `time-preset-btn py-2 px-1 rounded-xl text-xs font-semibold text-center transition-all cursor-pointer ${
 isCur
 ? 'bg-primary-container/25 text-primary border-2 border-black shadow-none'
 : 'bg-surface-container-lowest text-on-surface-variant hover:text-on-surface border-2 border-black'
 }`;
 });
 });
 }

 // Frequency toggle
 const freqBtns = $$('.freq-btn');
 freqBtns.forEach(btn => {
 btn.addEventListener('click', () => {
 freqBtns.forEach(b => {
 const isCur = b === btn;
 b.className = `freq-btn py-2 rounded-full font-label-md text-label-md text-center transition-all cursor-pointer ${
 isCur
 ? 'bg-primary text-[#00201d] border-2 border-black font-bold'
 : 'text-on-surface-variant hover:text-on-surface'
 }`;
 });
 });
 });

 // Accent dot selection
 const accentDots = $$('.accent-dot');
 const accentLabel = $('#accent-name-label');
 const accentNames = {
 teal: 'Teal Laguna (Aktif)',
 cyan: 'Electric Cyan',
 amber: 'Solar Amber',
 purple: 'Nebula Purple',
 emerald: 'Emerald Reef'
 };
 accentDots.forEach(dot => {
 dot.addEventListener('click', () => {
 const color = dot.dataset.accent;
 if (accentLabel) accentLabel.textContent = accentNames[color] || 'Aktif';
 accentDots.forEach(d => {
 d.classList.remove('scale-110');
 d.innerHTML = '';
 });
 dot.classList.add('scale-110');
 dot.innerHTML = '<span class="material-symbols-outlined text-sm font-bold text-black">done</span>';
 });
 });

 // Form submit
 $('#habit-form').onsubmit = async (e) => {
 e.preventDefault();
 const btn = $('#btn-save');
 const nameInput = $('#f-name');
 const name = nameInput.value.trim();

 clearFieldErrors(e.currentTarget);
 if (!name) { invalid(nameInput, 'Nama kebiasaan wajib diisi.'); return; }
 if (name.length > 100) { invalid(nameInput, 'Nama kebiasaan maksimal 100 karakter.'); return; }

 btn.disabled = true;
 btn.innerHTML = '<span class="material-symbols-outlined text-lg animate-spin">refresh</span><span>Menyimpan...</span>';

 const body = {
 name,
 category: $('#f-category').value || 'general',
 notify_time: $('#f-notify').value || ''
 };

 try {
 if (habit) {
 await API.updateHabit(editId, body);
 toast('Habit berhasil diperbarui!');
 } else {
 await API.createHabit(body);
 toast('Habit baru berhasil dibuat!');
 }
 location.hash = '#/habits';
 } catch (err) {
 toast(err.message, 'error');
 btn.disabled = false;
 btn.innerHTML = `<span class="material-symbols-outlined text-xl">add_task</span><span>${habit ? 'Simpan Perubahan' : 'Simpan Kebiasaan'}</span>`;
 }
 };

 // Delete habit
 if (habit && $('#btn-delete')) {
 $('#btn-delete').onclick = async () => {
 if (!(await confirmDialog({ title: 'Hapus Kebiasaan', message: `Hapus kebiasaan "${habit.name}"? Riwayat streak akan terhapus.`, confirmLabel: 'Hapus' }))) return;
 try {
 await API.deleteHabit(editId);
 toast('Kebiasaan berhasil dihapus');
 location.hash = '#/habits';
 } catch (err) {
 toast(err.message, 'error');
 }
 };
 }
 }

 // ════════════════════════════════════════════════════════════════
 // PAGE: WEEKLY REPORT (LAPORAN & ANALISIS) - Stitch Bioluminescent
 // ════════════════════════════════════════════════════════════════
 let reportWeekOffset = 0;
 let reportPeriod = 'week'; // 'week' | 'month' | 'all'

 async function renderReport() {
 const isWeek = reportPeriod === 'week';
 const isMonth = reportPeriod === 'month';
 const isAll = reportPeriod === 'all';

 let navHeaderHTML = '';
 if (isWeek) {
 navHeaderHTML = `
 <div class="flex items-center gap-2">
 <button id="btn-prev-week" class="w-11 h-11 rounded-full bg-surface-container-high border-2 border-black flex items-center justify-center text-on-surface-variant hover:text-primary transition-all cursor-pointer" title="Minggu Sebelumnya">
 <span class="material-symbols-outlined text-lg">arrow_back_ios_new</span>
 </button>
 <span id="week-indicator" class="text-xs font-bold px-3 py-1.5 rounded-full bg-surface-container-high text-primary border-2 border-black shadow-[4px_4px_0_#000]">
 ${reportWeekOffset === 0 ? 'Minggu Ini' : `${reportWeekOffset} Mgg Lalu`}
 </span>
 <button id="btn-next-week" class="w-11 h-11 rounded-full bg-surface-container-high border-2 border-black flex items-center justify-center text-on-surface-variant hover:text-primary transition-all cursor-pointer ${reportWeekOffset === 0 ? 'opacity-40 cursor-not-allowed' : ''}" title="Minggu Berikutnya" ${reportWeekOffset === 0 ? 'disabled' : ''}>
 <span class="material-symbols-outlined text-lg rotate-180">arrow_back_ios_new</span>
 </button>
 </div>`;
 } else if (isMonth) {
 const monthNamesID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
 const currentMonthName = monthNamesID[new Date().getMonth()];
 const currentYear = new Date().getFullYear();
 navHeaderHTML = `
 <span class="text-xs font-bold px-3.5 py-1.5 rounded-full bg-surface-container-high text-secondary border-2 border-black shadow-[4px_4px_0_#000] flex items-center gap-1.5">
 <span class="material-symbols-outlined text-base text-secondary">calendar_month</span>
 <span>${currentMonthName} ${currentYear}</span>
 </span>`;
 } else {
 navHeaderHTML = `
 <span class="text-xs font-bold px-3.5 py-1.5 rounded-full bg-surface-container-high text-primary border-2 border-black shadow-[4px_4px_0_#000] flex items-center gap-1.5">
 <span class="material-symbols-outlined text-base text-primary">history</span>
 <span>90 Hari Terakhir</span>
 </span>`;
 }

 const headerHTML = `
 <div class="flex items-center justify-between w-full">
 <div>
 <p class="font-label-sm text-label-sm uppercase tracking-wider text-primary">Statistik & Kinerja</p>
 <h1 class="font-headline-md text-headline-md text-black">Laporan & Analisis</h1>
 </div>
 ${navHeaderHTML}
 </div>`;

 const contentHTML = `
 <div id="report-content" class="max-w-4xl mx-auto space-y-5 pb-10">
 ${skeleton(4)}
 </div>`;

 app().innerHTML = appShell('report', headerHTML, contentHTML, { fab: false });

 if (isWeek) {
 const prevBtn = $('#btn-prev-week');
 const nextBtn = $('#btn-next-week');
 if (prevBtn) {
 prevBtn.onclick = async () => {
 reportWeekOffset++;
 await renderReport();
 };
 }
 if (nextBtn) {
 nextBtn.onclick = async () => {
 if (reportWeekOffset > 0) {
 reportWeekOffset--;
 await renderReport();
 }
 };
 }
 }

 await loadReport();
 }

 async function loadReport() {
 const content = $('#report-content');
 if (!content) return;
 content.innerHTML = skeleton(4);
 try {
 let url = '/reports/weekly';
 const now = new Date();

 if (reportPeriod === 'week') {
 const target = new Date();
 target.setDate(target.getDate() - (reportWeekOffset * 7));
 const day = target.getDay();
 const diffToMonday = day === 0 ? -6 : 1 - day;
 const monday = new Date(target);
 monday.setDate(target.getDate() + diffToMonday);
 const sunday = new Date(monday);
 sunday.setDate(monday.getDate() + 6);
 url += `?start=${dateStr(monday)}&end=${dateStr(sunday)}`;
 } else if (reportPeriod === 'month') {
 const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
 const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
 url += `?start=${dateStr(firstDay)}&end=${dateStr(lastDay)}`;
 } else if (reportPeriod === 'all') {
 const pastDate = new Date(now);
 pastDate.setDate(now.getDate() - 89);
 url += `?start=${dateStr(pastDate)}&end=${dateStr(now)}`;
 }

 const res = await API._fetch(url);
 const r = res.data;
 const overallScore = r.score?.overall_score ?? 0;
 const habitScores = r.score?.habit_scores || [];
 const roundedScore = Math.round(overallScore);

 // Raw days from backend API
 const rawDays = r.daily_breakdown || [];
 const todayStr = dateStr(new Date());

 // Concrete completion sentence (replaces abstract score ring)
 const activeDays = rawDays.filter(d => d.date <= todayStr);
 const activeDaysCount = activeDays.filter(d => (d.completed || 0) > 0 || (d.rate || 0) > 0).length;
 const fullDaysCount = activeDays.filter(d => (d.rate || 0) >= 100).length;
 const scoreSentence = activeDays.length > 0
 ? `${activeDaysCount} dari ${activeDays.length} hari kamu aktif · ${fullDaysCount} hari semua habit selesai`
 : 'Belum ada hari aktif pada periode ini';

 // Trend summary calculation across active days
 let trendSummary = {
 badge: 'Konsistensi Stabil',
 icon: 'trending_flat',
 cls: 'bg-surface-container-high border-2 border-black text-on-surface-variant'
 };

 if (activeDays.length >= 2) {
 const mid = Math.floor(activeDays.length / 2);
 const firstHalf = activeDays.slice(0, mid);
 const secondHalf = activeDays.slice(mid);
 const avgFirst = firstHalf.reduce((acc, c) => acc + (c.rate || 0), 0) / (firstHalf.length || 1);
 const avgSecond = secondHalf.reduce((acc, c) => acc + (c.rate || 0), 0) / (secondHalf.length || 1);
 const diff = Math.round(avgSecond - avgFirst);

 const worstHabit = habitScores.length > 0 ? habitScores.reduce((a, b) => ((a.score || 0) <= (b.score || 0) ? a : b), habitScores[0]) : null;
 if (diff >= 5) {
 trendSummary = {
 badge: `Meningkat +${diff}%`,
 icon: 'trending_up',
 cls: 'bg-[#dcfce7] border-2 border-black text-[#15803d]'
 };
 } else if (diff <= -5) {
 const dropHabitName = worstHabit ? escapeHtml(worstHabit.habit_name) : '';
 const dropDetail = dropHabitName ? ` (${dropHabitName} drop)` : '';
 trendSummary = {
 badge: `Menurun ${Math.abs(diff)}%${dropDetail}`,
 icon: 'trending_down',
 cls: 'bg-[#ffe0ec] border-2 border-black text-[#db2777]'
 };
 } else {
 trendSummary = {
 badge: 'Konsistensi Stabil',
 icon: 'trending_flat',
 cls: 'bg-surface-container-high border-2 border-black text-on-surface-variant'
 };
 }
 }


 // Smart AI insight generation
 let aiInsightMessage = `Anda mempertahankan ritme konsistensi sebesar ${roundedScore}%. Pertahankan konsistensi check-in untuk hasil optimal!`;
 if (r.insights && r.insights.length > 0) {
 aiInsightMessage = escapeHtml(r.insights[0].message);
 } else if (habitScores.length > 0) {
 const top = habitScores.reduce((a, b) => (a.score >= b.score ? a : b), habitScores[0]);
 aiInsightMessage = `Kebiasaan <strong>"${escapeHtml(top.habit_name)}"</strong> menjadi performa terbaikmu dengan tingkat penyelesaian ${Math.round(top.score)}%!`;
 }

 const isWeek = reportPeriod === 'week';
 const isMonth = reportPeriod === 'month';
 const isAll = reportPeriod === 'all';

 let chartTitle = 'Penyelesaian Mingguan';
 let chartSubtitle = 'Frekuensi dan pergerakan konsistensi 7 hari';
 if (isMonth) {
 chartTitle = 'Penyelesaian Bulan Ini';
 chartSubtitle = 'Tren konsistensi harian bulan berjalan';
 } else if (isAll) {
 chartTitle = 'Penyelesaian 90 Hari';
 chartSubtitle = 'Riwayat konsistensi sepanjang waktu';
 }

 // Bar Chart — Label (variant adapted from neobrutalism.dev/charts)
 const barFill = (rate, isFuture, isFull) => {
 if (isFuture) return 'bg-[#f5f1e6] border-dashed border-black/30';
 if (isFull) return 'bg-primary border-black';
 if (rate >= 50) return 'bg-[#7fe3d8] border-black';
 if (rate > 0) return 'bg-[#c8f2ea] border-black';
 return 'bg-[#ece7d9] border-black/40';
 };

 const renderBar = (d, widthClass) => {
 const rate = Math.min(100, Math.max(0, Math.round(d.rate || 0)));
 const isFuture = d.date > todayStr;
 const isFull = rate >= 100 && !isFuture;
 const barHeight = isFuture ? 6 : Math.max(6, Math.round(rate * 0.86));
 return `
 <div class="flex flex-col items-center justify-end h-full w-full group cursor-pointer ${widthClass}" title="${escapeHtml(d.day_name || '')}, ${d.date}: ${d.completed || 0}/${d.total || 0} selesai (${isFuture ? 'Mendatang' : `${rate}%`})">
 <span class="text-[11px] font-bold leading-none mb-1.5 ${isFuture ? 'text-black/25' : 'text-black'}">${isFuture ? '-' : `${rate}%`}</span>
 <div class="w-full max-w-[28px] rounded-[4px] border-2 transition-all duration-500 ${barFill(rate, isFuture, isFull)}" style="height: ${barHeight}%;"></div>
 </div>`;
 };

 const renderBarLabel = (d, widthClass) => {
 const isToday = d.date === todayStr;
 const label = d.day_name ? d.day_name.slice(0, 3) : '';
 const dayNum = d.date ? d.date.slice(8, 10) : '';
 return `
 <div class="flex flex-col items-center gap-0.5 ${widthClass}">
 <span class="text-xs leading-tight ${isToday ? 'px-2 py-0.5 rounded-[4px] bg-primary border-2 border-black font-bold text-black' : 'font-medium text-black/70'}">${label}</span>
 <span class="text-[10px] ${isToday ? 'font-bold text-black' : 'text-black/45'}">${dayNum}</span>
 </div>`;
 };

 const isScrollable = rawDays.length > 7;
 const colWidthClass = isScrollable ? 'w-11 sm:w-13 shrink-0' : 'w-full';

 let html = `
 <!-- Filter Capsules & Period Bar -->
 <div class="flex flex-col gap-2">
 <div class="flex items-center gap-2 p-1.5 bg-surface-container-lowest/80 rounded-full border-2 border-black ">
 <button id="btn-period-week" type="button" class="flex-1 min-h-11 rounded-full font-label-md text-label-md transition-all duration-200 ${isWeek ? 'bg-primary/20 text-primary font-bold border-2 border-black' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/40'} flex items-center justify-center cursor-pointer">
 Minggu Ini
 </button>
 <button id="btn-period-month" type="button" class="flex-1 min-h-11 rounded-full font-label-md text-label-md transition-all duration-200 ${isMonth ? ' bg-primary/20 text-primary font-bold border-2 border-black' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/40'} flex items-center justify-center cursor-pointer">
 Bulan Ini
 </button>
 <button id="btn-period-all" type="button" class="flex-1 min-h-11 rounded-full font-label-md text-label-md transition-all duration-200 ${isAll ? ' bg-primary/20 text-primary font-bold border-2 border-black' : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high/40'} flex items-center justify-center cursor-pointer">
 Sepanjang Waktu
 </button>
 </div>
 </div>

 <!-- 1. Consistency Summary -->
 <div class="w-full rounded-2xl bg-white border-[3px] border-black p-5 shadow-[4px_4px_0_#000]">
 <p class="text-2xl font-black text-black leading-tight">${scoreSentence}</p>
 <p class="text-sm text-black/60 mt-1">${roundedScore}% rata-rata penyelesaian pada periode ini</p>
 </div>

 <!-- 2. Completion Bar Chart with Visible Rates & Trend Deltas -->
 <div class="flex flex-col w-full rounded-2xl sm:rounded-3xl bg-surface-container-low/90 border-2 border-black p-5 shadow-[4px_4px_0_#000]">
 <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
 <div>
 <h3 class="font-headline-sm text-headline-sm text-on-surface font-bold">${chartTitle}</h3>
 <p class="font-body-sm text-body-sm text-on-surface-variant">${chartSubtitle}</p>
 </div>
 <div class="flex items-center gap-2">
 <!-- Trend Summary Badge -->
 <div class="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${trendSummary.cls}">
 <span class="material-symbols-outlined text-sm leading-none">${trendSummary.icon}</span>
 <span>${trendSummary.badge}</span>
 </div>

 </div>
 </div>

 <!-- Bar Chart — Label: horizontal grid lines, value above each bar -->
 ${!isScrollable ? `
 <div class="relative mt-5">
 <div class="absolute inset-x-0 top-0 h-48 pointer-events-none">
 <div class="absolute inset-x-0 top-0 border-t-2 border-black/10"></div>
 <div class="absolute inset-x-0 top-1/3 border-t-2 border-black/10"></div>
 <div class="absolute inset-x-0 top-2/3 border-t-2 border-black/10"></div>
 <div class="absolute inset-x-0 bottom-0 border-t-2 border-black/20"></div>
 </div>
 <div class="relative grid grid-cols-7 gap-1.5 sm:gap-2 items-end h-48 w-full">
 ${rawDays.map(d => renderBar(d, colWidthClass)).join('')}
 </div>
 <div class="grid grid-cols-7 gap-1.5 sm:gap-2 mt-2">
 ${rawDays.map(d => renderBarLabel(d, colWidthClass)).join('')}
 </div>
 </div>` : `
 <div class="relative mt-5">
 <div class="absolute inset-x-0 top-0 h-48 pointer-events-none">
 <div class="absolute inset-x-0 top-0 border-t-2 border-black/10"></div>
 <div class="absolute inset-x-0 top-1/3 border-t-2 border-black/10"></div>
 <div class="absolute inset-x-0 top-2/3 border-t-2 border-black/10"></div>
 <div class="absolute inset-x-0 bottom-0 border-t-2 border-black/20"></div>
 </div>
 <div class="overflow-x-auto no-scrollbar">
 <div class="min-w-max px-1">
 <div class="flex items-end gap-2 sm:gap-2.5 h-48">
 ${rawDays.map(d => renderBar(d, colWidthClass)).join('')}
 </div>
 <div class="flex gap-2 sm:gap-2.5 mt-2">
 ${rawDays.map(d => renderBarLabel(d, colWidthClass)).join('')}
 </div>
 </div>
 </div>
 </div>
 <div class="flex items-center justify-between text-[11px] text-black/60 pt-3 mt-2 border-t-2 border-black">
 <span class="flex items-center gap-1">
 <span class="material-symbols-outlined text-sm">swipe</span>
 <span>Geser ke samping untuk melihat seluruh ${rawDays.length} hari</span>
 </span>
 <span class="font-semibold text-black">${r.total_checkins || 0} Total Check-in</span>
 </div>`
 }
 </div>

 <!-- 3. Insight -->
 <div class="w-full rounded-2xl bg-white border-[3px] border-black p-5 shadow-[4px_4px_0_#000]">
 <p class="text-xs font-bold uppercase tracking-wider text-black/40 mb-1">Catatan</p>
 <p class="text-sm text-black leading-relaxed">${aiInsightMessage}</p>
 </div>

 <!-- 4. Habit Breakdown List (Performa per Kebiasaan) -->
 <div class="flex flex-col gap-3">
 <div class="flex items-center justify-between px-1">
 <div class="flex flex-col">
 <h3 class="font-headline-sm text-headline-sm text-on-surface font-bold">Performa per Kebiasaan</h3>
 <p class="font-body-sm text-body-sm text-on-surface-variant">Detail keberhasilan pada periode ini</p>
 </div>
 <span class="font-label-md text-label-md text-primary font-semibold">${habitScores.length} Kebiasaan</span>
 </div>

 <div class="flex flex-col gap-2.5">
 ${habitScores.length > 0 ? [...habitScores].sort((a, b) => (a.score || 0) - (b.score || 0)).map(s => {
 const score = Math.round(s.score || 0);
 const isPerfect = score >= 90;
 const isGood = score >= 60;
 const catIcon = getCategoryMaterialIcon(s.category);

 return `
 <div class="habit-item w-full rounded-2xl bg-surface-container-low/85 border-2 border-black p-4 flex items-center justify-between shadow-[4px_4px_0_#000] transition-all">
 <div class="flex items-center gap-3.5 min-w-0">
 <div class="w-12 h-12 rounded-full ${isPerfect ? 'bg-secondary-container/20 text-secondary' : 'bg-primary-container/20 text-primary'} border-2 border-black flex items-center justify-center shrink-0">
 <span class="material-symbols-outlined text-2xl">${catIcon}</span>
 </div>
 <div class="flex flex-col min-w-0">
 <span class="font-label-lg text-label-lg text-on-surface font-bold truncate">${escapeHtml(s.habit_name)}</span>
 <div class="flex items-center gap-2 mt-0.5">
 <span class="font-label-sm text-label-sm ${isPerfect ? 'text-secondary' : 'text-primary'} font-bold">${score}% Selesai</span>
 <span class="w-1 h-1 rounded-full bg-outline"></span>
 <span class="font-label-sm text-label-sm text-on-surface-variant">${s.done ?? 0}/${s.total_days ?? s.total ?? 7} check-in</span>
 </div>
 </div>
 </div>
 <div class="flex items-center gap-2 shrink-0">
 <span class="px-2.5 py-1 rounded-full ${isPerfect ? 'bg-secondary-container/20 text-secondary-fixed' : isGood ? 'bg-primary-container/20 text-primary' : 'bg-surface-container-high text-outline'} text-label-sm font-label-sm font-bold flex items-center gap-1 shadow-[4px_4px_0_#000]">
 <span class="w-1.5 h-1.5 rounded-full ${isPerfect ? 'bg-secondary shadow-none' : isGood ? 'bg-primary' : 'bg-outline'}"></span>
 <span>${isPerfect ? 'Sempurna' : isGood ? 'Konsisten' : 'Perlu Fokus'}</span>
 </span>
 <a href="#/habits/${s.habit_id || ''}/edit" class="w-9 h-9 rounded-lg bg-[#FFFDF5] border-2 border-black flex items-center justify-center shadow-[2px_2px_0_#000] hover:translate-x-px hover:translate-y-px hover:shadow-none transition-all" title="Edit pengingat">
 <span class="material-symbols-outlined text-base">edit_notifications</span>
 </a>
 </div>
 </div>`;
 }).join('') : `
 <div class="rounded-2xl bg-surface-container-low p-8 text-center border-2 border-black">
 <span class="material-symbols-outlined text-4xl text-outline mb-2">insert_chart</span>
 <p class="text-sm text-on-surface-variant">Belum ada data kebiasaan untuk periode ini.</p>
 </div>`}
 </div>
 </div>
`;

 content.innerHTML = html;

 // Attach period filter button click handlers
 const btnWeek = $('#btn-period-week');
 const btnMonth = $('#btn-period-month');
 const btnAll = $('#btn-period-all');
 if (btnWeek) {
 btnWeek.onclick = async () => {
 reportPeriod = 'week';
 reportWeekOffset = 0;
 await renderReport();
 };
 }
 if (btnMonth) {
 btnMonth.onclick = async () => {
 reportPeriod = 'month';
 reportWeekOffset = 0;
 await renderReport();
 };
 }
 if (btnAll) {
 btnAll.onclick = async () => {
 reportPeriod = 'all';
 reportWeekOffset = 0;
 await renderReport();
 };
 }
 } catch (err) {
 showLoadError(content, err.message || 'Belum ada data laporan untuk periode ini.', loadReport);
 }
 }

 // ════════════════════════════════════════════════════════════════
 // PAGE: SETTINGS
 // ════════════════════════════════════════════════════════════════
 async function renderSettings() {
 const user = API.getUser();
 const pushSupported = 'PushManager' in window;
 let pushEnabled = false;
 if (pushSupported && navigator.serviceWorker?.controller) {
 try {
 const reg = await navigator.serviceWorker.ready;
 const sub = await reg.pushManager.getSubscription();
 pushEnabled = !!sub;
 } catch {}
 }

 let stats = null;
 try {
 const statsRes = await API.getStats();
 if (statsRes && statsRes.data) {
 stats = statsRes.data;
 }
 } catch (e) {
 console.warn('Failed to load user stats for settings:', e);
 }

 let maxStreak = 0;
 let maxCurrentStreak = 0;
 let totalHabits = 0;
 try {
 const habitsRes = await API.getHabits();
 const habits = habitsRes?.data || [];
 totalHabits = habits.length;
 habits.forEach(h => {
 const cs = h.current_streak ?? h.streak?.current_streak ?? 0;
 const ls = h.longest_streak ?? h.streak?.longest_streak ?? 0;
 if (cs > maxCurrentStreak) maxCurrentStreak = cs;
 if (cs > maxStreak) maxStreak = cs;
 if (ls > maxStreak) maxStreak = ls;
 });
 } catch {}

 const totalCheckins = stats?.total_checkins ?? 0;
 const currentStreak = stats?.current_streak ?? maxCurrentStreak;
 const longestStreak = stats?.longest_streak ?? maxStreak;
 const activeHabitsCount = stats?.active_habits ?? totalHabits;
 const consistencyScore = stats?.consistency_score ?? 0;
 const totalXP = stats?.total_xp ?? 0;
 const level = stats?.level ?? 1;
 const levelTitle = stats?.level_title ?? 'Pemula Bersemangat';
 const currentTier = getLevelConfig(level);
 const currentLevelXP = stats?.current_level_xp ?? 0;
 const nextLevelXP = stats?.next_level_xp ?? 150;
 const levelProgressPct = stats?.level_progress_pct ?? 0;
 const badges = stats?.badges || [];
 const unlockedBadgesCount = badges.filter(b => b.unlocked).length;

 let morningPref = localStorage.getItem('hf_pref_morning_reminder') !== 'false';
 let streakAlertPref = localStorage.getItem('hf_pref_streak_alert') !== 'false';
 let zenSoundPref = localStorage.getItem('hf_pref_zen_sound') !== 'false';

 const headerHTML = `
 <div class="flex items-center gap-3">
 <div>
 <h1 class="font-headline-md text-headline-md text-on-surface tracking-tight">Pengaturan & Profil</h1>
 <p class="font-label-sm text-label-sm text-on-surface-variant mt-0.5">Kelola gamifikasi profil, preferensi pengingat, dan sesi akun</p>
 </div>
 </div>
 <div></div>`;

 const contentHTML = `
 <div class="max-w-2xl mx-auto flex flex-col gap-4 pb-12">
 <!-- Ambient Glow Background Decoration -->
 <div class="relative w-full">
 </div>

 <!-- 1. User Profile Bento Card -->
 <div class="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-surface-container/90 p-5 sm:p-6 border-2 border-black shadow-[4px_4px_0_#000]">
 <div class="relative flex items-start gap-4">
 <!-- Avatar with glowing rim -->
 <div class="relative flex-shrink-0">
 <div class="w-16 h-16 sm:w-20 sm:h-20 rounded-full p-0.5 bg-primary border-2 border-black flex items-center justify-center">
 <div class="w-full h-full rounded-full bg-surface-container-lowest flex items-center justify-center text-primary font-headline-md font-bold text-xl sm:text-2xl">
 ${escapeHtml((user?.name || 'U')[0].toUpperCase())}
 </div>
 </div>
 <span class="absolute bottom-1 right-1 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-secondary border-2 border-black"></span>
 </div>
 <!-- User Information -->
 <div class="flex-1 min-w-0 flex flex-col justify-center">
 <div class="flex items-center gap-2">
 <h2 class="font-headline-md text-headline-md text-on-surface truncate tracking-tight">${escapeHtml(user?.name || 'Pengguna')}</h2>
 <span class="material-symbols-outlined text-primary text-lg" style="font-variation-settings: 'FILL' 1;">verified</span>
 </div>
 <p class="font-body-sm text-body-sm text-on-surface-variant truncate">${escapeHtml(user?.email || 'pengguna@habitflow.id')}</p>
 <!-- Level Tier Badge Button -->
 <button type="button" id="btn-open-roadmap"
 class="mt-2.5 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border-2 border-black shadow-[3px_3px_0_#000] hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-[1px_1px_0_#000] active:translate-x-1 active:translate-y-1 active:shadow-none transition-all cursor-pointer self-start group text-left"
 style="background-color: ${currentTier.bgColor}; color: ${currentTier.textColor};"
 title="Ketuk untuk melihat Roadmap 10 Level & Gelar">
 <span class="w-6 h-6 rounded-md bg-white border border-black flex items-center justify-center text-black shrink-0 shadow-[1px_1px_0_#000]">
 <span class="material-symbols-outlined text-base" style="font-variation-settings: 'FILL' 1;">${currentTier.icon}</span>
 </span>
 <div class="flex items-center gap-1.5">
 <span class="text-[10px] font-black px-1.5 py-0.2 rounded bg-black text-white leading-tight">Lv. ${level}</span>
 <span class="font-bold text-xs sm:text-sm tracking-tight leading-tight">${escapeHtml(levelTitle)}</span>
 </div>
 <span class="material-symbols-outlined text-sm text-black/60 group-hover:translate-x-0.5 transition-transform ml-1">arrow_forward</span>
 </button>
 </div>
 </div>

 <!-- XP Level Progress Bar -->
 <div class="mt-5 pt-4 border-t-2 border-black">
 <div class="flex items-center justify-between text-xs mb-1.5">
 <div class="flex items-center gap-1.5">
 <span class="font-bold text-on-surface">Progres Level ${level}</span>
 <span class="text-outline">•</span>
 <span class="text-primary font-semibold">${currentLevelXP} / ${nextLevelXP} XP</span>
 </div>
 <div class="flex items-center gap-1.5">
 <span class="px-2 py-0.5 rounded-full bg-primary-container/20 text-primary font-bold text-[11px]">${totalXP} Total XP</span>
 <span class="font-bold text-secondary">${levelProgressPct}%</span>
 </div>
 </div>
 <!-- Progress Bar Track -->
 <div class="w-full h-3 rounded-full bg-surface-container-highest p-0.5 border-2 border-black overflow-hidden ">
 <div class="h-full rounded-full bg-primary transition-all duration-1000 ease-out" style="width: ${levelProgressPct}%;"></div>
 </div>
 <p class="text-[11px] text-on-surface-variant mt-1.5 flex items-center justify-between">
 <span>${level < 10 ? `Butuh <strong>${nextLevelXP - currentLevelXP} XP</strong> lagi menuju Level ${level + 1}` : 'Tingkat tertinggi tercapai! Kamu adalah legenda hidup kebiasaan.'}</span>
 <span class="text-outline">Lv. ${level + 1 <= 10 ? level + 1 : 'MAX'}</span>
 </p>
 </div>

 <!-- Quick Gamified 4-Metrics Bento Grid -->
 <div class="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 bg-surface-container-low/70 rounded-2xl p-3 border-2 border-black">
 <div class="flex flex-col items-center justify-center text-center p-2 rounded-xl bg-surface-container-high/30 border-2 border-black">
 <div class="flex items-center gap-1">
 <span class="material-symbols-outlined text-primary text-base">task_alt</span>
 <span class="font-headline-sm text-headline-sm text-primary font-bold">${totalCheckins}</span>
 </div>
 <span class="font-label-sm text-label-sm text-on-surface-variant mt-0.5">Total Check-in</span>
 </div>
 <div class="flex flex-col items-center justify-center text-center p-2 rounded-xl bg-surface-container-high/30 border-2 border-black">
 <div class="flex items-center gap-1">
 <span class="material-symbols-outlined text-tertiary-container text-base">local_fire_department</span>
 <span class="font-headline-sm text-headline-sm text-tertiary-fixed font-bold">${longestStreak}</span>
 </div>
 <span class="font-label-sm text-label-sm text-on-surface-variant mt-0.5">Rekor Streak</span>
 </div>
 <div class="flex flex-col items-center justify-center text-center p-2 rounded-xl bg-surface-container-high/30 border-2 border-black">
 <div class="flex items-center gap-1">
 <span class="material-symbols-outlined text-secondary text-base">bolt</span>
 <span class="font-headline-sm text-headline-sm text-secondary-fixed font-bold">${currentStreak}</span>
 </div>
 <span class="font-label-sm text-label-sm text-on-surface-variant mt-0.5">Streak Aktif</span>
 </div>
 <div class="flex flex-col items-center justify-center text-center p-2 rounded-xl bg-surface-container-high/30 border-2 border-black">
 <div class="flex items-center gap-1">
 <span class="material-symbols-outlined text-primary text-base">verified</span>
 <span class="font-headline-sm text-headline-sm text-primary font-bold">${Math.round(consistencyScore)}%</span>
 </div>
 <span class="font-label-sm text-label-sm text-on-surface-variant mt-0.5">Konsistensi</span>
 </div>
 </div>
 </div>

 <!-- 2. Badges & Achievement Showcase -->
 <div class="flex flex-col gap-3 mt-1">
 <div class="flex items-center justify-between px-1">
 <div class="flex items-center gap-2">
 <span class="material-symbols-outlined text-secondary text-xl">workspace_premium</span>
 <h2 class="font-headline-sm text-headline-sm text-on-surface">Lencana & Medali Pencapaian</h2>
 </div>
 <span class="font-label-sm text-label-sm text-secondary bg-secondary-container/20 border-2 border-black px-3 py-0.5 rounded-full font-bold shadow-[4px_4px_0_#000]">
 ${unlockedBadgesCount}/${badges.length} Terbuka
 </span>
 </div>

 <!-- Badges Grid -->
 <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
 ${badges.map(b => {
 const isUnlocked = b.unlocked;
 return `
 <div class="relative overflow-hidden rounded-2xl p-4 transition-all duration-300 ${
 isUnlocked
 ? 'bg-surface-container/90 border-2 border-black shadow-[4px_4px_0_#000]'
 : 'bg-surface-container-low/60 border-white/5 opacity-70'
 }">
 ${isUnlocked ? `
 ` : ''}
 <div class="flex items-start gap-3.5 relative">
 <div class="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
 isUnlocked
 ? 'bg-primary/20 text-secondary border-2 border-black shadow-none'
 : 'bg-surface-container-highest text-outline border-2 border-black'
 }">
 <span class="material-symbols-outlined text-2xl">${b.icon || 'military_tech'}</span>
 </div>
 <div class="flex-1 min-w-0">
 <div class="flex items-center justify-between gap-1">
 <h4 class="font-label-lg text-label-lg font-bold truncate ${isUnlocked ? 'text-on-surface' : 'text-on-surface-variant'}">${escapeHtml(b.title)}</h4>
 ${isUnlocked
 ? `<span class="inline-flex items-center text-[11px] font-bold text-secondary gap-0.5 shrink-0"><span class="material-symbols-outlined text-xs">check_circle</span> Terbuka</span>`
 : `<span class="inline-flex items-center text-[11px] font-medium text-outline gap-0.5 shrink-0"><span class="material-symbols-outlined text-xs">lock</span> ${escapeHtml(b.progress)}</span>`
 }
 </div>
 <p class="text-xs ${isUnlocked ? 'text-on-surface-variant' : 'text-outline'} mt-1 leading-relaxed">${escapeHtml(b.description)}</p>
 </div>
 </div>
 </div>`;
 }).join('')}
 </div>

 <!-- Expandable Level Roadmap / Tangga Pangkat -->
 <details class="group rounded-2xl bg-surface-container-low/70 border-2 border-black p-4 transition-all">
 <summary class="flex items-center justify-between cursor-pointer font-label-lg text-label-lg text-on-surface font-bold list-none">
 <span class="flex items-center gap-2">
 <span class="material-symbols-outlined text-primary text-lg">stairs</span>
 <span>Tangga Jenjang Level & Gelar (10 Tingkat)</span>
 </span>
 <span class="material-symbols-outlined transition-transform duration-300 group-open:rotate-180 text-primary text-lg">expand_more</span>
 </summary>
 <div class="mt-3.5 pt-3 border-t-2 border-black grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
 ${LEVEL_CONFIG.map((tier, idx) => {
 const isCurrent = tier.level === level;
 const nextTier = LEVEL_CONFIG[idx + 1];
 const xpRangeStr = nextTier ? `${tier.minXP.toLocaleString('id-ID')} - ${(nextTier.minXP - 1).toLocaleString('id-ID')} XP` : `${tier.minXP.toLocaleString('id-ID')}+ XP`;
 return `
 <div class="flex items-center justify-between p-2 rounded-xl ${
 isCurrent
 ? 'bg-secondary-container/20 border-2 border-black text-secondary font-bold shadow-none'
 : tier.level < level
 ? 'bg-surface-container-high/40 text-on-surface-variant'
 : 'bg-surface-container-highest/20 text-outline'
 }">
 <div class="flex items-center gap-2">
 <span class="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold ${isCurrent ? 'bg-secondary text-surface-container-lowest' : 'bg-surface-container-high text-outline'}">
 ${tier.level}
 </span>
 <span>${escapeHtml(tier.title)}</span>
 </div>
 <div class="flex items-center gap-1.5">
 <span class="text-[11px] font-normal ${isCurrent ? 'text-secondary-fixed' : 'text-outline'}">${xpRangeStr}</span>
 ${isCurrent ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-surface-container-lowest font-bold">Saat Ini</span>' : ''}
 </div>
 </div>`;
 }).join('')}
 </div>
 </details>
 </div>

 <!-- 2. Web Push Notifications Section -->
 <div class="flex flex-col gap-2.5 mt-2">
 <div class="flex items-center justify-between px-1">
 <div class="flex items-center gap-2">
 <span class="material-symbols-outlined text-primary text-xl">notifications_active</span>
 <h2 class="font-headline-sm text-headline-sm text-on-surface">Pengingat & Web Push</h2>
 </div>
 <span class="font-label-sm text-label-sm ${pushEnabled ? 'text-secondary bg-secondary-container/20 border-2 border-black' : 'text-on-surface-variant bg-surface-container-high'} px-2.5 py-0.5 rounded-full font-bold">
 ${pushEnabled ? 'Sinkron Aktif' : (!pushSupported ? 'Tidak Didukung' : 'Nonaktif')}
 </span>
 </div>
 <div class="flex flex-col gap-2">
 <!-- Push Permission Toggle -->
 <div class="flex items-center justify-between min-h-touch-min p-4 rounded-2xl bg-surface-container/85 border-2 border-black shadow-[4px_4px_0_#000]">
 <div class="flex items-center gap-3.5 pr-2">
 <div class="w-10 h-10 rounded-xl bg-primary-container/20 flex items-center justify-center text-primary shadow-none">
 <span class="material-symbols-outlined text-xl">cell_tower</span>
 </div>
 <div class="flex flex-col min-w-0">
 <span class="font-label-lg text-label-lg text-on-surface font-semibold">Izinkan Notifikasi PWA Push</span>
 <span class="font-body-sm text-body-sm text-on-surface-variant line-clamp-1">Kirim peringatan instan ke peramban</span>
 </div>
 </div>
 ${pushSupported ? `
 <button id="btn-push-toggle" role="switch" aria-checked="${pushEnabled}" aria-label="Toggle push notification" class="relative w-12 h-7 rounded-full p-0.5 transition-colors flex-shrink-0 cursor-pointer ${pushEnabled ? 'bg-secondary border-2 border-black' : 'bg-surface-container-highest border-2 border-black'}">
 <div class="w-5 h-5 rounded-full bg-surface-container-lowest border-2 border-black transition-transform flex items-center justify-center ${pushEnabled ? 'translate-x-5' : 'translate-x-0'}">
 <span class="material-symbols-outlined text-secondary text-xs font-bold ${pushEnabled ? 'opacity-100' : 'opacity-0'}">check</span>
 </div>
 </button>` : `
 <span class="font-label-sm text-label-sm text-[#b2410a]">Tidak Didukung</span>`}
 </div>

 <!-- Morning Reminder Toggle -->
 <div class="flex items-center justify-between min-h-touch-min p-4 rounded-2xl bg-surface-container/85 border-2 border-black shadow-[4px_4px_0_#000]">
 <div class="flex items-center gap-3.5 pr-2">
 <div class="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center text-primary">
 <span class="material-symbols-outlined text-xl">wb_sunny</span>
 </div>
 <div class="flex flex-col min-w-0">
 <div class="flex items-center gap-2">
 <span class="font-label-lg text-label-lg text-on-surface font-semibold">Pengingat Pagi Hari</span>
 <span class="font-label-sm text-label-sm bg-surface-container-high text-primary px-2 py-0.5 rounded-md font-bold">07:00 WIB</span>
 </div>
 <span class="font-body-sm text-body-sm text-on-surface-variant line-clamp-1">Inspirasi & jadwal fokus harian</span>
 </div>
 </div>
 <button id="btn-pref-morning" role="switch" aria-checked="${morningPref}" class="relative w-12 h-7 rounded-full p-0.5 transition-colors flex-shrink-0 cursor-pointer ${morningPref ? 'bg-secondary border-2 border-black' : 'bg-surface-container-highest border-2 border-black'}">
 <div class="w-5 h-5 rounded-full bg-surface-container-lowest border-2 border-black transition-transform flex items-center justify-center ${morningPref ? 'translate-x-5' : 'translate-x-0'}">
 <span class="material-symbols-outlined text-secondary text-xs font-bold ${morningPref ? 'opacity-100' : 'opacity-0'}">check</span>
 </div>
 </button>
 </div>

 <!-- Streak Alert Toggle -->
 <div class="flex items-center justify-between min-h-touch-min p-4 rounded-2xl bg-surface-container/85 border-2 border-black shadow-[4px_4px_0_#000]">
 <div class="flex items-center gap-3.5 pr-2">
 <div class="w-10 h-10 rounded-xl bg-tertiary-container/20 flex items-center justify-center text-tertiary-container shadow-none">
 <span class="material-symbols-outlined text-xl">warning</span>
 </div>
 <div class="flex flex-col min-w-0">
 <div class="flex items-center gap-2">
 <span class="font-label-lg text-label-lg text-on-surface font-semibold">Peringatan Streak Putus</span>
 <span class="inline-flex items-center gap-1 font-label-sm text-label-sm bg-tertiary-container/20 text-tertiary-fixed px-2 py-0.5 rounded-md font-bold"><span class="material-symbols-outlined text-[14px] leading-none">local_fire_department</span>20:00 WIB</span>
 </div>
 <span class="font-body-sm text-body-sm text-on-surface-variant line-clamp-1">Peringatan jika ada target tertinggal</span>
 </div>
 </div>
 <button id="btn-pref-streak" role="switch" aria-checked="${streakAlertPref}" class="relative w-12 h-7 rounded-full p-0.5 transition-colors flex-shrink-0 cursor-pointer ${streakAlertPref ? 'bg-secondary border-2 border-black' : 'bg-surface-container-highest border-2 border-black'}">
 <div class="w-5 h-5 rounded-full bg-surface-container-lowest border-2 border-black transition-transform flex items-center justify-center ${streakAlertPref ? 'translate-x-5' : 'translate-x-0'}">
 <span class="material-symbols-outlined text-secondary text-xs font-bold ${streakAlertPref ? 'opacity-100' : 'opacity-0'}">check</span>
 </div>
 </button>
 </div>

 <!-- Audio Haptic Sound -->
 <div class="flex items-center justify-between min-h-touch-min p-4 rounded-2xl bg-surface-container/85 border-2 border-black shadow-[4px_4px_0_#000]">
 <div class="flex items-center gap-3.5 pr-2">
 <div class="w-10 h-10 rounded-xl bg-secondary-container/20 flex items-center justify-center text-secondary shadow-none">
 <span class="material-symbols-outlined text-xl">notifications_active</span>
 </div>
 <div class="flex flex-col min-w-0">
 <span class="font-label-lg text-label-lg text-on-surface font-semibold">Audio Haptik & Lonceng Zen</span>
 <span class="font-body-sm text-body-sm text-on-surface-variant line-clamp-1">Denting lembut saat habit selesai</span>
 </div>
 </div>
 <button id="btn-pref-zen" role="switch" aria-checked="${zenSoundPref}" class="relative w-12 h-7 rounded-full p-0.5 transition-colors flex-shrink-0 cursor-pointer ${zenSoundPref ? 'bg-secondary border-2 border-black' : 'bg-surface-container-highest border-2 border-black'}">
 <div class="w-5 h-5 rounded-full bg-surface-container-lowest border-2 border-black transition-transform flex items-center justify-center ${zenSoundPref ? 'translate-x-5' : 'translate-x-0'}">
 <span class="material-symbols-outlined text-secondary text-xs font-bold ${zenSoundPref ? 'opacity-100' : 'opacity-0'}">check</span>
 </div>
 </button>
 </div>
 </div>
 </div>

 <!-- 3. Timezone & Localization Section -->
 <div class="flex flex-col gap-2.5 mt-2">
 <div class="flex items-center gap-2 px-1">
 <span class="material-symbols-outlined text-primary text-xl">tune</span>
 <h2 class="font-headline-sm text-headline-sm text-on-surface">Zona & Bahasa</h2>
 </div>
 <div class="flex flex-col gap-2">
 <!-- Timezone Card -->
 <div class="flex items-center justify-between min-h-touch-min p-4 rounded-2xl bg-surface-container/85 border-2 border-black">
 <div class="flex items-center gap-3.5 min-w-0">
 <div class="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-primary">
 <span class="material-symbols-outlined text-xl">schedule</span>
 </div>
 <div class="flex flex-col min-w-0">
 <span class="font-label-md text-label-md text-on-surface-variant">Zona Waktu Aktif</span>
 <span class="font-label-lg text-label-lg text-on-surface font-semibold truncate">Waktu Indonesia Barat (WIB)</span>
 <span class="font-label-sm text-label-sm text-primary font-medium">Asia/Jakarta • UTC+7</span>
 </div>
 </div>
 <span class="material-symbols-outlined text-outline text-xl flex-shrink-0">public</span>
 </div>
 <!-- Language Card -->
 <div class="flex items-center justify-between min-h-touch-min p-4 rounded-2xl bg-surface-container/85 border-2 border-black">
 <div class="flex items-center gap-3.5 min-w-0">
 <div class="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-secondary">
 <span class="material-symbols-outlined text-xl">translate</span>
 </div>
 <div class="flex flex-col min-w-0">
 <span class="font-label-md text-label-md text-on-surface-variant">Bahasa Aplikasi</span>
 <span class="font-label-lg text-label-lg text-on-surface font-semibold">Bahasa Indonesia</span>
 <span class="font-label-sm text-label-sm text-secondary font-medium">ID (Standar Resmi)</span>
 </div>
 </div>
 <span class="font-label-sm text-label-sm px-2.5 py-0.5 rounded-full bg-secondary-container/20 text-secondary border-2 border-black font-bold">Aktif</span>
 </div>
 </div>
 </div>

 <!-- 4. Session & Storage / PWA Architecture -->
 <div class="flex flex-col gap-2.5 mt-2">
 <div class="flex items-center gap-2 px-1">
 <span class="material-symbols-outlined text-primary text-xl">devices</span>
 <h2 class="font-headline-sm text-headline-sm text-on-surface">Penyimpanan & Sistem PWA</h2>
 </div>
 <div class="rounded-2xl bg-surface-container/85 p-4 border-2 border-black flex flex-col gap-3">
 <!-- Status Badge -->
 <div class="flex items-center justify-between min-h-touch-min pb-2">
 <div class="flex items-center gap-3">
 <div class="w-10 h-10 rounded-xl bg-secondary-container/20 flex items-center justify-center text-secondary shadow-none">
 <span class="material-symbols-outlined text-xl">offline_pin</span>
 </div>
 <div class="flex flex-col">
 <span class="font-label-lg text-label-lg text-on-surface font-semibold">Status Progressive Web App</span>
 <span class="font-body-sm text-body-sm text-secondary flex items-center gap-1.5">
 <span class="w-2 h-2 rounded-full bg-secondary animate-pulse"></span>
 Terpasang • Siap Tanpa Internet
 </span>
 </div>
 </div>
 <span class="material-symbols-outlined text-secondary text-2xl" style="font-variation-settings: 'FILL' 1;">check_circle</span>
 </div>
 <!-- Storage Info -->
 <div class="flex items-center justify-between bg-surface-container-low/70 p-3 rounded-xl border-2 border-black">
 <div class="flex items-center gap-2.5">
 <span class="material-symbols-outlined text-primary text-lg">storage</span>
 <span class="font-body-sm text-body-sm text-on-surface">Penyimpanan Cache Offline</span>
 </div>
 <span class="font-label-md text-label-md text-primary font-bold">IndexedDB Synced</span>
 </div>
 <!-- Session Info -->
 <div class="flex items-center justify-between bg-surface-container-low/70 p-3 rounded-xl border-2 border-black">
 <div class="flex items-center gap-2.5">
 <span class="material-symbols-outlined text-on-surface-variant text-lg">smartphone</span>
 <span class="font-body-sm text-body-sm text-on-surface">Sesi Perangkat</span>
 </div>
 <span class="font-label-sm text-label-sm text-on-surface-variant text-right">PWA / Modern Client</span>
 </div>
 </div>
 </div>

 <!-- 5. Action CTAs -->
 <div class="flex flex-col gap-3 mt-3">
 <!-- Export Data Button -->
 <button id="btn-export-data" class="w-full min-h-touch-min px-4 py-3.5 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest transition-all flex items-center justify-center gap-2 border-2 border-black shadow-none active:scale-[0.98] cursor-pointer" type="button">
 <span class="material-symbols-outlined text-primary text-xl">download</span>
 <span class="font-label-lg text-label-lg text-primary font-bold">Ekspor Data Kebiasaan (.JSON)</span>
 </button>
 <!-- Logout Button -->
 <button id="btn-logout" class="w-full min-h-touch-min px-4 py-3.5 rounded-lg bg-[#ffe5e5] hover:bg-[#ffd0d0] text-error transition-all flex items-center justify-center gap-2 border-2 border-black active:scale-[0.98] cursor-pointer" type="button">
 <span class="material-symbols-outlined text-error text-xl">logout</span>
 <span class="font-label-lg text-label-lg text-error font-bold">Keluar dari Akun</span>
 </button>
 </div>

 <!-- Build Meta Watermark -->
 <div class="flex flex-col items-center justify-center pt-4 text-center">
 <div class="flex items-center gap-1.5 text-outline opacity-70">
 <span class="material-symbols-outlined text-sm">spa</span>
 <span class="font-label-sm text-label-sm tracking-widest uppercase font-bold">HabitFlow v2.4.0 Engine</span>
 </div>
 <span class="font-label-sm text-label-sm text-outline opacity-50 mt-0.5">Ditenagai oleh Arsitektur Bioluminescent</span>
 </div>
 </div>`;

 app().innerHTML = appShell('settings', headerHTML, contentHTML, { fab: false });

 // Event Bindings
 // Level Roadmap Modal
 const btnRoadmap = $('#btn-open-roadmap');
 if (btnRoadmap) {
  btnRoadmap.onclick = () => {
   showLevelRoadmapModal(stats);
  };
 }

 $('#btn-logout').onclick = async () => {
 if (!(await confirmDialog({ title: 'Keluar dari Akun', message: 'Yakin ingin keluar? Kamu perlu masuk lagi untuk melanjutkan.', confirmLabel: 'Keluar', destructive: false }))) return;
 await API.logout();
 toast('Berhasil keluar', 'info');
 };

 // Export JSON Data
 $('#btn-export-data').onclick = async () => {
 try {
 const habitsRes = await API.getHabits();
 const todayRes = await API.getToday();
 const exportData = {
 user: API.getUser(),
 exportedAt: new Date().toISOString(),
 habits: habitsRes?.data || [],
 today: todayRes?.data || null
 };
 const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
 const url = URL.createObjectURL(blob);
 const a = document.createElement('a');
 a.href = url;
 a.download = `habitflow-export-${new Date().toISOString().slice(0, 10)}.json`;
 a.click();
 URL.revokeObjectURL(url);
 toast('Data kebiasaan berhasil diekspor!', 'success');
 } catch (err) {
 toast('Gagal mengekspor data: ' + err.message, 'error');
 }
 };

 // Preferences Toggles
 const setupPrefToggle = (id, storageKey, label) => {
 const btn = $(id);
 if (!btn) return;
 btn.onclick = () => {
 const current = localStorage.getItem(storageKey) !== 'false';
 const next = !current;
 localStorage.setItem(storageKey, String(next));
 toast(`${label} ${next ? 'diaktifkan' : 'dinonaktifkan'}`, 'info');
 renderSettings();
 };
 };

 setupPrefToggle('#btn-pref-morning', 'hf_pref_morning_reminder', 'Pengingat Pagi Hari');
 setupPrefToggle('#btn-pref-streak', 'hf_pref_streak_alert', 'Peringatan Streak Putus');
 setupPrefToggle('#btn-pref-zen', 'hf_pref_zen_sound', 'Audio Haptik');

 // Web Push Toggle
 if (pushSupported && $('#btn-push-toggle')) {
 $('#btn-push-toggle').onclick = async function () {
 try {
 const reg = await navigator.serviceWorker.ready;
 let sub = await reg.pushManager.getSubscription();
 if (sub) {
 await API.unsubscribePush(sub.endpoint);
 await sub.unsubscribe();
 toast('Notifikasi dimatikan', 'info');
 } else {
 if ('Notification' in window && Notification.permission === 'default') {
 const permission = await Notification.requestPermission();
 if (permission !== 'granted') throw new Error('Izin notifikasi ditolak');
 } else if ('Notification' in window && Notification.permission === 'denied') {
 throw new Error('Izin notifikasi diblokir di browser');
 }

 const vapidRes = await API.getVAPIDKey();
 const key = vapidRes.data.vapid_public_key;
 const normalizedKey = normalizeVAPIDPublicKey(key);
 if (!normalizedKey) throw new Error('VAPID public key tidak valid. Cek konfigurasi server (.env).');

 sub = await reg.pushManager.subscribe({
 userVisibleOnly: true,
 applicationServerKey: urlBase64ToUint8Array(normalizedKey)
 });
 const subJson = sub.toJSON();
 await API.subscribePush({
 endpoint: sub.endpoint,
 keys: { p256dh: subJson.keys.p256dh, auth: subJson.keys.auth }
 });
 toast('Notifikasi diaktifkan!');
 }
 renderSettings();
 } catch (err) {
 toast('Gagal: ' + err.message, 'error');
 }
 };
 }
 }

 function normalizeVAPIDPublicKey(value) {
 if (typeof value !== 'string') return '';
 const key = value.trim().replace(/^['"]|['"]$/g, '');
 if (!key) return '';
 if (key.toLowerCase().includes('your-vapid')) return '';
 if (!/^[A-Za-z0-9_-]+$/.test(key)) return '';
 if (key.length < 60) return '';
 return key;
 }

 function urlBase64ToUint8Array(base64String) {
 if (!base64String || typeof base64String !== 'string') {
 throw new Error('VAPID key kosong atau bukan string');
 }

 if (base64String.length % 4 === 1) {
 throw new Error('Panjang VAPID key tidak valid untuk Base64');
 }

 const padding = '='.repeat((4 - base64String.length % 4) % 4);
 const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');

 let rawData = '';
 try {
 rawData = window.atob(base64);
 } catch {
 throw new Error('VAPID key tidak dapat di-decode (format base64url tidak valid)');
 }

 const outputArray = new Uint8Array(rawData.length);
 for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
 return outputArray;
 }

})();
