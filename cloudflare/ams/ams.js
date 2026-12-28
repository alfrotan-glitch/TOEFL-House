/* TOEFL House AMS — staff workspace
 * Data stays in the existing D1 schema. The browser keeps an offline cache;
 * queued operations are sent to /api/sync with stable client operation IDs.
 */
(() => {
  'use strict';

  const D = window.ATTENDANCE_DATA || { slots: [], teachers: [], sessions: [] };
  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = 'th-ams-v2';
  const DEMO_STORAGE_KEY = 'th-ams-demo-v2';
  const LEGACY_KEY = 'th-attendance-v1';
  const STATUS = ['present', 'late', 'absent', 'leave'];
  const STATUS_LABEL = { present: 'Present', late: 'Late', absent: 'Absent', leave: 'Excused' };
  const STATUS_CLASS = { present: 'green', late: 'amber', absent: 'red', leave: 'blue' };
  const LEGACY_SECTION = {
    '\u067e\u0633\u0631\u0627\u0646\u0647': 'Boys',
    '\u062f\u062e\u062a\u0631\u0627\u0646\u0647': 'Girls'
  };
  const DAY_LABEL = { Sat: 'Saturday', Sun: 'Sunday', Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday' };
  const ROLE_LABEL = { admin: 'Administrator', academic: 'Academic Coordinator', attendance: 'Attendance Coordinator', office: 'Office Coordinator', teacher: 'Teacher', viewer: 'Viewer' };
  const VIEWS = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'Operations' },
    { id: 'attendance', label: 'Teacher Attendance', icon: 'attendance', group: 'Operations' },
    { id: 'timetable', label: 'Timetable', icon: 'timetable', group: 'Operations' },
    { id: 'classes', label: 'Classes', icon: 'classes', group: 'Management' },
    { id: 'students', label: 'Students', icon: 'students', group: 'Management' },
    { id: 'teachers', label: 'Teachers', icon: 'teachers', group: 'Management' },
    { id: 'reports', label: 'Reports', icon: 'reports', group: 'Management' },
    { id: 'settings', label: 'Settings', icon: 'settings', group: 'System' }
  ];
  const ICONS = {
    dashboard: '<path d="M4 13h6V4H4v9zm0 7h6v-4H4v4zm10 0h6v-9h-6v9zm0-16v4h6V4h-6z"/>',
    attendance: '<path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2z"/>',
    timetable: '<path d="M7 2v2H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3V2h-2v2H9V2H7zm13 6v12H4V8h16z"/>',
    classes: '<path d="M4 4h16v4H4V4zm0 6h7v10H4V10zm9 0h7v10h-7V10z"/>',
    students: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm0 2c-4 0-8 2-8 5v3h16v-3c0-3-4-5-8-5z"/>',
    teachers: '<path d="M12 3 1 9l11 6 9-5v6h2V9L12 3zm-5 9.5V17c0 1.7 2.2 3 5 3s5-1.3 5-3v-4.5l-5 2.7-5-2.7z"/>',
    reports: '<path d="M4 20V10h4v10H4zm6 0V4h4v16h-4zm6 0v-7h4v7h-4z"/>',
    settings: '<path d="m19.4 13 .1-1-.1-1 2-1.5-2-3.4-2.4 1a8 8 0 0 0-1.7-1L15 3h-4l-.4 2.1a8 8 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.5-.1 1 .1 1-2 1.5 2 3.4 2.4-1a8 8 0 0 0 1.7 1L11 21h4l.4-2.1a8 8 0 0 0 1.7-1l2.4 1 2-3.4-2-1.5zM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"/>'
  };

  const params = new URLSearchParams(location.search);
  const productionHost = location.hostname === 'staff.toeflhouse.com';
  const previewHost = /(^|\.)e2b\.app$/i.test(location.hostname);
  const demoRequested = params.get('demo') === '1' && !productionHost;
  const serverModeRequested = params.get('demo') === '0';
  const localPreview = !productionHost && !serverModeRequested && (demoRequested || previewHost || ['localhost', '127.0.0.1', '::1'].includes(location.hostname));
  const state = {
    demo: localPreview,
    serverUser: null,
    cacheOwner: '',
    sessions: D.sessions.map(mapSession),
    slots: D.slots.map((s) => ({ ...s })),
    teachers: [],
    students: [],
    classes: [],
    studentHistory: [],
    records: {},
    studentRecords: {},
    queue: [],
    conflicts: [],
    absenceAlerts: [],
    leave: [],
    users: [],
    audit: [],
    view: VIEWS.some((v) => v.id === location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard',
    filters: {
      date: '', day: '', section: '', formed: '1', attendanceStatus: 'all', search: '', slot: 'all',
      ttDay: '', ttSlot: '', ttSearch: '', classSearch: '', teacherSearch: '',
      stuClass: '', stuDate: '', stuSession: '', stuMonth: '', stuSearch: '',
      reportDate: '', month: '', reportTab: 'teacher'
    },
    syncing: false,
    conflict: null,
    lastSyncError: '',
    lastSyncAt: null
  };
  let toastTimer = null;
  let searchTimer = null;
  let booted = false;
  let menuReturnFocus = null;
  let modalReturnFocus = null;
  let mobileMenuQuery = null;

  function clone(value) { return JSON.parse(JSON.stringify(value)); }
  function readJSON(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch { return fallback; }
  }
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function icon(name) {
    return `<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">${ICONS[name] || ICONS.dashboard}</svg>`;
  }
  function uid() {
    return globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
  function todayIso() {
    // School operations run on Kabul time regardless of the device timezone.
    try {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kabul', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
      const get = (type) => parts.find((part) => part.type === type)?.value;
      if (get('year') && get('month') && get('day')) return `${get('year')}-${get('month')}-${get('day')}`;
    } catch { /* fall through to device date */ }
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function monthOf(date) { return String(date || '').slice(0, 7); }
  function dateDay(iso) {
    const [y, m, d] = String(iso).split('-').map(Number);
    if (!y || !m || !d) return '';
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(y, m - 1, d, 12).getDay()];
  }
  function validIsoDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  }
  function shiftIsoDate(value, amount) {
    if (!validIsoDate(value)) return value;
    const date = new Date(`${value}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + Number(amount || 0));
    return date.toISOString().slice(0, 10);
  }
  function dateForDay(day, reference) {
    const days = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    const base = validIsoDate(reference) ? reference : todayIso();
    const current = days.indexOf(dateDay(base)), target = days.indexOf(day);
    if (current < 0 || target < 0) return base;
    return shiftIsoDate(base, (target - current + 7) % 7);
  }
  function setAttendanceDate(value) {
    if (!validIsoDate(value)) return false;
    state.filters.date = value;
    state.filters.day = dateDay(value);
    state.filters.reportDate = value;
    return true;
  }
  function daysInMonth(month) {
    const [y, m] = String(month).split('-').map(Number);
    return y && m ? new Date(y, m, 0).getDate() : 0;
  }
  function eachDate(month, callback) {
    const total = daysInMonth(month);
    for (let day = 1; day <= total; day += 1) callback(`${month}-${String(day).padStart(2, '0')}`);
  }
  function num(value) { return Number(value || 0).toLocaleString('en-US'); }
  function formatDate(iso) {
    if (!iso) return '—';
    try { return new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(`${iso}T12:00:00`)); }
    catch { return iso; }
  }
  function statusLabel(status) { return STATUS_LABEL[status] || 'Unmarked'; }
  function statusBadge(status) {
    return `<span class="badge ${status ? (STATUS_CLASS[status] || 'neutral') : 'neutral'}">${esc(statusLabel(status))}</span>`;
  }
  function normalizeSection(value) {
    const section = String(value || '').trim();
    return LEGACY_SECTION[section] || section;
  }
  function sectionLabel(value) { return normalizeSection(value) || 'Unassigned'; }
  function canWrite() { return !state.serverUser || ['admin', 'academic', 'attendance', 'office', 'teacher'].includes(state.serverUser.role); }
  function canAcademic() { return !state.serverUser || ['admin', 'academic'].includes(state.serverUser.role); }
  function canClassMeta() { return !state.serverUser || ['admin', 'academic', 'office'].includes(state.serverUser.role); }
  function canAdmin() { return !state.serverUser || state.serverUser.role === 'admin'; }
  function canStudentWrite() { return !state.serverUser || ['admin', 'academic', 'attendance', 'office'].includes(state.serverUser.role); }
  function isTeacher() { return state.serverUser?.role === 'teacher'; }
  function ownSession(session) {
    if (!isTeacher()) return true;
    const teacher = state.serverUser;
    return (teacher.teacher_id && session.teacherId === teacher.teacher_id) || (!teacher.teacher_id && session.teacher === teacher.name);
  }
  function toast(message, kind = '') {
    const el = $('toast');
    if (!el) return;
    el.textContent = message;
    el.className = `toast ${kind}`.trim();
    el.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    el.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('is-hidden'), 3600);
  }
  function storageKeyFor() {
    if (state.demo) return DEMO_STORAGE_KEY;
    return state.serverUser?.email ? `${STORAGE_KEY}:${state.serverUser.email.toLowerCase()}` : STORAGE_KEY;
  }
  function persist() {
    try {
      localStorage.setItem(storageKeyFor(), JSON.stringify({
        version: 3, ownerEmail: state.serverUser?.email?.toLowerCase() || (state.demo ? 'demo' : 'local'),
        sessions: state.sessions, teachers: state.teachers, students: state.students,
        studentHistory: state.studentHistory, records: state.records, studentRecords: state.studentRecords, queue: state.queue
      }));
    } catch { toast('Browser storage is unavailable for offline changes.', 'error'); }
    updateSyncStatus();
  }
  function loadCachedState(key) {
    const saved = readJSON(key, null);
    const legacy = key === STORAGE_KEY ? readJSON(LEGACY_KEY, {}) : {};
    state.records = saved?.records || legacy || {};
    state.studentRecords = saved?.studentRecords || (key === STORAGE_KEY ? readJSON(`${LEGACY_KEY}-student-records`, {}) : {}) || {};
    state.queue = Array.isArray(saved?.queue) ? saved.queue : (key === STORAGE_KEY ? (readJSON(`${LEGACY_KEY}-queue`, []) || []) : []);
    state.students = Array.isArray(saved?.students) ? saved.students : (key === STORAGE_KEY ? (readJSON(`${LEGACY_KEY}-students`, []) || []) : []);
    state.teachers = Array.isArray(saved?.teachers) ? saved.teachers : (key === STORAGE_KEY ? (readJSON(`${LEGACY_KEY}-teachers`, []) || []) : []);
    state.studentHistory = Array.isArray(saved?.studentHistory) ? saved.studentHistory : [];
    if (Array.isArray(saved?.sessions) && saved.sessions.length) state.sessions = saved.sessions.map(mapSession);
    if (saved?.ownerEmail) state.cacheOwner = saved.ownerEmail;
    return saved;
  }
  function activateUserCache(email) {
    const normalized = String(email || '').toLowerCase();
    if (!normalized || state.cacheOwner === normalized) return;
    // A cache belongs to one authenticated identity. Never carry another user's
    // queue or attendance records into this session.
    state.records = {}; state.studentRecords = {}; state.queue = [];
    state.students = []; state.teachers = []; state.studentHistory = []; state.classes = [];
    state.conflicts = []; state.absenceAlerts = []; state.leave = []; state.users = []; state.audit = [];
    state.lastSyncError = '';
    state.cacheOwner = normalized;
    loadCachedState(`${STORAGE_KEY}:${normalized}`);
    state.cacheOwner = normalized;
    migrateLegacyQueue(normalized);
  }
  function migrateLegacyQueue(email) {
    // v5 stored unsynced work under th-attendance-v1-queue with no owner.
    // The first authenticated user on this device claims it so office ticks
    // made offline before the upgrade are never lost.
    const legacyQueue = readJSON(`${LEGACY_KEY}-queue`, []);
    if (!Array.isArray(legacyQueue) || !legacyQueue.length) return;
    const seen = new Set(state.queue.map((op) => op.clientOpId));
    let migrated = 0;
    legacyQueue.forEach((op) => {
      if (!op || typeof op !== 'object' || op.demo) return;
      const claimed = { ...op, clientOpId: op.clientOpId || uid(), ownerEmail: email };
      if (seen.has(claimed.clientOpId)) return;
      state.queue = state.queue.filter((item) => queueKey(item) !== queueKey(claimed));
      state.queue.push(claimed);
      seen.add(claimed.clientOpId);
      migrated += 1;
    });
    if (migrated) {
      const legacyRecords = readJSON(LEGACY_KEY, {});
      if (legacyRecords && typeof legacyRecords === 'object') {
        Object.entries(legacyRecords).forEach(([key, record]) => { if (!state.records[key]) state.records[key] = record; });
      }
      const legacyStudentRecords = readJSON(`${LEGACY_KEY}-student-records`, {});
      if (legacyStudentRecords && typeof legacyStudentRecords === 'object') {
        Object.entries(legacyStudentRecords).forEach(([key, record]) => { if (!state.studentRecords[key]) state.studentRecords[key] = record; });
      }
      try { localStorage.removeItem(`${LEGACY_KEY}-queue`); } catch { /* queue is already claimed in memory */ }
      persist();
    }
  }
  function initLocalState() {
    loadCachedState(storageKeyFor());
    if (state.demo && !state.teachers.length) state.teachers = D.teachers.map((name, index) => ({ id: `T${index + 1}`, name, phone: '', email: '', qualification: '', note: '', active: true, version: 0 }));
    const today = todayIso();
    Object.assign(state.filters, { date: today, day: dateDay(today), stuDate: today, reportDate: today, month: monthOf(today), stuMonth: monthOf(today) });
    state.filters.stuClass = state.filters.stuClass || [...new Set(state.sessions.map((s) => s.classCode))].sort()[0] || '';
  }

  function mapSession(r) {
    return {
      id: r.id, lessonId: r.lessonId ?? r.lesson_id ?? '', day: r.day, slot: r.slot,
      teacher: r.teacher || '', teacherId: r.teacherId ?? r.teacher_id ?? '', classCode: r.classCode ?? r.class_code ?? '',
      section: normalizeSection(r.section), program: r.program || '', level: r.level || '', skill: r.skill || '', room: r.room || '',
      start: r.start ?? r.start_time ?? '', end: r.end ?? r.end_time ?? '', mode: r.mode || 'regular',
      formed: Boolean(r.formed), students: r.students ?? null, fromDate: r.fromDate ?? r.from_date ?? '',
      toDate: r.toDate ?? r.to_date ?? '', active: r.active !== 0 && r.active !== false
    };
  }
  function sessionToApi(s) {
    return {
      id: s.id, lessonId: s.lessonId, day: s.day, slot: s.slot, teacher: s.teacher, teacherId: s.teacherId,
      classCode: s.classCode, section: normalizeSection(s.section), program: s.program, level: s.level, skill: s.skill, room: s.room,
      start: s.start, end: s.end, mode: s.mode, formed: !!s.formed, students: s.students,
      fromDate: s.fromDate, toDate: s.toDate
    };
  }
  function mapStudent(r) {
    return {
      id: r.id, classCode: r.classCode ?? r.class_code ?? '', studentCode: r.studentCode ?? r.student_code ?? '',
      name: r.name || '', fatherName: r.fatherName ?? r.father_name ?? '', phone: r.phone || '',
      joinedDate: r.joinedDate ?? r.joined_date ?? '', note: r.note || '', active: r.active !== 0 && r.active !== false,
      status: r.status || 'active', version: Number(r.version || 0)
    };
  }
  function mapTeacher(r) {
    return {
      id: r.id, name: r.name || '', phone: r.phone || '', email: r.email || '', qualification: r.qualification || '',
      note: r.note || '', duties: r.duties || '', joinedDate: r.joinedDate ?? r.joined_date ?? '',
      active: r.active !== 0 && r.active !== false, version: Number(r.version || 0),
      sessionsPerWeek: Number(r.sessions_per_week || r.sessionsPerWeek || 0), classes: Number(r.classes || 0)
    };
  }
  function mapClass(r) {
    return {
      code: r.code || r.class_code || '', program: r.program || '', level: r.level || '', book: r.book || '',
      section: normalizeSection(r.section), room: r.room || '', capacity: r.capacity ?? null,
      status: r.status || (r.formed ? 'formed' : 'not_formed'), startDate: r.startDate ?? r.start_date ?? '',
      endDate: r.endDate ?? r.end_date ?? '', note: r.note || '', roster: r.roster === null || r.roster === undefined ? null : Number(r.roster),
      rosterTotal: r.roster_total === null || r.roster_total === undefined ? null : Number(r.roster_total),
      metaStudents: r.meta_students === null || r.meta_students === undefined ? null : Number(r.meta_students),
      teachers: Number(r.teachers || 0), sessionsPerWeek: Number(r.sessions_per_week || r.sessionsPerWeek || 0), version: Number(r.version || 0)
    };
  }

  async function api(path, options = {}) {
    const response = await fetch(`/api${path}`, {
      ...options,
      headers: { 'content-type': 'application/json', ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || `Server error (${response.status})`);
      error.status = response.status;
      error.data = data;
      throw error;
    }
    return data;
  }
  async function optionalApi(path) {
    try { return await api(path); } catch { return null; }
  }
  function teacherRecordKey(date, sessionId) { return `${date}|${sessionId}`; }
  function studentRecordKey(date, sessionId, studentId) { return `${date}|${sessionId}|${studentId}`; }
  function queueKey(op) {
    if (op.type === 'student') return `student|${op.date}|${op.sessionId}|${op.studentId}`;
    if (op.type === 'studentUpsert') return `studentUpsert|${op.student?.id || ''}`;
    if (op.type === 'teacherUpsert') return `teacherUpsert|${op.teacher?.id || ''}`;
    return `teacher|${op.date}|${op.sessionId}`;
  }
  function enqueue(op) {
    const key = queueKey(op);
    const owned = state.demo ? { ...op, demo: true } : op;
    state.queue = state.queue.filter((item) => queueKey(item) !== key);
    state.queue.push(owned);
    state.lastSyncError = '';
    state.conflict = null;
    persist();
  }
  function teacherOperation(date, session, record) {
    return {
      clientOpId: uid(), date, sessionId: session.id, status: record.status || '',
      actualStart: record.actualStart || '', actualEnd: record.actualEnd || '',
      substitute: record.substitute || '', note: record.note || '', baseVersion: Number(record.version || 0)
    };
  }
  function studentOperation(date, sessionId, studentId, record) {
    return {
      type: 'student', clientOpId: uid(), date, sessionId, studentId,
      status: record.status || '', note: record.note || '', baseVersion: Number(record.version || 0)
    };
  }
  function mergeTeacherRecord(record) {
    if (!record?.date || !record?.session_id) return;
    const key = teacherRecordKey(record.date, record.session_id);
    if (state.queue.some((op) => !op.type && op.date === record.date && op.sessionId === record.session_id)) return;
    state.records[key] = {
      status: record.status || '', actualStart: record.actual_start || '', actualEnd: record.actual_end || '',
      substitute: record.substitute || '', note: record.note || '', version: Number(record.version || 0),
      updatedBy: record.updated_by || '', updatedAt: record.updated_at || ''
    };
  }
  function mergeStudentRecord(record) {
    if (!record?.date || !record?.session_id || !record?.student_id) return;
    const key = studentRecordKey(record.date, record.session_id, record.student_id);
    if (state.queue.some((op) => op.type === 'student' && op.date === record.date && op.sessionId === record.session_id && op.studentId === record.student_id)) return;
    state.studentRecords[key] = {
      status: record.status || '', note: record.note || '', version: Number(record.version || 0),
      updatedBy: record.updated_by || '', updatedAt: record.updated_at || ''
    };
  }
  function replaceMonthRecords(records, month, student = false) {
    const target = student ? state.studentRecords : state.records;
    for (const key of Object.keys(target)) {
      if (!key.startsWith(month) && !key.startsWith(`${month}-`)) continue;
      const parts = key.split('|');
      const pending = student
        ? state.queue.some((op) => op.type === 'student' && op.date === parts[0] && op.sessionId === parts[1] && op.studentId === parts[2])
        : state.queue.some((op) => !op.type && op.date === parts[0] && op.sessionId === parts[1]);
      if (!pending) delete target[key];
    }
    (records || []).forEach((record) => student ? mergeStudentRecord(record) : mergeTeacherRecord(record));
  }
  async function refreshClasses() {
    if (state.demo || !state.serverUser || isTeacher()) return;
    const result = await optionalApi('/ams/classes');
    if (result?.classes) state.classes = result.classes.map(mapClass);
  }
  async function refreshDirectory() {
    if (state.demo || !state.serverUser) return;
    const [students, teachers, history] = await Promise.all([
      optionalApi('/students'), optionalApi('/teachers'), optionalApi('/ams/students/history')
    ]);
    if (isTeacher()) { state.students = []; state.studentHistory = []; }
    else {
      if (students?.students) state.students = students.students.map(mapStudent);
      if (history?.history) state.studentHistory = history.history;
    }
    if (teachers?.teachers) state.teachers = teachers.teachers.map(mapTeacher);
    persist();
  }
  async function loadServer() {
    const me = await api('/me');
    if (state.serverUser && state.serverUser.email !== me.user.email) persist();
    state.serverUser = me.user;
    state.demo = false;
    activateUserCache(me.user.email);
    // Demo operations are local-only and must never be uploaded accidentally.
    state.queue = state.queue.filter((op) => !op.demo);
    const month = monthOf(todayIso());
    const teacherMode = isTeacher();
    const [tt, students, teachers, classes, attendance, studentAttendance, history] = await Promise.all([
      api('/timetable'), teacherMode ? Promise.resolve({ students: [] }) : api('/students'), api('/teachers'), api('/ams/classes'),
      api(`/attendance?month=${month}`), teacherMode ? Promise.resolve({ records: [] }) : api(`/student-attendance?month=${month}`),
      teacherMode ? Promise.resolve(null) : optionalApi('/ams/students/history')
    ]);
    state.sessions = tt.sessions.map(mapSession);
    state.students = (students?.students || []).map(mapStudent);
    state.teachers = (teachers?.teachers || []).map(mapTeacher);
    state.classes = (classes?.classes || []).map(mapClass);
    if (history?.history) state.studentHistory = history.history;
    replaceMonthRecords(attendance.records, month, false);
    replaceMonthRecords(studentAttendance.records, month, true);
    state.lastSyncAt = new Date().toISOString();
    persist();
    showApp();
    render();
    await refreshAms();
    await syncNow(false);
  }
  async function refreshAms() {
    if (state.demo || !state.serverUser) return;
    const [conflicts, absences, leave] = await Promise.all([optionalApi('/ams/conflicts'), optionalApi(`/ams/report/absences?min=3`), optionalApi('/ams/teacher-leave')]);
    if (conflicts?.conflicts) state.conflicts = conflicts.conflicts;
    if (absences?.alerts) state.absenceAlerts = absences.alerts;
    if (leave?.leave) state.leave = leave.leave;
  }
  async function pullMonth(month = state.filters.month) {
    if (!month) return;
    state.filters.month = month;
    if (state.demo || !state.serverUser) { render(); return; }
    try {
      const [attendance, students] = await Promise.all([
        api(`/attendance?month=${month}`), isTeacher() ? Promise.resolve({ records: [] }) : api(`/student-attendance?month=${month}`)
      ]);
      replaceMonthRecords(attendance.records, month, false);
      replaceMonthRecords(students.records, month, true);
      persist();
    } catch (error) { toast(error.message, 'error'); }
    render();
  }
  async function syncNow(manual = false) {
    if (state.syncing) return;
    if (state.demo || !state.serverUser) {
      if (manual) toast(state.demo ? 'This is a local demo; server sync is not required.' : 'Sign in with the server first.', '');
      return;
    }
    if (state.conflict) {
      if (manual) toast('Resolve the sync conflict first.', 'error');
      updateSyncStatus();
      return;
    }
    if (!navigator.onLine) {
      if (manual) toast('You are offline; operations remain queued.', 'error');
      updateSyncStatus();
      return;
    }
    if (!state.queue.length) {
      if (manual) toast('No operations are queued.');
      updateSyncStatus();
      return;
    }
    state.syncing = true;
    state.lastSyncError = '';
    updateSyncStatus();
    const ops = state.queue.filter((op) => !op.demo && !op.rejected && (!op.ownerEmail || op.ownerEmail === state.serverUser.email)).slice(0, 100);
    if (!ops.length) {
      state.syncing = false;
      if (manual) toast('No operations for this user are queued.');
      updateSyncStatus();
      return;
    }
    try {
      const result = await api('/sync', { method: 'POST', body: JSON.stringify({ ops }) });
      let directoryChanged = false;
      const results = Array.isArray(result.results) ? result.results : [];
      for (const item of results) {
        if (!item || typeof item !== 'object') continue;
        const queued = ops.find((op) => op.clientOpId === item.clientOpId);
        if (item.ok || item.duplicate) {
          // Attendance returns record; roster/profile operations return student
          // or teacher. All successful operations must leave the queue.
          if (item.record?.student_id) mergeStudentRecord(item.record);
          else if (item.record) mergeTeacherRecord(item.record);
          if (item.student) {
            const mapped = mapStudent(item.student);
            const pending = state.queue.some((op) => op.clientOpId !== item.clientOpId && op.type === 'studentUpsert' && op.student?.id === mapped.id);
            if (!pending) state.students = [...state.students.filter((student) => student.id !== mapped.id), mapped];
            directoryChanged = true;
          }
          if (item.teacher) {
            const mapped = mapTeacher(item.teacher);
            const pending = state.queue.some((op) => op.clientOpId !== item.clientOpId && op.type === 'teacherUpsert' && op.teacher?.id === mapped.id);
            if (!pending) state.teachers = [...state.teachers.filter((teacher) => teacher.id !== mapped.id), mapped];
            directoryChanged = true;
          }
          state.queue = state.queue.filter((op) => op.clientOpId !== item.clientOpId);
          if (queued?.type === 'studentUpsert' || queued?.type === 'teacherUpsert') directoryChanged = true;
        } else {
          if (item.conflict && item.server && !state.conflict) state.conflict = { item, queued };
          else if (!item.conflict && queued) {
            // A rejected operation must not block the queue forever: park it
            // for explicit review/deletion in Settings instead of retrying.
            const parked = state.queue.find((op) => op.clientOpId === item.clientOpId);
            if (parked) parked.rejected = item.error || 'Operation was rejected by the server';
          }
          state.lastSyncError = item.error || 'Operation was not sent';
          if (manual) toast(state.lastSyncError, 'error');
        }
      }
      if (results.length !== ops.length) state.lastSyncError = 'The server response was incomplete; review the queue.';
      state.lastSyncAt = new Date().toISOString();
      persist();
      if (directoryChanged) await refreshDirectory();
      if (!state.lastSyncError && state.queue.some((op) => !op.demo && !op.rejected)) setTimeout(() => syncNow(false), 0);
      if (manual && !state.lastSyncError) toast(state.queue.some((op) => !op.demo) ? `Submitted; ${num(state.queue.filter((op) => !op.demo).length)} operations remaining.` : 'Sync complete.');
    } catch (error) {
      state.lastSyncError = error.message;
      if (manual) toast(`Sync failed; operations remain queued. ${error.message}`, 'error');
    } finally {
      state.syncing = false;
      persist();
      render();
    }
  }

  function sessionsFor(date, day) {
    // The date is authoritative. Never record a session under a mismatched weekday.
    if (validIsoDate(date) && dateDay(date) !== day) return [];
    return state.sessions.filter((s) => s.active !== false && s.day === day && s.fromDate <= date && date <= s.toDate && ownSession(s));
  }
  function filteredSessions() {
    const f = state.filters;
    const query = f.search.trim().toLowerCase();
    const statusFilter = f.attendanceStatus || 'all';
    return sessionsFor(f.date, f.day).filter((s) =>
      (f.slot === 'all' || s.slot === f.slot) &&
      (!f.section || normalizeSection(s.section) === normalizeSection(f.section)) &&
      (f.formed === '' || String(s.formed ? 1 : 0) === f.formed) &&
      (statusFilter === 'all' || (statusFilter === 'unmarked' ? !teacherRecord(s, f.date).status : Boolean(teacherRecord(s, f.date).status))) &&
      (!query || `${s.teacher} ${s.classCode} ${s.room} ${s.level} ${s.skill} ${s.program}`.toLowerCase().includes(query))
    ).sort((a, b) => a.start.localeCompare(b.start) || a.classCode.localeCompare(b.classCode));
  }
  function teacherRecord(session, date = state.filters.date) { return state.records[teacherRecordKey(date, session.id)] || {}; }
  function studentRecord(studentId, date, sessionId) { return state.studentRecords[studentRecordKey(date, sessionId, studentId)] || {}; }
  function counts(list, date = state.filters.date) {
    const result = { total: list.length, present: 0, late: 0, absent: 0, leave: 0, unmarked: 0 };
    list.forEach((session) => {
      const status = teacherRecord(session, date).status;
      if (status && result[status] !== undefined) result[status] += 1; else result.unmarked += 1;
    });
    return result;
  }
  function studentCounts(list, date, sessionId) {
    const result = { total: list.length, present: 0, late: 0, absent: 0, leave: 0, unmarked: 0 };
    list.forEach((student) => {
      const status = studentRecord(student.id, date, sessionId).status;
      if (status && result[status] !== undefined) result[status] += 1; else result.unmarked += 1;
    });
    return result;
  }
  function rawClassGroups() {
    const groups = new Map();
    state.sessions.filter((s) => s.active !== false).forEach((session) => {
      if (!groups.has(session.classCode)) groups.set(session.classCode, []);
      groups.get(session.classCode).push(session);
    });
    return [...groups.entries()].map(([code, sessions]) => ({
      code, sessions, first: sessions[0], teachers: [...new Set(sessions.map((s) => s.teacher))],
      days: [...new Set(sessions.map((s) => s.day))]
    })).sort((a, b) => a.code.localeCompare(b.code));
  }
  function classGroups() {
    return rawClassGroups().map((group) => {
      const meta = state.classes.find((c) => c.code === group.code);
      const roster = state.students.filter((s) => s.classCode === group.code && s.active).length;
      const hasRoster = state.students.some((s) => s.classCode === group.code);
      return {
        ...group,
        program: meta?.program || group.first.program, level: meta?.level || group.first.level,
        book: meta?.book || '', section: normalizeSection(meta?.section || group.first.section), room: meta?.room || group.first.room,
        capacity: meta?.capacity ?? null, status: meta?.status || (group.first.formed ? 'formed' : 'not_formed'),
        roster: hasRoster ? roster : (meta?.rosterTotal > 0 ? meta.roster : (meta?.metaStudents ?? group.first.students ?? null)),
        sessionsPerWeek: meta?.sessionsPerWeek || group.sessions.length,
        startDate: meta?.startDate || group.first.fromDate, endDate: meta?.endDate || group.first.toDate,
        note: meta?.note || ''
      };
    });
  }
  function consistencyIssues(sessions = sessionsFor(state.filters.date, state.filters.day)) {
    const issues = [];
    const formed = sessions.filter((s) => s.formed);
    const overlap = (a, b) => a.day === b.day && a.start < b.end && b.start < a.end;
    for (let i = 0; i < formed.length; i += 1) {
      for (let j = i + 1; j < formed.length; j += 1) {
        const a = formed[i], b = formed[j];
        if (!overlap(a, b)) continue;
        if (a.teacher && a.teacher === b.teacher) issues.push({ kind: 'teacher', text: `Teacher conflict ${a.teacher}: ${a.classCode} and ${b.classCode} in ${DAY_LABEL[a.day]} ${a.start}` });
        if (a.room && a.room === b.room) issues.push({ kind: 'room', text: `Room conflict ${a.room}: ${a.classCode} and ${b.classCode} in ${DAY_LABEL[a.day]} ${a.start}` });
      }
    }
    formed.filter((s) => !s.room).forEach((s) => issues.push({ kind: 'room', text: `Room not assigned for ${s.classCode} (${DAY_LABEL[s.day] || s.day} ${s.slot}).` }));
    classGroups().filter((g) => g.status === 'formed' && (g.roster === null || g.roster === undefined)).forEach((g) => issues.push({ kind: 'roster', text: `Student count for ${g.code} is unavailable because the roster or metadata is incomplete.` }));
    return issues;
  }

  function updateSyncStatus() {
    const pending = state.queue.length;
    const dotClass = state.lastSyncError ? 'error' : state.syncing || pending ? 'pending' : '';
    const text = state.syncing ? 'Syncing…' : state.lastSyncError ? 'Sync needs review' : pending ? `${num(pending)} operations queued` : state.serverUser ? 'Synced with server' : 'Local mode';
    const status = $('syncStatus');
    if (status) status.innerHTML = `<span class="sync-dot ${dotClass}"></span><span>${esc(text)}</span>`;
    const sideDot = $('sidebarSyncDot');
    if (sideDot) sideDot.className = `sync-dot ${dotClass}`;
    const sideText = $('sidebarSyncText');
    if (sideText) sideText.textContent = text;
    $('offlineBanner')?.classList.toggle('is-hidden', navigator.onLine !== false);
  }
  function renderNav() {
    let group = '';
    $('sidebarNav').innerHTML = VIEWS.filter((view) => {
      if (isTeacher() && ['classes', 'students', 'teachers', 'settings'].includes(view.id)) return false;
      return true;
    }).map((view) => {
      const heading = view.group !== group ? `<div class="nav-label">${esc(view.group)}</div>` : '';
      group = view.group;
      return `${heading}<button type="button" class="nav-item ${state.view === view.id ? 'active' : ''}" data-action="navigate" data-view="${view.id}" aria-current="${state.view === view.id ? 'page' : 'false'}">${icon(view.icon)}<span>${esc(view.label)}</span></button>`;
    }).join('');
  }
  function renderTopbar() {
    const view = VIEWS.find((v) => v.id === state.view) || VIEWS[0];
    $('pageTitle').textContent = view.label;
    $('pageEyebrow').textContent = state.serverUser ? `${ROLE_LABEL[state.serverUser.role] || state.serverUser.role} · ${state.serverUser.email || ''}` : 'Local demo';
    const chip = $('userChip');
    if (state.serverUser) {
      chip.classList.remove('is-hidden');
      chip.innerHTML = `<span class="user-avatar" aria-hidden="true">${esc((state.serverUser.name || state.serverUser.email || 'U').charAt(0))}</span><span class="user-name">${esc(state.serverUser.name || state.serverUser.email)}<br><small>${esc(ROLE_LABEL[state.serverUser.role] || state.serverUser.role)}</small></span>`;
    } else chip.classList.add('is-hidden');
    updateSyncStatus();
  }
  function render() {
    if (isTeacher() && ['classes', 'students', 'teachers', 'settings'].includes(state.view)) state.view = 'attendance';
    renderNav();
    renderTopbar();
    const renderers = { dashboard: renderDashboard, attendance: renderAttendance, timetable: renderTimetable, classes: renderClasses, students: renderStudents, teachers: renderTeachers, reports: renderReports, settings: renderSettings };
    $('main').innerHTML = (renderers[state.view] || renderDashboard)();
    if (state.conflict) $('main').insertAdjacentHTML('afterbegin', conflictBanner());
    document.title = `${VIEWS.find((v) => v.id === state.view)?.label || 'AMS'} | TOEFL House`;
  }
  function isMobileMenu() {
    return typeof window.innerWidth === 'number' ? window.innerWidth <= 900 : Boolean(mobileMenuQuery?.matches);
  }
  function syncMenuAccessibility() {
    const sidebar = $('sidebar'), button = document.querySelector('.menu-button');
    if (!sidebar) return;
    const mobile = isMobileMenu(), open = sidebar.classList.contains('open');
    // A closed off-canvas menu must not remain in the keyboard or screen-reader
    // navigation order. Desktop navigation stays visible and interactive.
    sidebar.toggleAttribute('inert', mobile && !open);
    if (mobile) sidebar.setAttribute('aria-hidden', String(!open));
    else sidebar.removeAttribute('aria-hidden');
    button?.setAttribute('aria-expanded', String(open));
    button?.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  }
  function setMenuOpen(open) {
    const sidebar = $('sidebar');
    if (!sidebar) return;
    const wasOpen = sidebar.classList.contains('open'), mobile = isMobileMenu();
    if (open && !wasOpen) menuReturnFocus = document.activeElement;
    sidebar.classList.toggle('open', open);
    document.querySelector('.sidebar-scrim')?.classList.toggle('is-visible', open);
    syncMenuAccessibility();
    if (open && mobile) {
      const first = sidebar.querySelector('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])');
      first?.focus({ preventScroll: true });
    } else if (!open) {
      const target = menuReturnFocus?.isConnected ? menuReturnFocus : document.querySelector('.menu-button');
      menuReturnFocus = null;
      if (mobile && wasOpen) target?.focus({ preventScroll: true });
    }
  }
  function navigate(view) {
    if (!VIEWS.some((v) => v.id === view)) return;
    state.view = view;
    history.replaceState(null, '', `#${view}`);
    setMenuOpen(false);
    render();
    $('main').focus({ preventScroll: true });
    scrollTo({ top: 0, behavior: 'smooth' });
    if (view === 'settings' || view === 'teachers') loadSettingsData();
  }
  function showApp() {
    $('login').classList.add('is-hidden');
    $('app').classList.remove('is-hidden');
  }
  function showLogin(message = '') {
    $('app').classList.add('is-hidden');
    $('login').classList.remove('is-hidden');
    $('loginError').textContent = message;
  }
  function heading(title, subtitle, actions = '') {
    return `<div class="view-heading"><div><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div>${actions ? `<div class="view-actions">${actions}</div>` : ''}</div>`;
  }
  function emptyState(title, text = '') {
    return `<div class="empty-state"><strong>${esc(title)}</strong>${text ? `<span>${esc(text)}</span>` : ''}</div>`;
  }
  function conflictBanner() {
    if (!state.conflict) return '';
    const item = state.conflict.item;
    return `<section class="card conflict-banner" role="alert"><div class="card-header"><div><h3>Sync Conflict</h3><p>${esc(item.error || 'The server version has changed.')}</p></div><span class="badge amber">Your decision is required</span></div><p class="note">No local change is deleted or overwritten silently. Load the server version or explicitly submit your change.</p><div class="form-actions no-print">${item.server ? '<button class="button secondary" type="button" data-action="use-server-version">Load Server Version</button><button class="button primary" type="button" data-action="retry-conflict">Submit My Change</button>' : ''}<button class="button ghost" type="button" data-action="dismiss-conflict">Close</button></div></section>`;
  }
  function statCard(label, value, foot = '', color = '') {
    return `<div class="stat-card ${color}"><span class="stat-label">${esc(label)}</span><strong class="stat-value">${esc(value)}</strong>${foot ? `<span class="stat-foot">${esc(foot)}</span>` : ''}</div>`;
  }
  function statsCards(items) { return `<div class="stats">${items.map((item) => statCard(...item)).join('')}</div>`; }
  function miniStats(c) {
    return `<div class="attendance-summary">${[
      ['total', 'Total', c.total], ['present', 'Present', c.present], ['late', 'Late', c.late],
      ['absent', 'Absent', c.absent], ['leave', 'Excused', c.leave], ['unmarked', 'Unmarked', c.unmarked]
    ].map(([key, label, value]) => `<div class="mini-stat ${key}"><b>${num(value)}</b><span>${label}</span></div>`).join('')}</div>`;
  }

  function renderDashboard() {
    const f = state.filters;
    const all = sessionsFor(f.date, f.day).filter((s) => s.formed);
    const formed = all;
    const c = counts(all, f.date);
    const formedClasses = classGroups().filter((g) => g.status === 'formed');
    const activeStudents = state.students.filter((s) => s.active).length;
    const activeTeachers = state.teachers.filter((t) => t.active).length;
    const completion = c.total ? Math.round(100 * (c.total - c.unmarked) / c.total) : 0;
    const alerts = all.filter((s) => ['late', 'absent'].includes(teacherRecord(s, f.date).status));
    const issues = consistencyIssues(all);
    const studentToday = Object.entries(state.studentRecords).filter(([key]) => key.startsWith(`${f.date}|`)).map(([, record]) => record.status);
    const slotRows = state.slots.map((slot) => {
      const list = all.filter((s) => s.slot === slot.id);
      const sc = counts(list, f.date);
      const percent = sc.total ? Math.round(100 * (sc.total - sc.unmarked) / sc.total) : 0;
      return `<div class="slot-progress-row"><strong>${esc(slot.id)}</strong><div><div class="progress-track"><span style="width:${percent}%"></span></div><div class="progress-meta"><span>${esc(slot.start)}–${esc(slot.end)}</span><span>${num(sc.total - sc.unmarked)}/${num(sc.total)}</span></div></div><span class="small muted">${num(sc.unmarked)} remaining</span></div>`;
    }).join('');
    const actions = `<button class="button primary" type="button" data-action="navigate" data-view="attendance">Mark Attendance</button><button class="button secondary" type="button" data-action="sync">↻ Sync</button>`;
    return `${heading('Operational Dashboard', `${formatDate(f.date)} · ${DAY_LABEL[f.day] || 'selected day'}`, actions)}
      ${statsCards([
        ['Active Classes', num(formedClasses.length), `from ${num(classGroups().length)} classes`, 'accent'],
        ['Sessions for Selected Day', num(all.length), 'active (formed) sessions only'],
        ['Attendance Completion', `${num(completion)}%`, `${num(c.unmarked)} sessions unmarked`, completion === 100 ? 'green' : 'amber'],
        ['Students on Roster', num(activeStudents), `${num(activeTeachers)} active teachers`, 'green']
      ])}
      <div class="dashboard-grid">
        <section class="card"><div class="card-header"><div><h3>Attendance Progress by Time Slot</h3><p>Share of sessions with attendance recorded.</p></div><button class="button small secondary" type="button" data-action="navigate" data-view="attendance">Open Attendance</button></div><div class="slot-progress">${slotRows || emptyState('No time slots are defined.')}</div></section>
        <section class="card"><div class="card-header"><div><h3>Needs Review</h3><p>Late arrivals, absences, and schedule conflicts</p></div></div>
          <div class="alert-list">
            ${alerts.length ? alerts.slice(0, 5).map((s) => `<div class="alert-row ${teacherRecord(s, f.date).status === 'absent' ? 'danger' : 'warning'}"><span class="alert-icon">●</span><div><strong>${esc(s.teacher)}</strong><div class="small">${esc(s.classCode)} · ${esc(s.slot)} · ${statusLabel(teacherRecord(s, f.date).status)}</div></div></div>`).join('') : '<div class="alert-row info">No late arrivals or absences are recorded.</div>'}
            ${issues.slice(0, 5).map((issue) => `<div class="alert-row warning"><span class="alert-icon">⚠</span><div>${esc(issue.text)}</div></div>`).join('')}
            ${!alerts.length && !issues.length ? '<div class="alert-row info">No critical issues were found.</div>' : ''}
          </div>
          ${issues.length > 5 || alerts.length > 5 ? `<p class="note">${num(Math.max(0, issues.length - 5) + Math.max(0, alerts.length - 5))} more items are available in Timetable and Attendance.</p>` : ''}
        </section>
      </div>
      <div class="grid two">
        <section class="card"><div class="card-header"><div><h3>Class Status</h3><p>Active classes for daily decisions</p></div><button class="button small secondary" type="button" data-action="navigate" data-view="classes">All Classes</button></div>
          <div class="table-wrap"><table><thead><tr><th>Class</th><th>Program / Level</th><th>Students</th><th>Status</th></tr></thead><tbody>${formedClasses.slice(0, 8).map((g) => `<tr><td class="ltr class-code">${esc(g.code)}</td><td>${esc(g.program)}<br><span class="muted">${esc(g.level)}</span></td><td>${g.roster === null || g.roster === undefined ? '—' : num(g.roster)}</td><td><span class="badge ${g.status === 'formed' ? 'green' : g.status === 'closed' ? 'red' : 'neutral'}">${g.status === 'formed' ? 'Active' : g.status === 'closed' ? 'Closed' : 'Inactive'}</span></td></tr>`).join('') || `<tr><td colspan="4" class="table-empty">No active classes are available.</td></tr>`}</tbody></table></div>
        </section>
        <section class="card"><div class="card-header"><div><h3>Student Summary for Selected Day</h3><p>Records for the selected date</p></div><button class="button small secondary" type="button" data-action="navigate" data-view="students">Manage Students</button></div>
          ${miniStats({ total: studentToday.length, present: studentToday.filter((s) => s === 'present').length, late: studentToday.filter((s) => s === 'late').length, absent: studentToday.filter((s) => s === 'absent').length, leave: studentToday.filter((s) => s === 'leave').length, unmarked: Math.max(0, activeStudents - studentToday.filter(Boolean).length) })}
          <div class="quick-actions"><button class="button secondary" type="button" data-action="navigate" data-view="reports">Monthly Report</button><button class="button secondary" type="button" data-action="navigate" data-view="timetable">Review Timetable</button></div>
          <p class="note">The roster total is calculated from active profiles. If a class roster has not been imported, zero means missing data, not an actual zero.</p>
        </section>
      </div>`;
  }

  function slotTabs(all) {
    const tabs = [{ id: 'all', start: '', end: '' }, ...state.slots];
    return `<div class="slot-tabs" role="group" aria-label="Filter by time slot">${tabs.map((slot) => {
      const list = all.filter((s) => slot.id === 'all' || s.slot === slot.id);
      return `<button type="button" aria-pressed="${state.filters.slot === slot.id}" class="slot-tab ${state.filters.slot === slot.id ? 'active' : ''}" data-action="slot" data-slot="${esc(slot.id)}"><strong>${slot.id === 'all' ? 'All Time Slots' : esc(slot.id)}</strong>${slot.start ? `<small>${esc(slot.start)}–${esc(slot.end)}</small>` : `<small>${num(list.length)} sessions</small>`}</button>`;
    }).join('')}</div>`;
  }
  function attendanceFilters() {
    const f = state.filters;
    const days = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
    return `<section class="card flat"><div class="date-shortcuts no-print">
      <button class="button small secondary" type="button" data-action="shift-date" data-days="-1">← Previous Day</button>
      <button class="button small primary" type="button" data-action="date-today">Today</button>
      <button class="button small secondary" type="button" data-action="shift-date" data-days="1">Next Day →</button>
      <span>${esc(formatDate(f.date))} · ${esc(DAY_LABEL[f.day] || '')}</span>
    </div><div class="filters">
      <div class="field"><label for="attendanceDate">Date</label><input id="attendanceDate" type="date" value="${esc(f.date)}" data-filter="date"></div>
      <div class="field"><label for="attendanceDay">Day of Week</label><select id="attendanceDay" data-filter="day">${days.map((day) => `<option value="${day}" ${f.day === day ? 'selected' : ''}>${DAY_LABEL[day]}${day === 'Fri' ? ' (Closed)' : ''}</option>`).join('')}</select></div>
      <div class="field"><label for="attendanceSection">Section</label><select id="attendanceSection" data-filter="section"><option value="">All Sections</option><option value="Boys" ${f.section === 'Boys' ? 'selected' : ''}>Boys</option><option value="Girls" ${f.section === 'Girls' ? 'selected' : ''}>Girls</option></select></div>
      <div class="field"><label for="attendanceFormed">Class Status</label><select id="attendanceFormed" data-filter="formed"><option value="" ${f.formed === '' ? 'selected' : ''}>All</option><option value="1" ${f.formed === '1' ? 'selected' : ''}>Active</option><option value="0" ${f.formed === '0' ? 'selected' : ''}>Inactive</option></select></div>
      <div class="field"><label for="attendanceStatus">Mark Attendance</label><select id="attendanceStatus" data-filter="attendanceStatus"><option value="all" ${f.attendanceStatus === 'all' ? 'selected' : ''}>All Sessions</option><option value="unmarked" ${f.attendanceStatus === 'unmarked' ? 'selected' : ''}>Unmarked Only</option><option value="marked" ${f.attendanceStatus === 'marked' ? 'selected' : ''}>Marked Only</option></select></div>
      <div class="field wide"><label for="attendanceSearch">Search</label><input id="attendanceSearch" type="search" value="${esc(f.search)}" placeholder="Teacher, class, room, program, or skill" data-filter="search"></div>
    </div><p class="note">Changing the weekday also updates the date so attendance is never recorded on the wrong day.</p></section>`;
  }
  function sessionCard(session) {
    const record = teacherRecord(session);
    const status = record.status || '';
    const can = canWrite();
    const fieldPrefix = `attendance-${String(session.id).replace(/[^A-Za-z0-9_-]/g, '-')}`;
    const teacherOptions = state.teachers.map((t) => `<option value="${esc(t.name)}" ${record.substitute === t.name ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
    return `<article class="session-card ${status}">
      <div class="session-top"><div class="session-title"><h3>${esc(session.teacher)}</h3><p><span class="ltr">${esc(session.classCode)}</span> · ${esc(session.program)} · ${esc(session.level)}</p></div><span class="session-time">${esc(session.start)}–${esc(session.end)}</span></div>
      <div class="badges"><span class="badge ${session.formed ? 'green' : 'neutral'}">${session.formed ? 'Active' : 'Inactive'}</span><span class="badge neutral">${esc(sectionLabel(session.section))}</span><span class="badge neutral">Room ${esc(session.room || '—')}</span>${session.mode === 'intensive' ? '<span class="badge blue">Intensive</span>' : ''}<span class="badge neutral">${esc(session.skill || 'Skill not recorded')}</span>${session.students !== null ? `<span class="badge neutral">${num(session.students)} Student</span>` : ''}</div>
      ${can ? `<div class="status-picker" role="group" aria-label="Attendance status for ${esc(session.teacher)}">${STATUS.map((value) => `<button type="button" class="status-button ${status === value ? 'selected' : ''}" data-status="${value}" data-action="teacher-status" data-id="${esc(session.id)}" aria-pressed="${status === value}">${STATUS_LABEL[value]}</button>`).join('')}</div>
      <div class="session-details">
        <div class="field"><label for="${fieldPrefix}-start">Actual Check-in</label><input id="${fieldPrefix}-start" type="time" value="${esc(record.actualStart || '')}" data-attendance-field="actualStart" data-id="${esc(session.id)}"></div>
        <div class="field"><label for="${fieldPrefix}-end">Actual Check-out</label><input id="${fieldPrefix}-end" type="time" value="${esc(record.actualEnd || '')}" data-attendance-field="actualEnd" data-id="${esc(session.id)}"></div>
        <div class="field"><label for="${fieldPrefix}-substitute">Substitute Teacher</label><select id="${fieldPrefix}-substitute" data-attendance-field="substitute" data-id="${esc(session.id)}"><option value="">—</option>${teacherOptions}</select></div>
        <div class="field"><label for="${fieldPrefix}-note">Note / Reason</label><input id="${fieldPrefix}-note" type="text" maxlength="500" value="${esc(record.note || '')}" placeholder="Optional" data-attendance-field="note" data-id="${esc(session.id)}"></div>
      </div>` : `<div class="session-details"><div><span class="field-label">Status</span>${statusBadge(status)}</div><div><span class="field-label">Check-in / Check-out</span><span class="ltr">${esc(record.actualStart || '—')} / ${esc(record.actualEnd || '—')}</span></div><div><span class="field-label">Substitute</span><span>${esc(record.substitute || '—')}</span></div><div><span class="field-label">Note</span><span>${esc(record.note || '—')}</span></div></div>`}
      <div class="session-footer"><span>${record.updatedBy ? `Last updated by: ${esc(record.updatedBy)}` : 'Attendance not recorded yet'}</span><span>${state.queue.some((op) => !op.type && op.sessionId === session.id && op.date === state.filters.date) ? 'Queued for sync' : ''}</span></div>
    </article>`;
  }
  function renderAttendance() {
    const f = state.filters;
    const all = sessionsFor(f.date, f.day);
    const list = filteredSessions();
    const c = counts(list, f.date);
    const percent = c.total ? Math.round(100 * (c.total - c.unmarked) / c.total) : 0;
    const actions = `<button class="button secondary" type="button" data-action="export-daily">Daily CSV</button><button class="button secondary" type="button" data-action="print">Print / PDF</button>`;
    return `${heading('Teacher Attendance', 'Record status, actual time, substitute, and notes for each session', actions)}
      ${attendanceFilters()}
      <section class="card"><div class="card-header"><div><h3>Current List Summary</h3><p>${num(list.length)} sessions matching filters · ${num(percent)}% complete</p></div><span class="badge ${percent === 100 ? 'green' : 'amber'}">${num(c.unmarked)} Unmarked</span></div>
        ${miniStats(c)}<div class="progress-track accent"><span style="width:${percent}%"></span></div>
        ${canWrite() ? `<div class="form-actions no-print"><button class="button primary" type="button" data-action="bulk-present" data-scope="filtered">Mark unmarked sessions in this list as present</button><button class="button secondary" type="button" data-action="bulk-present" data-scope="day">Mark all sessions for this day as present</button><button class="button danger" type="button" data-action="clear-day">Clear attendance for this day</button></div>` : ''}
      </section>
      ${slotTabs(all)}
      <div class="session-list">${list.length ? list.map(sessionCard).join('') : emptyState(f.day === 'Fri' ? 'Friday is closed' : 'No sessions match these filters', 'Change the time-slot or class-status filter to see more.')}</div>`;
  }

  function renderTimetable() {
    const f = state.filters;
    const query = f.ttSearch.trim().toLowerCase();
    const list = state.sessions.filter((s) => s.active !== false && ownSession(s) &&
      (!f.ttDay || s.day === f.ttDay) && (!f.ttSlot || s.slot === f.ttSlot) &&
      (!query || `${s.teacher} ${s.classCode} ${s.room} ${s.level} ${s.skill}`.toLowerCase().includes(query))
    ).sort((a, b) => a.day.localeCompare(b.day) || a.start.localeCompare(b.start) || a.classCode.localeCompare(b.classCode));
    const actions = canAdmin() ? '<button class="button primary" type="button" data-action="new-session">+ New Session</button>' : '';
    return `${heading('Weekly Timetable', `${num(state.sessions.length)} source sessions · v1.17.43 · Only administrators can edit the timetable`, actions)}
      <section class="card flat"><div class="filters">
        <div class="field"><label for="ttDay">Day</label><select id="ttDay" data-filter="ttDay"><option value="">All Days</option>${Object.entries(DAY_LABEL).map(([day, label]) => `<option value="${day}" ${f.ttDay === day ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
        <div class="field"><label for="ttSlot">Time Slot</label><select id="ttSlot" data-filter="ttSlot"><option value="">All Time Slots</option>${state.slots.map((slot) => `<option value="${slot.id}" ${f.ttSlot === slot.id ? 'selected' : ''}>${slot.id} · ${slot.start}–${slot.end}</option>`).join('')}</select></div>
        <div class="field wide"><label for="ttSearch">Search</label><input id="ttSearch" type="search" value="${esc(f.ttSearch)}" placeholder="Teacher, class, room, or skill" data-filter="ttSearch"></div>
      </div><p class="note">${num(list.length)} sessions match these filters. Editing a session does not delete historical attendance.</p></section>
      <section class="card"><div class="table-wrap"><table><thead><tr><th>Day / Time Slot</th><th>Time</th><th>Teacher</th><th>Class & Level</th><th>Room / Skill</th><th>Status</th>${canAdmin() ? '<th>Operations</th>' : ''}</tr></thead><tbody>
        ${list.map((s) => `<tr><td><strong>${esc(DAY_LABEL[s.day] || s.day)}</strong><br><span class="ltr small">${esc(s.slot)}</span></td><td class="ltr nowrap">${esc(s.start)}–${esc(s.end)}</td><td>${esc(s.teacher)}</td><td><span class="ltr">${esc(s.classCode)}</span><br><span class="muted">${esc(s.program)} · ${esc(s.level)}</span></td><td>Room ${esc(s.room || '—')}<br><span class="muted small">${esc(s.skill || '—')}</span></td><td>${s.formed ? '<span class="badge green">Active</span>' : '<span class="badge neutral">Inactive</span>'}</td>${canAdmin() ? `<td><div class="form-actions" style="margin:0"><button class="button small secondary" type="button" data-action="edit-session" data-id="${esc(s.id)}">Edit</button><button class="button small danger" type="button" data-action="delete-session" data-id="${esc(s.id)}">Delete</button></div></td>` : ''}</tr>`).join('') || `<tr><td colspan="${canAdmin() ? 7 : 6}" class="table-empty">No sessions were found.</td></tr>`}
      </tbody></table></div></section>`;
  }

  function renderClasses() {
    const query = state.filters.classSearch.trim().toLowerCase();
    const groups = classGroups().filter((g) => !query || `${g.code} ${g.program} ${g.level} ${g.book} ${g.teachers.join(' ')}`.toLowerCase().includes(query));
    const formed = groups.filter((g) => g.status === 'formed').length;
    const actions = canStudentWrite() ? '<button class="button secondary" type="button" data-action="navigate" data-view="students">Manage Student Rosters</button>' : '';
    return `${heading('Classes', `${num(groups.length)} classes · ${num(formed)} active · roster counts from active students`, actions)}
      <section class="card flat"><div class="field" style="max-width:520px"><label for="classSearch">Search Classes</label><input id="classSearch" type="search" value="${esc(state.filters.classSearch)}" placeholder="Code, program, level, book, or teacher" data-filter="classSearch"></div></section>
      <section class="card"><div class="table-wrap"><table><thead><tr><th>Class</th><th>Program / Level</th><th>Book</th><th>Section / Room</th><th>Capacity / Students</th><th>Sessions / Week</th><th>Status</th><th>Operations</th></tr></thead><tbody>
        ${groups.map((g) => `<tr><td class="ltr strong">${esc(g.code)}</td><td>${esc(g.program)}<br><span class="muted">${esc(g.level)}</span></td><td>${esc(g.book || '—')}</td><td>${esc(sectionLabel(g.section))} / ${esc(g.room || '—')}</td><td>${esc(g.capacity ?? '—')} / <strong>${g.roster === null || g.roster === undefined ? '—' : num(g.roster)}</strong></td><td>${num(g.sessionsPerWeek)}</td><td><span class="badge ${g.status === 'formed' ? 'green' : g.status === 'closed' ? 'red' : 'neutral'}">${g.status === 'formed' ? 'Active' : g.status === 'closed' ? 'Closed' : 'Inactive'}</span></td><td><div class="form-actions" style="margin:0"><button class="button small secondary" type="button" data-action="edit-class" data-id="${esc(g.code)}" ${canClassMeta() ? '' : 'disabled'}>Edit</button><button class="button small" type="button" data-action="open-roster" data-id="${esc(g.code)}">Students (${g.roster === null ? '—' : num(g.roster)})</button></div></td></tr>`).join('') || `<tr><td colspan="8" class="table-empty">No classes were found.</td></tr>`}
      </tbody></table></div><p class="note">Changing class status applies to all sessions in that class. Capacity and book details should be completed only with verified office data.</p></section>`;
  }

  function openModal(title, body) {
    modalReturnFocus = document.activeElement;
    $('modalRoot').innerHTML = `<div class="modal-backdrop" data-action="backdrop-close"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div class="modal-header"><h2 id="modalTitle">${esc(title)}</h2><button class="modal-close" type="button" data-action="close-modal" aria-label="Close">×</button></div>${body}</section></div>`;
    const dialog = $('modalRoot').querySelector('[role="dialog"]');
    const firstField = dialog?.querySelector('input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled])');
    (firstField || dialog?.querySelector('button:not([disabled])'))?.focus({ preventScroll: true });
  }
  function closeModal() {
    const root = $('modalRoot');
    if (!root.children.length) return;
    root.innerHTML = '';
    const target = modalReturnFocus;
    modalReturnFocus = null;
    if (target?.isConnected) target.focus({ preventScroll: true });
  }
  function trapModalFocus(event) {
    const root = $('modalRoot');
    if (event.key !== 'Tab' || !root.children.length) return;
    const focusable = [...root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]):not(.is-hidden), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter((element) => !element.classList.contains('is-hidden'));
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    const inside = root.contains(document.activeElement);
    if (event.shiftKey && (!inside || document.activeElement === first)) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && (!inside || document.activeElement === last)) {
      event.preventDefault(); first.focus();
    }
  }
  function field(name, label, value = '', options = {}) {
    const { type = 'text', full = false, required = false, placeholder = '', min = '', max = '', disabled = false } = options;
    return `<div class="field ${full ? 'full' : ''}"><label for="form-${esc(name)}">${esc(label)}${required ? ' *' : ''}</label><input id="form-${esc(name)}" name="${esc(name)}" type="${esc(type)}" value="${esc(value)}" ${required ? 'required' : ''} ${placeholder ? `placeholder="${esc(placeholder)}"` : ''} ${min !== '' ? `min="${esc(min)}"` : ''} ${max !== '' ? `max="${esc(max)}"` : ''} ${disabled ? 'disabled' : ''}></div>`;
  }
  function selectField(name, label, value, choices, options = {}) {
    const { full = false, required = false, disabled = false } = options;
    return `<div class="field ${full ? 'full' : ''}"><label for="form-${esc(name)}">${esc(label)}${required ? ' *' : ''}</label><select id="form-${esc(name)}" name="${esc(name)}" ${required ? 'required' : ''} ${disabled ? 'disabled' : ''}>${choices.map((choice) => {
      const [choiceValue, choiceLabel] = Array.isArray(choice) ? choice : [choice, choice];
      return `<option value="${esc(choiceValue)}" ${String(value ?? '') === String(choiceValue) ? 'selected' : ''}>${esc(choiceLabel)}</option>`;
    }).join('')}</select></div>`;
  }
  function openSessionEditor(id = '') {
    if (!canAdmin()) return toast('Only administrators can edit the timetable.', 'error');
    const existing = state.sessions.find((s) => s.id === id);
    const s = existing ? { ...existing } : {
      id: '', lessonId: '', day: state.filters.day || 'Sat', slot: 'S001', teacher: '', teacherId: '', classCode: '',
      section: '', program: '', level: '', skill: '', room: '', start: '06:40', end: '07:50', mode: 'regular',
      formed: false, students: null, fromDate: state.filters.date || todayIso(), toDate: state.filters.date || todayIso(), active: true
    };
    const teacherChoices = [['', 'Select a teacher…'], ...state.teachers.map((t) => [t.name, `${t.name}${t.id ? ` (${t.id})` : ''}`])];
    const body = `<form data-form="session"><input type="hidden" name="id" value="${esc(s.id)}">
      <div class="form-grid">
        ${field('classCode', 'Class Code', s.classCode, { required: true, placeholder: 'TH-…' })}
        ${selectField('teacher', 'Teacher', s.teacher, teacherChoices, { required: true })}
        ${field('teacherId', 'Teacher ID', s.teacherId, { placeholder: 'Optional' })}
        ${field('lessonId', 'Lesson ID', s.lessonId, { placeholder: 'Automatically assigned for new sessions' })}
        ${selectField('day', 'Day', s.day, Object.entries(DAY_LABEL).filter(([day]) => day !== 'Fri'), { required: true })}
        ${selectField('slot', 'Time Slot', s.slot, state.slots.map((slot) => [slot.id, `${slot.id} · ${slot.start}–${slot.end}`]), { required: true })}
        ${field('start', 'Start', s.start, { type: 'time', required: true })}
        ${field('end', 'End', s.end, { type: 'time', required: true })}
        ${field('room', 'Room', s.room)}
        ${selectField('section', 'Section', s.section, [['', 'Unassigned'], ['Boys', 'Boys'], ['Girls', 'Girls']])}
        ${field('program', 'Program', s.program)}
        ${field('level', 'Level', s.level)}
        ${field('skill', 'Skill / Book', s.skill, { full: true })}
        ${selectField('mode', 'Session Type', s.mode, [['regular', 'Regular'], ['intensive', 'Intensive']])}
        ${field('students', 'Student Count (optional)', s.students ?? '', { type: 'number', min: 0, max: 500 })}
        ${field('fromDate', 'From Date', s.fromDate, { type: 'date', required: true })}
        ${field('toDate', 'To Date', s.toDate, { type: 'date', required: true })}
        <div class="field full"><label class="checkbox"><input type="checkbox" name="formed" ${s.formed ? 'checked' : ''}> Class is active</label></div>
      </div><div class="form-actions"><button class="button primary" type="submit">Save Session</button><button class="button secondary" type="button" data-action="close-modal">Cancel</button></div></form>`;
    openModal(existing ? 'Edit Timetable Session' : 'Add Timetable Session', body);
  }
  async function saveSessionForm(form) {
    const data = Object.fromEntries(new FormData(form));
    const existing = state.sessions.find((s) => s.id === data.id);
    const session = {
      ...(existing || {}), id: data.id || `${data.lessonId || uid()}-${data.day}`, lessonId: data.lessonId || data.id || uid(),
      classCode: data.classCode.trim(), teacher: data.teacher, teacherId: data.teacherId.trim(), day: data.day, slot: data.slot,
      start: data.start, end: data.end, room: data.room.trim(), section: normalizeSection(data.section.trim()), program: data.program.trim(),
      level: data.level.trim(), skill: data.skill.trim(), mode: data.mode, formed: data.formed === 'on',
      students: data.students === '' ? null : Number(data.students), fromDate: data.fromDate, toDate: data.toDate, active: true
    };
    if (!session.classCode || !session.teacher || !session.start || !session.end || session.start >= session.end || session.fromDate > session.toDate) return toast('Check required fields, day/time, and the date range.', 'error');
    if (session.students !== null && (!Number.isInteger(session.students) || session.students < 0)) return toast('Student count must be a whole number.', 'error');
    try {
      if (!state.demo) {
        if (!canAdmin()) throw new Error('Only administrators can edit the timetable.');
        const result = await api('/timetable/session', { method: 'PUT', body: JSON.stringify(sessionToApi(session)) });
        const saved = mapSession(result.session);
        state.sessions = state.sessions.some((s) => s.id === saved.id) ? state.sessions.map((s) => s.id === saved.id ? saved : s) : [...state.sessions, saved];
      } else {
        state.sessions = state.sessions.some((s) => s.id === session.id) ? state.sessions.map((s) => s.id === session.id ? session : s) : [...state.sessions, session];
      }
      persist(); closeModal(); render(); toast('Session saved.');
    } catch (error) { toast(error.message, 'error'); }
  }
  async function deleteSession(id) {
    const session = state.sessions.find((s) => s.id === id);
    if (!session || !canAdmin()) return toast('You do not have permission to delete sessions.', 'error');
    if (!confirm(`Deactivate ${session.classCode} (${DAY_LABEL[session.day] || session.day} ${session.slot}) in the timetable? Historical attendance will be preserved.`)) return;
    try {
      if (!state.demo) await api('/timetable/session', { method: 'DELETE', body: JSON.stringify({ id }) });
      session.active = false;
      persist(); closeModal(); render(); toast('Session deactivated; history was preserved.');
    } catch (error) { toast(error.message, 'error'); }
  }

  function openClassEditor(code) {
    if (!canClassMeta()) return toast('Only administrators, academic coordinators, or office coordinators can edit classes.', 'error');
    const group = classGroups().find((g) => g.code === code);
    if (!group) return toast('Class not found.', 'error');
    const body = `<form data-form="class"><input type="hidden" name="code" value="${esc(code)}"><div class="form-grid">
      ${field('program', 'Program', group.program, { required: true })}
      ${field('level', 'Level', group.level, { required: true })}
      ${field('book', 'Book', group.book, { full: true })}
      ${selectField('section', 'Section', group.section, [['', 'Unassigned'], ['Boys', 'Boys'], ['Girls', 'Girls']])}
      ${field('room', 'Default Room', group.room)}
      ${field('capacity', 'Capacity', group.capacity ?? '', { type: 'number', min: 0, max: 500 })}
      ${selectField('status', 'Class Status', group.status, [['formed', 'Active'], ['not_formed', 'Inactive'], ['closed', 'Closed']], { required: true })}
      ${field('startDate', 'Start', group.startDate, { type: 'date' })}
      ${field('endDate', 'End', group.endDate, { type: 'date' })}
      <div class="field full"><label for="form-note">Note</label><textarea id="form-note" name="note" maxlength="500">${esc(group.note)}</textarea></div>
      </div><p class="note">The student count is calculated from active students and cannot be overwritten manually.</p><div class="form-actions"><button class="button primary" type="submit">Save Class</button><button class="button secondary" type="button" data-action="close-modal">Cancel</button></div></form>`;
    openModal(`Edit Class ${code}`, body);
  }
  async function saveClassForm(form) {
    const data = Object.fromEntries(new FormData(form));
    const capacity = data.capacity === '' ? null : Number(data.capacity);
    if (capacity !== null && (!Number.isInteger(capacity) || capacity < 0 || capacity > 500)) return toast('Capacity must be between 0 and 500.', 'error');
    if (data.startDate && data.endDate && data.startDate > data.endDate) return toast('End date cannot be before the start date.', 'error');
    const payload = { code: data.code, program: data.program.trim(), level: data.level.trim(), book: data.book.trim(), section: normalizeSection(data.section.trim()), room: data.room.trim(), capacity, status: data.status, startDate: data.startDate, endDate: data.endDate, note: data.note.trim() };
    try {
      let saved;
      if (state.demo) {
        const current = classGroups().find((g) => g.code === data.code);
        saved = mapClass({ ...payload, roster: current?.roster ?? null, roster_total: current?.rosterTotal ?? null, meta_students: current?.metaStudents ?? null });
        state.classes = [...state.classes.filter((c) => c.code !== data.code), saved];
        state.sessions = state.sessions.map((s) => s.classCode === data.code ? { ...s, formed: payload.status === 'formed' } : s);
      } else {
        if (!canClassMeta()) throw new Error('You do not have permission to edit classes.');
        const result = await api('/ams/classes', { method: 'POST', body: JSON.stringify(payload) });
        saved = mapClass(result.class);
        state.classes = [...state.classes.filter((c) => c.code !== data.code), saved];
        state.sessions = state.sessions.map((s) => s.classCode === data.code ? { ...s, formed: payload.status === 'formed' } : s);
        await refreshClasses();
        await refreshDirectory();
      }
      persist(); closeModal(); render(); toast('Class saved.');
    } catch (error) { toast(error.message, 'error'); }
  }

  function classChoices(selected = '') {
    return [['', 'Select a class…'], ...classGroups().map((g) => [g.code, `${g.program} · ${g.level} · ${g.code}`])].map(([value, label]) => [value, label]);
  }
  function studentSessions() {
    const f = state.filters;
    if (!f.stuClass || !f.stuDate) return [];
    const day = dateDay(f.stuDate);
    return state.sessions.filter((s) => s.active !== false && s.classCode === f.stuClass && s.day === day && s.fromDate <= f.stuDate && f.stuDate <= s.toDate).sort((a, b) => a.start.localeCompare(b.start));
  }
  function ensureStudentSession() {
    const sessions = studentSessions();
    if (!sessions.some((s) => s.id === state.filters.stuSession)) state.filters.stuSession = sessions[0]?.id || '';
    return sessions;
  }
  function renderStudents() {
    const f = state.filters;
    const sessions = ensureStudentSession();
    const session = sessions.find((s) => s.id === f.stuSession);
    const roster = state.students.filter((s) => s.classCode === f.stuClass).sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'en'));
    const active = roster.filter((s) => s.active);
    const c = session ? studentCounts(active, f.stuDate, session.id) : { total: active.length, present: 0, late: 0, absent: 0, leave: 0, unmarked: active.length };
    const actions = `<button class="button primary" type="button" data-action="new-student" ${canStudentWrite() ? '' : 'disabled'}>+ Add Student</button><button class="button secondary" type="button" data-action="import-students" ${canStudentWrite() ? '' : 'disabled'}>Import Roster</button>`;
    return `${heading('Students & Attendance', 'Class rosters, session attendance, and monthly student reports', actions)}
      <section class="card flat"><div class="filters">
        <div class="field wide"><label for="stuClass">Class</label><select id="stuClass" data-filter="stuClass">${classChoices(f.stuClass).map(([value, label]) => `<option value="${esc(value)}" ${value === f.stuClass ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></div>
        <div class="field"><label for="stuDate">Attendance Date</label><input id="stuDate" type="date" value="${esc(f.stuDate)}" data-filter="stuDate"></div>
        <div class="field wide"><label for="stuSession">Session on This Date</label><select id="stuSession" data-filter="stuSession">${sessions.length ? sessions.map((s) => `<option value="${esc(s.id)}" ${s.id === f.stuSession ? 'selected' : ''}>${esc(s.slot)} · ${esc(s.start)}–${esc(s.end)} · ${esc(s.teacher)} · ${esc(s.skill)}</option>`).join('') : '<option value="">No session on this date</option>'}</select></div>
      </div>${dayWarning(f.stuDate)}</section>
      <section class="card"><div class="card-header"><div><h3>${esc(f.stuClass || 'No class selected')}</h3><p>${session ? `${esc(session.slot)} · ${esc(session.start)}–${esc(session.end)} · ${esc(session.teacher)}` : 'No session is selected for this date'}</p></div><span class="badge neutral">${num(roster.length)} profiles · ${num(active.length)} active</span></div>
        ${miniStats(c)}
        ${canStudentWrite() && session ? `<div class="form-actions no-print"><button class="button primary" type="button" data-action="bulk-students-present">Mark unmarked students in this session as present</button><button class="button secondary" type="button" data-action="export-student-daily">Daily Attendance CSV</button></div>` : ''}
      </section>
      <div class="session-list">${roster.length ? roster.map((student) => studentCard(student, session)).join('') : emptyState('No students are registered for this class', 'Use “Add Student” or “Import Roster”.')}</div>
      <section class="card" style="margin-top:18px"><div class="card-header"><div><h3>Monthly Student Report</h3><p>Calculated from scheduled sessions and enrollment/transfer dates</p></div><div class="form-actions" style="margin:0"><input type="month" value="${esc(f.stuMonth)}" data-filter="stuMonth" aria-label="Student Report Month"><button class="button secondary" type="button" data-action="export-student-monthly">Monthly CSV</button></div></div>${studentMonthlyTable(f.stuMonth)}</section>`;
  }
  function dayWarning(date) {
    return dateDay(date) === 'Fri' ? '<p class="note" style="color:var(--amber)">Friday is closed; no sessions are calculated for this date.</p>' : '';
  }
  function studentCard(student, session) {
    const record = session ? studentRecord(student.id, state.filters.stuDate, session.id) : {};
    const status = record.status || '';
    const can = canStudentWrite() && !!session && student.active;
    const noteId = `student-note-${String(student.id).replace(/[^A-Za-z0-9_-]/g, '-')}`;
    return `<article class="session-card ${status}"><div class="session-top"><div class="session-title"><h3>${esc(student.name)} ${student.studentCode ? `<span class="badge neutral ltr">${esc(student.studentCode)}</span>` : ''}${student.active ? '' : ' <span class="badge red">Inactive</span>'}</h3><p>${student.fatherName ? `Father: ${esc(student.fatherName)} · ` : ''}${student.phone ? `<span class="ltr">${esc(student.phone)}</span> · ` : ''}${student.joinedDate ? `Enrolled ${esc(student.joinedDate)}` : 'Enrollment date not recorded'}</p></div><span class="ltr small muted">${esc(student.classCode)}</span></div>
      ${student.note ? `<p class="note">${esc(student.note)}</p>` : ''}
      ${can ? `<div class="status-picker" role="group" aria-label="Attendance status for ${esc(student.name)}">${STATUS.map((value) => `<button type="button" class="status-button ${status === value ? 'selected' : ''}" data-status="${value}" data-action="student-status" data-id="${esc(student.id)}" aria-pressed="${status === value}">${STATUS_LABEL[value]}</button>`).join('')}</div><div class="field" style="margin-top:10px"><label for="${noteId}">Attendance Note</label><input id="${noteId}" type="text" maxlength="500" value="${esc(record.note || '')}" placeholder="Reason or details" data-student-field="note" data-id="${esc(student.id)}"></div>` : `<div class="badges">${statusBadge(status)}</div>`}
      <div class="session-footer"><span>${record.updatedBy ? `Last updated by: ${esc(record.updatedBy)}` : 'Attendance not recorded'}</span><div class="form-actions" style="margin:0"><button class="button small secondary" type="button" data-action="edit-student" data-id="${esc(student.id)}" ${canStudentWrite() ? '' : 'disabled'}>Edit Profile</button>${canAcademic() ? `<button class="button small ghost" type="button" data-action="student-history" data-id="${esc(student.id)}">History</button>` : ''}</div></div>
    </article>`;
  }
  function openStudentEditor(id = '') {
    if (!canStudentWrite()) return toast('You do not have permission to edit student profiles.', 'error');
    const student = state.students.find((s) => s.id === id);
    const s = student ? { ...student } : { id: '', classCode: state.filters.stuClass, name: '', fatherName: '', phone: '', joinedDate: state.filters.stuDate, note: '', active: true, status: 'active' };
    const classDisabled = !!student && !state.demo && !canAcademic();
    const body = `<form data-form="student"><input type="hidden" name="id" value="${esc(s.id)}"><div class="form-grid">
      ${field('name', 'Student Name', s.name, { required: true, full: true })}
      ${field('fatherName', 'Father’s Name', s.fatherName)}
      ${field('phone', 'Phone', s.phone, { type: 'tel' })}
      ${field('joinedDate', 'Enrollment Date', s.joinedDate, { type: 'date' })}
      ${selectField('classCode', 'Class', s.classCode, classChoices(s.classCode).slice(1), { required: true, disabled: classDisabled })}
      <div class="field"><span class="field-label">Status</span><label class="checkbox"><input type="checkbox" name="active" ${s.active ? 'checked' : ''}> Active</label></div>
      <div class="field full"><label for="form-note">Note</label><textarea id="form-note" name="note" maxlength="500">${esc(s.note)}</textarea></div>
      </div>${classDisabled ? '<p class="note">To transfer a student, the Academic Coordinator role is required; transfers are recorded in history.</p>' : ''}<div class="form-actions"><button class="button primary" type="submit">Save Student</button><button class="button secondary" type="button" data-action="close-modal">Cancel</button></div></form>`;
    openModal(student ? 'Edit Student Profile' : 'Add Student', body);
  }
  function queueStudentUpsert(student) {
    enqueue({ type: 'studentUpsert', clientOpId: uid(), student: { ...student, classCode: student.classCode, fatherName: student.fatherName, joinedDate: student.joinedDate } });
    syncNow(false);
  }
  async function saveStudentForm(form) {
    const data = Object.fromEntries(new FormData(form));
    const old = state.students.find((s) => s.id === data.id);
    const classCode = data.classCode || old?.classCode || state.filters.stuClass;
    const name = data.name.trim();
    if (!name || !classCode) return toast('Student name and class are required.', 'error');
    const duplicate = state.students.find((s) => s.id !== data.id && s.classCode === classCode && s.name.trim().toLowerCase() === name.toLowerCase());
    if (duplicate) return toast('A student with this name already exists in this class.', 'error');
    if (old && old.classCode !== classCode && !state.demo && !canAcademic()) return toast('The Academic Coordinator role is required to change a student’s class.', 'error');
    const student = {
      ...(old || {}), id: data.id || uid(), classCode, name, fatherName: data.fatherName.trim(), phone: data.phone.trim(),
      joinedDate: data.joinedDate || '', note: data.note.trim(), active: data.active === 'on', status: data.active === 'on' ? 'active' : 'inactive', version: Number(old?.version || 0)
    };
    try {
      if (old && old.classCode !== classCode) {
        if (state.demo) {
          state.students = state.students.map((s) => s.id === student.id ? student : s);
        } else {
          const result = await api('/ams/students/move', { method: 'POST', body: JSON.stringify({ studentId: student.id, toClass: classCode, kind: 'transfer', detail: 'Transfer from profile editor', status: student.active ? 'active' : 'inactive' }) });
          state.students = state.students.map((s) => s.id === student.id ? mapStudent(result.student) : s);
        }
      } else if (state.demo) {
        state.students = old ? state.students.map((s) => s.id === student.id ? student : s) : [...state.students, student];
      } else {
        queueStudentUpsert(student);
      }
      state.filters.stuClass = classCode;
      persist(); closeModal(); render(); toast('Student saved.');
    } catch (error) { toast(error.message, 'error'); }
  }
  function setStudentStatus(id, status) {
    if (!canStudentWrite()) return toast('Your role does not allow attendance recording.', 'error');
    const f = state.filters, sessionId = f.stuSession;
    if (!sessionId) return toast('Select a session first.', 'error');
    const key = studentRecordKey(f.stuDate, sessionId, id);
    const current = state.studentRecords[key] || {};
    const next = { ...current, status: current.status === status ? '' : status };
    state.studentRecords[key] = next;
    enqueue(studentOperation(f.stuDate, sessionId, id, next));
    render(); syncNow(false);
  }
  function setStudentNote(id, note) {
    if (!canStudentWrite()) return;
    const f = state.filters, sessionId = f.stuSession, key = studentRecordKey(f.stuDate, sessionId, id);
    const next = { ...(state.studentRecords[key] || {}), note };
    state.studentRecords[key] = next;
    enqueue(studentOperation(f.stuDate, sessionId, id, next));
    syncNow(false);
  }
  function bulkStudentsPresent() {
    if (!canStudentWrite()) return toast('Your role does not allow attendance recording.', 'error');
    const f = state.filters, sessionId = f.stuSession;
    if (!sessionId) return toast('Select a session.', 'error');
    const students = state.students.filter((s) => s.classCode === f.stuClass && s.active);
    if (!students.length) return toast('No active roster exists for this class.');
    if (!confirm(`Mark ${num(students.filter((s) => !studentRecord(s.id, f.stuDate, sessionId).status).length)} unmarked students in this session as present?`)) return;
    students.forEach((student) => {
      const key = studentRecordKey(f.stuDate, sessionId, student.id);
      const current = state.studentRecords[key] || {};
      if (current.status) return;
      const next = { ...current, status: 'present' };
      state.studentRecords[key] = next;
      enqueue(studentOperation(f.stuDate, sessionId, student.id, next));
    });
    render(); syncNow(false); toast('Unmarked students were marked present.');
  }
  function openStudentImport() {
    if (!canStudentWrite()) return toast('You do not have permission to import rosters.', 'error');
    const body = `<form data-form="student-import"><div class="field"><label for="importClass">Class</label><select id="importClass" name="classCode" required>${classChoices(state.filters.stuClass).slice(1).map(([value, label]) => `<option value="${esc(value)}" ${value === state.filters.stuClass ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></div>
      <div class="field" style="margin-top:13px"><label for="importText">Text or CSV roster</label><textarea id="importText" name="text" rows="9" placeholder="Name, father’s name, phone, note; one student per line"></textarea><p class="note">Format: name, father’s name, phone, note. Three columns are also accepted. Duplicate names in the same class are rejected.</p></div>
      <div class="form-actions"><label class="button secondary">Choose CSV/TXT file<input type="file" accept=".csv,.txt" data-student-file class="is-hidden"></label><button class="button primary" type="submit">Import Roster</button><button class="button secondary" type="button" data-action="close-modal">Cancel</button></div></form>`;
    openModal('Import Student Roster', body);
  }
  async function importStudentsForm(form) {
    const data = Object.fromEntries(new FormData(form));
    const text = data.text.trim();
    if (!data.classCode || !text) return toast('Select a class and roster.', 'error');
    try {
      if (!state.demo) {
        const result = await api('/students/import', { method: 'POST', body: JSON.stringify({ classCode: data.classCode, text }) });
        await refreshDirectory();
        closeModal(); state.filters.stuClass = data.classCode; render();
        toast(`Added: ${num(result.added)} · Duplicates: ${num(result.duplicates)} · Invalid: ${num(result.invalid)}`);
        return;
      }
      let added = 0, duplicates = 0, invalid = 0;
      text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).forEach((line) => {
        const parts = line.split(/[,;\t]/).map((part) => part.trim());
        const item = parts.length >= 4 ? { name: parts[0], fatherName: parts[1], phone: parts[2], note: parts.slice(3).join(', ') } : { name: parts[0] || '', fatherName: '', phone: parts[1] || '', note: parts[2] || '' };
        if (!item.name) { invalid += 1; return; }
        if (state.students.some((s) => s.classCode === data.classCode && s.name.trim().toLowerCase() === item.name.toLowerCase())) { duplicates += 1; return; }
        state.students.push({ id: uid(), classCode: data.classCode, name: item.name, fatherName: item.fatherName, phone: item.phone, joinedDate: '', note: item.note, active: true, status: 'active', version: 0 });
        added += 1;
      });
      state.filters.stuClass = data.classCode; persist(); closeModal(); render(); toast(`Added: ${num(added)} · Duplicates: ${num(duplicates)} · Invalid: ${num(invalid)}`);
    } catch (error) { toast(error.message, 'error'); }
  }
  async function openStudentHistory(id) {
    const student = state.students.find((s) => s.id === id);
    if (!student) return;
    let history = state.studentHistory.filter((h) => h.student_id === id);
    if (!state.demo && canAcademic()) {
      try { history = (await api(`/ams/students/history?studentId=${encodeURIComponent(id)}`)).history || history; } catch { /* local history remains available */ }
    }
    openModal(`History for ${student.name}`, history.length ? `<div class="table-wrap"><table><thead><tr><th>Time</th><th>Operations</th><th>From / To Class</th><th>Details</th><th>User</th></tr></thead><tbody>${history.map((h) => `<tr><td>${esc(h.at || '—')}</td><td>${esc(h.kind)}</td><td class="ltr">${esc(h.from_class || '—')} → ${esc(h.to_class || '—')}</td><td>${esc(h.detail || '—')}</td><td>${esc(h.actor_email || '—')}</td></tr>`).join('')}</tbody></table></div>` : emptyState('No changes have been recorded yet.'));
  }

  function teacherWorkload(name) {
    const sessions = state.sessions.filter((s) => s.active !== false && s.teacher === name);
    return { sessions: sessions.length, classes: new Set(sessions.map((s) => s.classCode)).size, skills: [...new Set(sessions.map((s) => s.skill).filter(Boolean))], days: [...new Set(sessions.map((s) => s.day))] };
  }
  function renderTeachers() {
    if (!state.teachers.length) state.teachers = D.teachers.map((name, index) => ({ id: `T${index + 1}`, name, active: true, version: 0 }));
    const query = state.filters.teacherSearch?.trim().toLowerCase() || '';
    const teachers = state.teachers.filter((t) => !query || `${t.name} ${t.email} ${t.qualification}`.toLowerCase().includes(query));
    const leave = state.leave || [];
    return `${heading('Teachers', 'Profiles, weekly workload, and leave', canAcademic() ? '<button class="button secondary" type="button" data-action="new-leave">+ Record Leave</button>' : '')}
      <section class="card flat"><div class="field" style="max-width:520px"><label for="teacherSearch">Search Teachers</label><input id="teacherSearch" type="search" value="${esc(state.filters.teacherSearch || '')}" placeholder="Name, email, or qualification" data-filter="teacherSearch"></div></section>
      <div class="session-list">${teachers.map((teacher) => {
        const workload = teacherWorkload(teacher.name);
        return `<article class="session-card"><div class="session-top"><div class="session-title"><h3>${esc(teacher.name)} ${teacher.active ? '' : '<span class="badge red">Inactive</span>'}</h3><p>${num(workload.sessions)} sessions / week · ${num(workload.classes)} classes · ${esc(workload.days.map((d) => DAY_LABEL[d] || d).join(', '))}</p></div><span class="badge ${teacher.active ? 'green' : 'neutral'}">${teacher.active ? 'Active' : 'Inactive'}</span></div>
          <div class="badges">${workload.skills.map((skill) => `<span class="badge neutral">${esc(skill)}</span>`).join('')}</div>
          <p class="note">${teacher.phone ? `Phone: <span class="ltr">${esc(teacher.phone)}</span><br>` : ''}${teacher.email ? `Email: <span class="ltr">${esc(teacher.email)}</span><br>` : ''}${teacher.qualification ? `Qualification: ${esc(teacher.qualification)}<br>` : ''}${teacher.note ? esc(teacher.note) : 'Phone, email, and qualifications should be completed only with verified office data.'}</p>
          <div class="form-actions"><button class="button small secondary" type="button" data-action="edit-teacher" data-id="${esc(teacher.id)}" ${canAdmin() ? '' : 'disabled'}>Edit Profile</button></div></article>`;
      }).join('') || emptyState('No teachers were found.')}</div>
      ${canAcademic() ? `<section class="card" style="margin-top:18px"><div class="card-header"><div><h3>Teacher Leave</h3><p>Recent requests</p></div></div>${leave.length ? `<div class="table-wrap"><table><thead><tr><th>Teacher</th><th>Date Range</th><th>Type / Reason</th><th>Recorded By</th></tr></thead><tbody>${leave.map((item) => `<tr><td>${esc(item.teacher_name || item.teacherId)}</td><td class="ltr">${esc(item.from_date)} → ${esc(item.to_date)}</td><td>${esc(item.kind || 'leave')} · ${esc(item.reason || '—')}</td><td>${esc(item.created_by || '—')}</td></tr>`).join('')}</tbody></table></div>` : emptyState('No leave has been recorded.')}</section>` : ''}`;
  }
  function openTeacherEditor(id) {
    if (!canAdmin()) return toast('Only administrators can edit teacher profiles.', 'error');
    const teacher = state.teachers.find((t) => t.id === id);
    if (!teacher) return toast('Teacher not found.', 'error');
    const body = `<form data-form="teacher"><input type="hidden" name="id" value="${esc(teacher.id)}"><div class="form-grid">
      ${field('name', 'Name', teacher.name, { required: true })}
      ${field('phone', 'Phone', teacher.phone, { type: 'tel' })}
      ${field('email', 'Email', teacher.email, { type: 'email' })}
      ${field('qualification', 'Education / Qualification', teacher.qualification)}
      <div class="field"><span class="field-label">Status</span><label class="checkbox"><input type="checkbox" name="active" ${teacher.active ? 'checked' : ''}> Active</label></div>
      <div class="field full"><label for="form-note">Note</label><textarea id="form-note" name="note" maxlength="500">${esc(teacher.note)}</textarea></div>
      </div><div class="form-actions"><button class="button primary" type="submit">Save Profile</button><button class="button secondary" type="button" data-action="close-modal">Cancel</button></div></form>`;
    openModal(`Edit Profile ${teacher.name}`, body);
  }
  function saveTeacherForm(form) {
    const data = Object.fromEntries(new FormData(form));
    const teacher = state.teachers.find((t) => t.id === data.id);
    if (!teacher || !canAdmin()) return toast('You do not have permission to edit profiles.', 'error');
    if (data.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email)) return toast('Invalid teacher email.', 'error');
    const updated = { ...teacher, name: data.name.trim() || teacher.name, phone: data.phone.trim(), email: data.email.trim().toLowerCase(), qualification: data.qualification.trim(), note: data.note.trim(), active: data.active === 'on' };
    if (state.demo) {
      state.teachers = state.teachers.map((t) => t.id === teacher.id ? updated : t);
      persist(); closeModal(); render(); toast('Profile saved.');
    } else {
      enqueue({ type: 'teacherUpsert', clientOpId: uid(), teacher: updated });
      closeModal(); render(); toast('Profile saved to the sync queue.'); syncNow(false);
    }
  }
  function openLeaveEditor() {
    if (!canAcademic()) return toast('You do not have permission to record leave.', 'error');
    const teacherChoices = [['', 'Select a teacher…'], ...state.teachers.map((t) => [t.id, t.name])];
    const body = `<form data-form="leave"><div class="form-grid">
      ${selectField('teacherId', 'Teacher', '', teacherChoices, { required: true, full: true })}
      ${field('fromDate', 'From Date', state.filters.date, { type: 'date', required: true })}
      ${field('toDate', 'To Date', state.filters.date, { type: 'date', required: true })}
      ${selectField('kind', 'Type', 'leave', [['leave', 'Leave'], ['sick', 'Sick Leave'], ['other', 'Other']])}
      <div class="field full"><label for="form-reason">Reason</label><textarea id="form-reason" name="reason" maxlength="500" required></textarea></div>
      </div><div class="form-actions"><button class="button primary" type="submit">Record Leave</button><button class="button secondary" type="button" data-action="close-modal">Cancel</button></div></form>`;
    openModal('Record Teacher Leave', body);
  }
  async function saveLeaveForm(form) {
    const data = Object.fromEntries(new FormData(form));
    const teacher = state.teachers.find((t) => t.id === data.teacherId);
    if (!teacher || !data.fromDate || !data.toDate || data.fromDate > data.toDate || !data.reason.trim()) return toast('Select a teacher, date range, and reason.', 'error');
    try {
      if (state.demo) {
        state.leave = [{ id: uid(), teacher_id: teacher.id, teacher_name: teacher.name, from_date: data.fromDate, to_date: data.toDate, kind: data.kind, reason: data.reason.trim(), created_by: 'demo' }, ...(state.leave || [])];
      } else {
        await api('/ams/teacher-leave', { method: 'POST', body: JSON.stringify({ teacherId: teacher.id, teacherName: teacher.name, fromDate: data.fromDate, toDate: data.toDate, kind: data.kind, reason: data.reason.trim() }) });
        state.leave = (await optionalApi('/ams/teacher-leave'))?.leave || state.leave;
      }
      closeModal(); render(); toast('Leave recorded.');
    } catch (error) { toast(error.message, 'error'); }
  }

  function classAtDate(student, date) {
    const changes = state.studentHistory.filter((h) => h.student_id === student.id && ['transfer', 'promote'].includes(h.kind)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
    let current = changes.length ? changes[0].from_class : student.classCode;
    changes.forEach((change) => {
      if (String(change.at || '').slice(0, 10) <= date) current = change.to_class || current;
    });
    return current || student.classCode;
  }
  function monthlyRows() {
    const month = state.filters.month;
    const rows = new Map();
    const rowFor = (name) => {
      if (!rows.has(name)) rows.set(name, { teacher: name, scheduled: 0, present: 0, late: 0, absent: 0, leave: 0, unmarked: 0, lateMinutes: 0, earlyMinutes: 0, substituted: 0 });
      return rows.get(name);
    };
    state.teachers.forEach((teacher) => rowFor(teacher.name));
    eachDate(month, (date) => {
      const day = dateDay(date);
      if (day === 'Fri') return;
      sessionsFor(date, day).filter((session) => session.formed).forEach((session) => {
        const row = rowFor(session.teacher);
        const record = teacherRecord(session, date);
        row.scheduled += 1;
        if (record.status && row[record.status] !== undefined) row[record.status] += 1; else row.unmarked += 1;
        if (record.actualStart) row.lateMinutes += Math.max(0, minutesBetween(session.start, record.actualStart));
        if (record.actualEnd) row.earlyMinutes += Math.max(0, minutesBetween(record.actualEnd, session.end));
        if (record.substitute) row.substituted += 1;
      });
    });
    return [...rows.values()].map((row) => ({ ...row, rate: row.scheduled ? Math.round(100 * (row.present + row.late) / row.scheduled) : 0 })).sort((a, b) => a.teacher.localeCompare(b.teacher, 'en'));
  }
  function minutesBetween(start, end) {
    if (!start || !end) return 0;
    const [sh, sm] = start.split(':').map(Number), [eh, em] = end.split(':').map(Number);
    return (eh * 60 + em) - (sh * 60 + sm);
  }
  function studentMonthlyRows(month = state.filters.stuMonth) {
    if (!month) return [];
    const students = state.students.filter((student) => student.active || Object.keys(state.studentRecords).some((key) => key.split('|')[2] === student.id));
    return students.map((student) => {
      const row = { student, scheduled: 0, present: 0, late: 0, absent: 0, leave: 0, unmarked: 0, streak: 0, maxStreak: 0, absenceDates: [] };
      eachDate(month, (date) => {
        if (dateDay(date) === 'Fri' || (student.joinedDate && date < student.joinedDate)) return;
        const code = classAtDate(student, date), day = dateDay(date);
        state.sessions.filter((s) => s.active !== false && s.formed && s.classCode === code && s.day === day && s.fromDate <= date && date <= s.toDate).forEach((session) => {
          row.scheduled += 1;
          const record = studentRecord(student.id, date, session.id);
          if (record.status && row[record.status] !== undefined) {
            row[record.status] += 1;
            if (record.status === 'absent') {
              row.streak += 1; row.maxStreak = Math.max(row.maxStreak, row.streak); row.absenceDates.push(date);
            } else { row.streak = 0; row.absenceDates = []; }
          } else { row.unmarked += 1; row.streak = 0; row.absenceDates = []; }
        });
      });
      row.rate = row.scheduled ? Math.round(100 * (row.present + row.late) / row.scheduled) : 0;
      return row;
    }).sort((a, b) => a.student.classCode.localeCompare(b.student.classCode) || a.student.name.localeCompare(b.student.name, 'en'));
  }
  function studentMonthlyTable(month) {
    const rows = studentMonthlyRows(month);
    if (!rows.length) return emptyState('There are no active students for this report.');
    return `<div class="table-wrap"><table><thead><tr><th>Student / Class</th><th>Scheduled</th><th>Present</th><th>Late</th><th>Absent</th><th>Excused</th><th>Unmarked</th><th>Consecutive Absences</th><th>Attendance Rate</th></tr></thead><tbody>${rows.map((row) => `<tr><td><strong>${esc(row.student.name)}</strong><br><span class="ltr muted">${esc(row.student.classCode)}</span></td><td>${num(row.scheduled)}</td><td>${num(row.present)}</td><td>${num(row.late)}</td><td>${num(row.absent)}</td><td>${num(row.leave)}</td><td>${num(row.unmarked)}</td><td>${row.maxStreak >= 3 ? `<span class="badge red">${num(row.maxStreak)}</span>` : num(row.maxStreak)}</td><td><strong>${num(row.rate)}%</strong></td></tr>`).join('')}</tbody></table></div>`;
  }
  function teacherMonthlyTable() {
    const rows = monthlyRows();
    return `<div class="table-wrap"><table><thead><tr><th>Teacher</th><th>Scheduled</th><th>Present</th><th>Late</th><th>Late Minutes</th><th>Absent</th><th>Excused</th><th>Early Departure Minutes</th><th>Substitute</th><th>Unmarked</th><th>Attendance Rate</th></tr></thead><tbody>${rows.map((row) => `<tr><td><strong>${esc(row.teacher)}</strong></td><td>${num(row.scheduled)}</td><td>${num(row.present)}</td><td>${num(row.late)}</td><td>${num(row.lateMinutes)}</td><td>${num(row.absent)}</td><td>${num(row.leave)}</td><td>${num(row.earlyMinutes)}</td><td>${num(row.substituted)}</td><td>${num(row.unmarked)}</td><td><strong>${num(row.rate)}%</strong></td></tr>`).join('') || `<tr><td colspan="11" class="table-empty">No data is available for this month.</td></tr>`}</tbody></table></div>`;
  }
  function dailyRows() {
    const date = state.filters.reportDate;
    return sessionsFor(date, dateDay(date)).filter((s) => s.formed);
  }
  function dailyTable() {
    const list = dailyRows();
    return `<div class="table-wrap"><table><thead><tr><th>Time Slot</th><th>Teacher</th><th>Class</th><th>Room</th><th>Status</th><th>Check-in / Check-out</th><th>Substitute</th><th>Note</th></tr></thead><tbody>${list.map((s) => {
      const record = teacherRecord(s, state.filters.reportDate);
      return `<tr><td><strong>${esc(s.slot)}</strong><br><span class="ltr muted">${esc(s.start)}–${esc(s.end)}</span></td><td>${esc(s.teacher)}</td><td class="ltr">${esc(s.classCode)}</td><td>${esc(s.room || '—')}</td><td>${statusBadge(record.status)}</td><td class="ltr">${esc(record.actualStart || '—')} / ${esc(record.actualEnd || '—')}</td><td>${esc(record.substitute || '—')}</td><td>${esc(record.note || '—')}</td></tr>`;
    }).join('') || `<tr><td colspan="8" class="table-empty">${dateDay(state.filters.reportDate) === 'Fri' ? 'Friday is closed.' : 'No session is scheduled for this date.'}</td></tr>`}</tbody></table></div>`;
  }
  function localAbsenceAlerts() {
    return studentMonthlyRows(state.filters.month).filter((row) => row.maxStreak >= 3).map((row) => ({ student_id: row.student.id, name: row.student.name, class_code: row.student.classCode, maxStreak: row.maxStreak, dates: row.absenceDates }));
  }
  function renderReports() {
    const f = state.filters, tab = f.reportTab;
    const actions = `<button class="button secondary" type="button" data-action="print">Print / PDF</button><button class="button primary" type="button" data-action="export-report">Report CSV</button>`;
    const tabs = `<div class="form-actions no-print" role="group" aria-label="Report type" style="margin:0 0 16px"><button class="button ${tab === 'teacher' ? 'primary' : 'secondary'}" type="button" data-action="report-tab" data-tab="teacher" aria-pressed="${tab === 'teacher'}">Monthly Teacher Report</button><button class="button ${tab === 'student' ? 'primary' : 'secondary'}" type="button" data-action="report-tab" data-tab="student" aria-pressed="${tab === 'student'}">Monthly Student Report</button><button class="button ${tab === 'daily' ? 'primary' : 'secondary'}" type="button" data-action="report-tab" data-tab="daily" aria-pressed="${tab === 'daily'}">Daily Report</button></div>`;
    let content = '';
    if (tab === 'teacher') {
      const rows = monthlyRows(), scheduled = rows.reduce((sum, row) => sum + row.scheduled, 0), unmarked = rows.reduce((sum, row) => sum + row.unmarked, 0);
      content = `<section class="card flat"><div class="filters"><div class="field"><label for="reportMonth">Report Month</label><input id="reportMonth" type="month" value="${esc(f.month)}" data-filter="month"></div></div><p class="note">${esc(f.month)} · ${num(scheduled)} scheduled sessions · ${num(unmarked)} unmarked. Attendance rate includes present and late.</p></section><section class="card">${teacherMonthlyTable()}</section>`;
    } else if (tab === 'student') {
      const alerts = localAbsenceAlerts();
      content = `<section class="card flat"><div class="filters"><div class="field"><label for="reportStudentMonth">Report Month</label><input id="reportStudentMonth" type="month" value="${esc(f.month)}" data-filter="month"></div></div><p class="note">Consecutive absences are calculated from scheduled sessions; unmarked sessions are not counted as absences.</p></section>${alerts.length ? `<section class="card"><div class="card-header"><div><h3>Consecutive Absence Alert (3 or more sessions)</h3></div></div><div class="alert-list">${alerts.map((alert) => `<div class="alert-row danger"><span>●</span><div><strong>${esc(alert.name)}</strong> · <span class="ltr">${esc(alert.class_code)}</span> · ${num(alert.maxStreak)} consecutive absences</div></div>`).join('')}</div></section>` : ''}<section class="card">${studentMonthlyTable(f.month)}</section>`;
    } else {
      content = `<section class="card flat"><div class="filters"><div class="field"><label for="reportDate">Report Date</label><input id="reportDate" type="date" value="${esc(f.reportDate)}" data-filter="reportDate"></div></div>${dayWarning(f.reportDate)}</section><section class="card">${dailyTable()}</section>`;
    }
    return `${heading('Operational Reports', 'Printable reports and CSV exports based on data from this device or server', actions)}${tabs}${content}`;
  }

  function renderSettings() {
    const user = state.serverUser;
    const role = user ? ROLE_LABEL[user.role] || user.role : 'Local version';
    const admin = canAdmin() && !!user;
    return `${heading('Settings & Backup', 'Connection, roles, local data, and PWA installation', '<button class="button secondary" type="button" data-action="sync">Sync Now</button>')}
      <div class="grid two">
        <section class="card"><div class="card-header"><div><h3>Connection Status</h3><p>${state.demo ? 'Local demo data' : 'Cloudflare Pages Functions + D1'}</p></div><span class="badge ${state.lastSyncError ? 'red' : 'green'}">${state.lastSyncError ? 'Needs Review' : 'Ready'}</span></div>
          <p class="note">${user ? `User: <span class="ltr">${esc(user.email)}</span><br>Role: ${esc(role)}` : 'For organizational use, Cloudflare Access and server roles are enabled.'}</p>
          <p class="note">Queued operations: <strong>${num(state.queue.length)}</strong>${state.lastSyncAt ? `<br>Last sync: ${esc(new Date(state.lastSyncAt).toLocaleString('en-US'))}` : ''}</p>
          ${state.lastSyncError ? `<p class="note" style="color:var(--red)">${esc(state.lastSyncError)}</p>` : ''}
          ${state.queue.filter((op) => op.rejected).length ? `<div class="alert-list">${state.queue.filter((op) => op.rejected).map((op) => `<div class="alert-row danger"><span>●</span><div><strong>Rejected operation</strong><div class="small">${esc(op.type || 'teacher attendance')} · ${esc(op.date || '')} · ${esc(op.sessionId || op.student?.id || op.teacher?.id || '')}<br>${esc(op.rejected)}</div><div class="form-actions" style="margin:6px 0 0"><button class="button small secondary" type="button" data-action="retry-rejected" data-id="${esc(op.clientOpId)}">Retry</button><button class="button small danger" type="button" data-action="delete-rejected" data-id="${esc(op.clientOpId)}">Delete</button></div></div></div>`).join('')}</div>` : ''}
        </section>
        <section class="card"><div class="card-header"><div><h3>Security & Access</h3><p>Sign-in and roles are verified on the server</p></div></div><p class="note">The demo password and browser lock are not used for organizational access. Cloudflare Access allows only approved emails; administrator, academic coordinator, office coordinator, attendance coordinator, teacher, and viewer roles are applied separately.</p><p class="note">No financial or ERP data is stored in this AMS.</p></section>
      </div>
      ${admin ? `<section class="card"><div class="card-header"><div><h3>Users & Audit Log</h3><p>Administrator access only</p></div><div class="form-actions" style="margin:0"><button class="button small secondary" type="button" data-action="new-user">+ Add User</button><button class="button small secondary" type="button" data-action="load-audit">Refresh Audit Log</button></div></div><div id="usersList">${(state.users || []).length ? `<div class="table-wrap"><table><thead><tr><th>User</th><th>Role</th><th>Linked Teacher</th><th>Status</th><th>Operations</th></tr></thead><tbody>${state.users.map((u) => `<tr><td class="ltr">${esc(u.email)}</td><td>${esc(ROLE_LABEL[u.role] || u.role)}</td><td>${esc(state.teachers.find((t) => t.id === u.teacher_id)?.name || u.teacher_id || '—')}</td><td>${u.active ? 'Active' : 'Inactive'}</td><td><button class="button small secondary" type="button" data-action="edit-user" data-id="${esc(u.email)}">Edit</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="note">Click Refresh to view users.</p>'}</div><div id="auditList" style="margin-top:14px">${(state.audit || []).length ? `<div class="table-wrap"><table><thead><tr><th>Time</th><th>User</th><th>Operations</th><th>Item</th></tr></thead><tbody>${state.audit.map((a) => `<tr><td>${esc(a.at)}</td><td class="ltr">${esc(a.actor_email)}</td><td>${esc(a.action)}</td><td class="ltr">${esc(a.entity_id)}</td></tr>`).join('')}</tbody></table></div>` : ''}</div></section>` : ''}
      <div class="grid two">
        <section class="card"><div class="card-header"><div><h3>Local Data Backup</h3><p>Export JSON/CSV without changing the server</p></div></div><div class="form-actions"><button class="button secondary" type="button" data-action="export-backup">Download JSON</button><button class="button secondary" type="button" data-action="import-backup">Import JSON</button><input type="file" accept="application/json" data-backup-file class="is-hidden" aria-label="Import JSON backup file">${!state.demo && canAdmin() ? '<button class="button secondary" type="button" data-action="server-export" data-format="csv">Server CSV</button>' : ''}</div><p class="note">Importing a backup changes only the local cache and does not overwrite D1.</p></section>
        <section class="card"><div class="card-header"><div><h3>Install on Mobile</h3><p>Installable PWA over HTTPS</p></div></div><p class="note">Android: Chrome → Install app / Add to Home screen.<br>iPhone: Share → Add to Home Screen.</p>${!state.demo ? `<button class="button danger" type="button" data-action="reset-local" disabled title="Server data deletion is not allowed">Delete Server Data</button>` : '<button class="button danger" type="button" data-action="reset-local">Delete Local Demo Attendance</button>'}</section>
      </div>`;
  }
  async function loadSettingsData() {
    if (state.demo || !state.serverUser) return;
    if (canAdmin()) {
      const [users, audit, leave] = await Promise.all([optionalApi('/users'), optionalApi('/audit?limit=100'), optionalApi('/ams/teacher-leave')]);
      if (users?.users) state.users = users.users;
      if (audit?.audit) state.audit = audit.audit;
      if (leave?.leave) state.leave = leave.leave;
    } else {
      const leave = await optionalApi('/ams/teacher-leave');
      if (leave?.leave) state.leave = leave.leave;
    }
    if (state.view === 'settings' || state.view === 'teachers') render();
  }
  function openUserEditor(email = '') {
    if (!canAdmin() || state.demo) return toast('User management is available only on the server for administrators.', 'error');
    const existing = (state.users || []).find((u) => u.email === email) || {};
    const teacherChoices = [['', 'No linked teacher'], ...state.teachers.map((t) => [t.id, `${t.name} (${t.id})`])];
    const body = `<form data-form="user"><div class="form-grid">${field('email', 'Email', existing.email || '', { type: 'email', required: true, full: true })}${field('name', 'Name', existing.name || '', { required: true })}${selectField('role', 'Role', existing.role || 'office', [['office', 'Office Coordinator'], ['academic', 'Academic Coordinator'], ['attendance', 'Attendance Coordinator'], ['teacher', 'Teacher'], ['viewer', 'Viewer'], ['admin', 'Administrator']], { required: true })}${selectField('teacherId', 'Linked Teacher (required for Teacher role)', existing.teacher_id || '', teacherChoices)}<div class="field"><span class="field-label">Status</span><label class="checkbox"><input type="checkbox" name="active" ${existing.email ? (existing.active ? 'checked' : '') : 'checked'}> Active</label></div></div><p class="note">Uncheck Active to deactivate this user; deactivated users cannot sign in to the AMS.</p><div class="form-actions"><button class="button primary" type="submit">Save User</button><button class="button secondary" type="button" data-action="close-modal">Cancel</button></div></form>`;
    openModal(existing.email ? 'Edit User' : 'Add User', body);
  }
  async function saveUserForm(form) {
    const data = Object.fromEntries(new FormData(form));
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email) || !data.name.trim()) return toast('Enter an email and name.', 'error');
    if (data.role === 'teacher' && !data.teacherId) return toast('Teacher role requires a linked teacher.', 'error');
    try {
      await api('/users', { method: 'POST', body: JSON.stringify({ email: data.email.trim(), name: data.name.trim(), role: data.role, teacherId: data.teacherId || null, active: data.active === 'on' }) });
      closeModal(); await loadSettingsData(); toast('User saved.');
    } catch (error) { toast(error.message, 'error'); }
  }

  function setTeacherStatus(id, status) {
    if (!canWrite()) return toast('Your role does not allow attendance recording.', 'error');
    const session = state.sessions.find((s) => s.id === id);
    if (!session) return;
    const date = state.filters.date, key = teacherRecordKey(date, id);
    const current = state.records[key] || {};
    const next = { ...current, status: current.status === status ? '' : status };
    state.records[key] = next;
    enqueue(teacherOperation(date, session, next));
    render(); syncNow(false);
  }
  function setTeacherField(id, field, value) {
    if (!canWrite()) return toast('Your role does not allow attendance editing.', 'error');
    const session = state.sessions.find((s) => s.id === id);
    if (!session) return;
    const date = state.filters.date, key = teacherRecordKey(date, id);
    const next = { ...(state.records[key] || {}), [field]: value };
    state.records[key] = next;
    enqueue(teacherOperation(date, session, next));
    persist(); syncNow(false);
  }
  function bulkPresent(scope) {
    if (!canWrite()) return toast('Your role does not allow attendance recording.', 'error');
    const list = (scope === 'day' ? sessionsFor(state.filters.date, state.filters.day).filter((s) => s.formed) : filteredSessions()).filter((s) => !teacherRecord(s).status);
    if (!list.length) return toast('There are no unmarked sessions in this selection.');
    if (!confirm(`Mark ${num(list.length)} unmarked sessions ${scope === 'day' ? 'for this day' : 'in this list'} as present?`)) return;
    list.forEach((session) => {
      const key = teacherRecordKey(state.filters.date, session.id);
      const next = { ...(state.records[key] || {}), status: 'present' };
      state.records[key] = next;
      enqueue(teacherOperation(state.filters.date, session, next));
    });
    render(); syncNow(false); toast('Selected sessions were marked present.');
  }
  function clearDay() {
    if (!canWrite()) return toast('Your role does not allow attendance editing.', 'error');
    const list = sessionsFor(state.filters.date, state.filters.day).filter((s) => s.formed).filter((s) => teacherRecord(s).status || teacherRecord(s).note || teacherRecord(s).actualStart || teacherRecord(s).actualEnd);
    if (!list.length) return toast('No attendance has been recorded for this day.');
    if (!confirm(`Reset attendance for ${num(list.length)} sessions on this day to “Unmarked”? Times and notes will be preserved, and server records and audit history will remain.`)) return;
    list.forEach((session) => {
      const key = teacherRecordKey(state.filters.date, session.id);
      const next = { ...(state.records[key] || {}), status: '' };
      state.records[key] = next;
      enqueue(teacherOperation(state.filters.date, session, next));
    });
    render(); syncNow(false); toast('Attendance for the selected day was queued for sync.');
  }
  function resolveServerVersion() {
    const conflict = state.conflict;
    if (!conflict?.item?.server) return;
    if (!confirm('Discard this local operation and load the current server version?')) return;
    const { item } = conflict;
    state.queue = state.queue.filter((op) => op.clientOpId !== item.clientOpId);
    if (item.server.student_id) mergeStudentRecord(item.server); else mergeTeacherRecord(item.server);
    state.conflict = null; state.lastSyncError = '';
    persist(); render(); syncNow(false);
    toast('Server version loaded.');
  }
  function retryConflict() {
    const conflict = state.conflict;
    if (!conflict?.item?.server) return;
    if (!confirm('Overwrite the current server version with your local change?')) return;
    const queued = state.queue.find((op) => op.clientOpId === conflict.item.clientOpId);
    if (!queued) { state.conflict = null; render(); return; }
    queued.baseVersion = Number(conflict.item.server.version || 0);
    state.conflict = null; state.lastSyncError = '';
    enqueue(queued); syncNow(false);
  }
  function dismissConflict() {
    state.conflict = null;
    render();
  }

  function csvCell(value) {
    let text = String(value ?? '');
    // Prevent spreadsheet formula execution when a name/note comes from a roster import.
    if (typeof value === 'string' && /^\s*[=+@-]/.test(text)) text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  }
  function downloadText(filename, text, type = 'text/plain;charset=utf-8') {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob), anchor = document.createElement('a');
    anchor.href = url; anchor.download = filename; document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function downloadCsv(filename, rows) {
    downloadText(filename, `\ufeff${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`, 'text/csv;charset=utf-8');
  }
  function exportDaily(date = state.filters.date) {
    const rows = [['date', 'day', 'slot', 'teacher', 'class', 'section', 'program', 'level', 'skill', 'room', 'start', 'end', 'status', 'actual_start', 'actual_end', 'substitute', 'note']];
    sessionsFor(date, dateDay(date)).filter((s) => s.formed).forEach((s) => {
      const r = teacherRecord(s, date);
      rows.push([date, dateDay(date), s.slot, s.teacher, s.classCode, s.section, s.program, s.level, s.skill, s.room, s.start, s.end, r.status || 'unmarked', r.actualStart, r.actualEnd, r.substitute, r.note]);
    });
    downloadCsv(`teacher-attendance-${date}.csv`, rows); toast('Daily CSV downloaded.');
  }
  function exportMonthly() {
    const rows = [['teacher', 'scheduled', 'present', 'late', 'late_minutes', 'absent', 'leave', 'early_minutes', 'substituted', 'unmarked', 'attendance_percent']];
    monthlyRows().forEach((r) => rows.push([r.teacher, r.scheduled, r.present, r.late, r.lateMinutes, r.absent, r.leave, r.earlyMinutes, r.substituted, r.unmarked, r.rate]));
    downloadCsv(`teacher-monthly-${state.filters.month}.csv`, rows); toast('Monthly CSV downloaded.');
  }
  function exportStudentDaily() {
    const f = state.filters, session = studentSessions().find((s) => s.id === f.stuSession);
    if (!session) return toast('Select a session for this day.', 'error');
    const rows = [['date', 'class', 'slot', 'skill', 'teacher', 'student_code', 'student', 'father', 'phone', 'status', 'note']];
    state.students.filter((s) => s.classCode === f.stuClass && s.active).forEach((student) => {
      const r = studentRecord(student.id, f.stuDate, session.id);
      rows.push([f.stuDate, f.stuClass, session.slot, session.skill, session.teacher, student.studentCode, student.name, student.fatherName, student.phone, r.status || 'unmarked', r.note]);
    });
    downloadCsv(`student-attendance-${f.stuDate}.csv`, rows); toast('Student attendance CSV downloaded.');
  }
  function exportStudentMonthly() {
    const rows = [['month', 'student_code', 'student', 'father', 'class', 'scheduled', 'present', 'late', 'absent', 'leave', 'unmarked', 'max_consecutive_absences', 'attendance_percent']];
    studentMonthlyRows(state.filters.stuMonth).forEach((r) => rows.push([state.filters.stuMonth, r.student.studentCode, r.student.name, r.student.fatherName, r.student.classCode, r.scheduled, r.present, r.late, r.absent, r.leave, r.unmarked, r.maxStreak, r.rate]));
    downloadCsv(`student-monthly-${state.filters.stuMonth}.csv`, rows); toast('Monthly student CSV downloaded.');
  }
  function exportReport() {
    if (state.filters.reportTab === 'teacher') exportMonthly();
    else if (state.filters.reportTab === 'student') {
      state.filters.stuMonth = state.filters.month;
      exportStudentMonthly();
    } else exportDaily(state.filters.reportDate);
  }
  function exportBackup() {
    const payload = { app: 'TOEFL House AMS', version: 2, exportedAt: new Date().toISOString(), records: state.records, studentRecords: state.studentRecords, students: state.students, teachers: state.teachers, studentHistory: state.studentHistory, queue: state.queue };
    downloadText(`toefl-ams-local-backup-${todayIso()}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
    toast('Local backup downloaded.');
  }
  async function importBackupFile(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (!data || typeof data !== 'object' || (!data.records && !data.studentRecords && !data.students)) throw new Error('Invalid backup structure.');
      if (!confirm('Restore only the local cache from this backup? D1 server data will not change.')) return;
      state.records = data.records && typeof data.records === 'object' ? data.records : {};
      state.studentRecords = data.studentRecords && typeof data.studentRecords === 'object' ? data.studentRecords : {};
      if (Array.isArray(data.students)) state.students = data.students.map(mapStudent);
      if (Array.isArray(data.teachers)) state.teachers = data.teachers.map(mapTeacher);
      if (Array.isArray(data.studentHistory)) state.studentHistory = data.studentHistory;
      if (Array.isArray(data.queue)) state.queue = data.queue;
      persist(); closeModal(); render(); toast('Backup restored to the local cache.');
    } catch (error) { toast(`Could not read backup file: ${error.message}`, 'error'); }
  }
  function resetLocal() {
    if (!state.demo) return toast('Server data deletion is not allowed.', 'error');
    if (!confirm('Clear only local attendance and the local queue? Profiles and timetable will remain.')) return;
    if (!confirm('Final confirmation: clear local attendance?')) return;
    state.records = {}; state.studentRecords = {}; state.queue = [];
    persist(); render(); toast('Local demo attendance was cleared.');
  }

  function enterDemo() {
    if (productionHost) return toast('The demo is disabled on the production hostname.', 'error');
    state.demo = true; state.serverUser = null; state.cacheOwner = 'demo';
    state.sessions = D.sessions.map(mapSession);
    state.slots = D.slots.map((slot) => ({ ...slot }));
    state.classes = []; state.conflicts = []; state.absenceAlerts = []; state.leave = [];
    initLocalState();
    showApp(); render();
  }
  async function enter() {
    if (state.demo) { showApp(); render(); return; }
    $('loginError').textContent = 'Checking sign-in…';
    try { await loadServer(); }
    catch (error) { showLogin(error.status === 401 ? 'Cloudflare Access sign-in is required; your email must be listed as a user.' : `Server unavailable: ${error.message}`); }
  }
  function lock() {
    if (state.serverUser) persist();
    sessionStorage.removeItem('th-unlocked');
    state.serverUser = null;
    showLogin('Sign in again with Cloudflare Access to continue.');
  }

  async function handleAction(action, element, event) {
    const id = element.dataset.id || '';
    switch (action) {
      case 'enter': await enter(); break;
      case 'demo': enterDemo(); break;
      case 'navigate': navigate(element.dataset.view); break;
      case 'toggle-menu': setMenuOpen(!$('sidebar').classList.contains('open')); break;
      case 'sync': await syncNow(true); break;
      case 'lock': lock(); break;
      case 'close-modal': closeModal(); break;
      case 'backdrop-close': if (event.target === element) closeModal(); break;
      case 'slot': state.filters.slot = element.dataset.slot; render(); break;
      case 'shift-date': setAttendanceDate(shiftIsoDate(state.filters.date, element.dataset.days)); render(); break;
      case 'date-today': setAttendanceDate(todayIso()); render(); break;
      case 'teacher-status': setTeacherStatus(id, element.dataset.status); break;
      case 'bulk-present': bulkPresent(element.dataset.scope); break;
      case 'clear-day': clearDay(); break;
      case 'use-server-version': resolveServerVersion(); break;
      case 'retry-conflict': retryConflict(); break;
      case 'dismiss-conflict': dismissConflict(); break;
      case 'retry-rejected': { const op = state.queue.find((item) => item.clientOpId === id); if (op) { delete op.rejected; state.lastSyncError = ''; persist(); render(); syncNow(true); } break; }
      case 'delete-rejected': if (confirm('Delete this rejected operation permanently? The server never accepted it.')) { state.queue = state.queue.filter((item) => item.clientOpId !== id); if (!state.queue.some((item) => item.rejected)) state.lastSyncError = ''; persist(); render(); toast('Rejected operation deleted.'); } break;
      case 'export-daily': exportDaily(); break;
      case 'print': window.print(); break;
      case 'new-session': openSessionEditor(); break;
      case 'edit-session': openSessionEditor(id); break;
      case 'delete-session': await deleteSession(id); break;
      case 'edit-class': openClassEditor(id); break;
      case 'open-roster': state.filters.stuClass = id; state.filters.stuDate = state.filters.date; state.filters.stuSession = ''; navigate('students'); break;
      case 'new-student': openStudentEditor(); break;
      case 'edit-student': openStudentEditor(id); break;
      case 'import-students': openStudentImport(); break;
      case 'student-status': setStudentStatus(id, element.dataset.status); break;
      case 'bulk-students-present': bulkStudentsPresent(); break;
      case 'export-student-daily': exportStudentDaily(); break;
      case 'export-student-monthly': exportStudentMonthly(); break;
      case 'student-history': await openStudentHistory(id); break;
      case 'edit-teacher': openTeacherEditor(id); break;
      case 'new-leave': openLeaveEditor(); break;
      case 'report-tab': state.filters.reportTab = element.dataset.tab; render(); break;
      case 'export-report': exportReport(); break;
      case 'new-user': openUserEditor(); break;
      case 'edit-user': openUserEditor(id); break;
      case 'load-audit': await loadSettingsData(); toast('Audit log refreshed.'); break;
      case 'server-export': location.href = `/api/export?format=${encodeURIComponent(element.dataset.format || 'json')}`; break;
      case 'export-backup': exportBackup(); break;
      case 'import-backup': document.querySelector('[data-backup-file]')?.click(); break;
      case 'reset-local': resetLocal(); break;
      default: break;
    }
  }

  function bindEvents() {
    document.addEventListener('click', (event) => {
      const element = event.target.closest('[data-action]');
      if (!element) return;
      event.preventDefault();
      handleAction(element.dataset.action, element, event).catch((error) => toast(error.message || 'Unexpected error', 'error'));
    });
    document.addEventListener('submit', (event) => {
      const form = event.target.closest('form[data-form]');
      if (!form) return;
      event.preventDefault();
      const type = form.dataset.form;
      const runners = { session: saveSessionForm, class: saveClassForm, student: saveStudentForm, 'student-import': importStudentsForm, teacher: saveTeacherForm, leave: saveLeaveForm, user: saveUserForm };
      if (runners[type]) Promise.resolve(runners[type](form)).catch((error) => toast(error.message || 'Could not save', 'error'));
    });
    document.addEventListener('change', (event) => {
      const target = event.target;
      if (target.matches('[data-attendance-field]')) { setTeacherField(target.dataset.id, target.dataset.attendanceField, target.value); return; }
      if (target.matches('[data-student-field]')) { setStudentNote(target.dataset.id, target.value); return; }
      if (target.matches('[data-student-file]')) {
        const file = target.files?.[0]; if (!file) return;
        file.text().then((text) => { const area = $('importText'); if (area) area.value = text; }).catch(() => toast('Could not read the file.', 'error'));
        return;
      }
      if (target.matches('[data-backup-file]')) { importBackupFile(target.files?.[0]); target.value = ''; return; }
      const filter = target.dataset.filter;
      if (!filter) return;
      if (filter === 'date') {
        if (!setAttendanceDate(target.value)) { toast('Select a valid date.', 'error'); render(); return; }
      } else if (filter === 'day') {
        setAttendanceDate(dateForDay(target.value, state.filters.date));
      } else {
        state.filters[filter] = target.value;
      }
      if (filter === 'stuDate') { if (!validIsoDate(target.value)) { toast('Invalid attendance date.', 'error'); render(); return; } state.filters.stuSession = ''; }
      if (filter === 'month') { state.filters.month = target.value; pullMonth(target.value); return; }
      render();
    });
    document.addEventListener('input', (event) => {
      const target = event.target, filter = target.dataset.filter;
      if (!['search', 'ttSearch', 'classSearch', 'teacherSearch'].includes(filter)) return;
      state.filters[filter] = target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        const position = target.selectionStart;
        render();
        const next = document.querySelector(`[data-filter="${filter}"]`);
        if (next) { next.focus(); try { next.setSelectionRange(position, position); } catch { /* type=search supports this in modern browsers */ } }
      }, 220);
    });
    document.addEventListener('keydown', (event) => {
      trapModalFocus(event);
      if (event.key !== 'Escape') return;
      if ($('modalRoot').children.length) closeModal();
      else setMenuOpen(false);
    });
    window.addEventListener('hashchange', () => {
      const view = location.hash.slice(1);
      if (VIEWS.some((v) => v.id === view) && view !== state.view) { state.view = view; setMenuOpen(false); render(); }
    });
    window.addEventListener('online', () => { updateSyncStatus(); syncNow(false); });
    window.addEventListener('offline', () => { persist(); updateSyncStatus(); });
    window.addEventListener('resize', syncMenuAccessibility);
    if (window.matchMedia) {
      mobileMenuQuery = window.matchMedia('(max-width: 900px)');
      const onMenuBreakpoint = () => {
        if (!isMobileMenu()) setMenuOpen(false);
        else syncMenuAccessibility();
      };
      if (mobileMenuQuery.addEventListener) mobileMenuQuery.addEventListener('change', onMenuBreakpoint);
      else mobileMenuQuery.addListener?.(onMenuBreakpoint);
    }
    window.addEventListener('beforeunload', persist);
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
    if (secure) navigator.serviceWorker.register('./sw.js').catch(() => { /* offline support is optional */ });
  }

  function boot() {
    if (booted) return;
    booted = true;
    initLocalState();
    bindEvents();
    syncMenuAccessibility();
    if (productionHost) document.querySelector('[data-action="demo"]')?.classList.add('is-hidden');
    registerServiceWorker();
    if (state.demo) { showApp(); render(); return; }
    showLogin();
    loadServer().catch((error) => showLogin(error.status === 401 ? 'Cloudflare Access sign-in is required.' : `Server unavailable: ${error.message}`));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
