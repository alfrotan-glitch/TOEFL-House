import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const root = fileURLToPath(new URL('../', import.meta.url));
const wait = (ms = 100) => new Promise((resolve) => setTimeout(resolve, ms));
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const click = (w, selector) => {
  const element = w.document.querySelector(selector);
  assert.ok(element, `missing element: ${selector}`);
  element.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
};

function makeDom(url, { server = false, seed, conflict = false } = {}) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (error) => errors.push(error));
  virtualConsole.on('error', (error) => errors.push(error));
  const dom = new JSDOM(read('index.html'), {
    url, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole,
    beforeParse(w) {
      w.scrollTo = () => {}; w.confirm = () => true; w.print = () => {};
      w.URL.createObjectURL = () => 'blob:test'; w.URL.revokeObjectURL = () => {};
      Object.defineProperty(w.navigator, 'onLine', { value: true, configurable: true });
    }
  });
  const w = dom.window;
  w.eval(read('data.js'));
  if (seed) seed(w);
  if (server) installServer(w, conflict);
  w.eval(read('ams.js'));
  w.document.dispatchEvent(new w.Event('DOMContentLoaded', { bubbles: true }));
  return { w, errors };
}

function installServer(w, conflict = false) {
  const data = w.ATTENDANCE_DATA;
  const dbStudents = [];
  const dbTeachers = data.teachers.map((name, index) => ({ id: `T${index + 1}`, name, phone: '', email: '', active: true, version: 0 }));
  w.__db = { dbStudents, dbTeachers, requests: [] };
  const response = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body });
  w.fetch = async (input, options = {}) => {
    const url = new URL(String(input), 'https://staff.toeflhouse.com');
    const route = url.pathname, method = options.method || 'GET';
    w.__db.requests.push({ route, method, body: options.body ? JSON.parse(options.body) : null });
    if (route === '/api/me') return response({ ok: true, user: { email: 'owner@example.com', name: 'Owner', role: 'admin', active: 1, teacher_id: null } });
    if (route === '/api/timetable' && method === 'GET') return response({ ok: true, sessions: data.sessions });
    if (route === '/api/students' && method === 'GET') return response({ ok: true, students: dbStudents });
    if (route === '/api/teachers' && method === 'GET') return response({ ok: true, teachers: dbTeachers });
    if (route === '/api/ams/classes' && method === 'GET') return response({ ok: true, classes: [] });
    if (route === '/api/attendance' || route === '/api/student-attendance') return response({ ok: true, records: [] });
    if (route === '/api/ams/students/history') return response({ ok: true, history: [] });
    if (route === '/api/ams/conflicts') return response({ ok: true, conflicts: [] });
    if (route === '/api/ams/report/absences') return response({ ok: true, alerts: [] });
    if (route === '/api/ams/teacher-leave') return response({ ok: true, leave: [] });
    if (route === '/api/sync' && method === 'POST') {
      const body = JSON.parse(options.body);
      const results = body.ops.map((op) => {
        if (conflict && op.clientOpId === 'conflict-op') return { ok: false, clientOpId: op.clientOpId, conflict: true, error: 'version conflict', server: { date: op.date, session_id: op.sessionId, status: 'absent', version: 2, updated_by: 'other@example.com' } };
        if (op.type === 'studentUpsert') {
          const input = op.student;
          const student = { ...input, id: input.id, class_code: input.classCode, father_name: input.fatherName, joined_date: input.joinedDate, student_code: input.studentCode || 'TH-9001', active: input.active ? 1 : 0, version: 1 };
          const index = dbStudents.findIndex((item) => item.id === student.id);
          if (index >= 0) dbStudents[index] = student; else dbStudents.push(student);
          return { ok: true, clientOpId: op.clientOpId, student };
        }
        if (op.type === 'teacherUpsert') {
          const input = op.teacher;
          const teacher = { ...input, active: input.active ? 1 : 0, version: 1 };
          const index = dbTeachers.findIndex((item) => item.id === teacher.id);
          if (index >= 0) dbTeachers[index] = teacher; else dbTeachers.push(teacher);
          return { ok: true, clientOpId: op.clientOpId, teacher };
        }
        return { ok: true, clientOpId: op.clientOpId, record: { date: op.date, session_id: op.sessionId, status: op.status, version: 1 } };
      });
      return response({ ok: true, results, serverTime: new Date().toISOString() });
    }
    return response({ ok: true });
  };
}

test('professional UI shell keeps semantic landmarks and responsive accessibility safeguards', () => {
  const dom = new JSDOM(read('index.html'));
  const { document } = dom.window;
  const main = document.getElementById('main');
  assert.equal(document.documentElement.lang, 'en');
  assert.equal(document.documentElement.dir, 'ltr');
  assert.equal(main.getAttribute('aria-labelledby'), 'pageTitle');
  assert.equal(document.getElementById('pageTitle').textContent, 'Dashboard');
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(document.querySelector('meta[name="theme-color"]').content, manifest.theme_color);
  assert.equal(manifest.background_color, '#f3f6f8');
  for (const control of document.querySelectorAll('button, a[href]')) {
    const name = control.getAttribute('aria-label') || control.textContent.trim();
    assert.ok(name, `missing accessible name for ${control.outerHTML}`);
  }
  const css = read('styles.css');
  assert.match(css, /@media screen and \(max-width: 900px\)/);
  assert.match(css, /@media screen and \(max-width: 560px\)/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /forced-colors: active/);
  dom.window.close();
});

test('English LTR shell and legacy section labels work in the demo', async () => {
  const { w, errors } = makeDom('https://preview.test/?demo=1');
  try {
    await wait(140);
    assert.equal(w.document.documentElement.lang, 'en');
    assert.equal(w.document.documentElement.dir, 'ltr');
    const manifest = JSON.parse(read('manifest.webmanifest'));
    assert.equal(manifest.lang, 'en');
    assert.equal(manifest.dir, 'ltr');
    click(w, '[data-action="navigate"][data-view="attendance"]');
    const section = w.document.querySelector('[data-filter="section"]');
    assert.deepEqual([...section.options].map((option) => option.value), ['', 'Boys', 'Girls']);
    section.value = 'Boys';
    section.dispatchEvent(new w.Event('change', { bubbles: true }));
    const cards = [...w.document.querySelectorAll('.session-card')];
    assert.ok(cards.length > 0);
    assert.ok(cards.every((card) => card.textContent.includes('Boys')));
    assert.doesNotMatch(w.document.getElementById('main').textContent, /[\u0600-\u06ff]/);
    assert.deepEqual(errors, []);
  } finally { w.close(); }
});

test('Arena preview host opens the local demo without calling an API', async () => {
  const { w, errors } = makeDom('https://8790-sandbox.e2b.app/', {
    seed(w) {
      w.__apiRequests = [];
      w.fetch = async (input) => {
        w.__apiRequests.push(String(input));
        throw new Error('Unexpected API request');
      };
    }
  });
  try {
    await wait(140);
    assert.equal(w.document.getElementById('app').classList.contains('is-hidden'), false);
    assert.equal(w.document.getElementById('login').classList.contains('is-hidden'), true);
    assert.equal(w.document.querySelector('[data-action="demo"]').classList.contains('is-hidden'), false);
    assert.deepEqual(w.__apiRequests, []);
    assert.deepEqual(errors, []);
  } finally { w.close(); }
});

test('explicit server mode can be selected for authenticated local testing', async () => {
  const { w, errors } = makeDom('http://127.0.0.1:8792/?demo=0', { server: true });
  try {
    await wait(300);
    assert.equal(w.document.getElementById('app').classList.contains('is-hidden'), false);
    assert.ok(w.__db.requests.some((request) => request.route === '/api/me'));
    assert.deepEqual(errors, []);
  } finally { w.close(); }
});

test('mobile menu, dialogs, and attendance fields preserve keyboard accessibility', async () => {
  const { w, errors } = makeDom('https://preview.test/?demo=1');
  try {
    await wait(140);
    Object.defineProperty(w, 'innerWidth', { value: 600, configurable: true });
    w.dispatchEvent(new w.Event('resize'));
    const sidebar = w.document.getElementById('sidebar');
    const menuButton = w.document.querySelector('.menu-button');
    assert.equal(sidebar.hasAttribute('inert'), true);
    menuButton.focus();
    click(w, '.menu-button');
    assert.equal(sidebar.classList.contains('open'), true);
    assert.equal(sidebar.hasAttribute('inert'), false);
    assert.equal(menuButton.getAttribute('aria-expanded'), 'true');
    assert.ok(sidebar.contains(w.document.activeElement), 'opening the menu moves focus inside');
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(sidebar.classList.contains('open'), false);
    assert.equal(sidebar.hasAttribute('inert'), true);
    assert.equal(w.document.activeElement, menuButton, 'closing the menu restores focus');

    Object.defineProperty(w, 'innerWidth', { value: 1200, configurable: true });
    w.dispatchEvent(new w.Event('resize'));
    click(w, '[data-action="navigate"][data-view="classes"]');
    const editClass = w.document.querySelector('[data-action="edit-class"]');
    assert.ok(editClass);
    editClass.focus();
    click(w, '[data-action="edit-class"]');
    const dialog = w.document.querySelector('[role="dialog"]');
    assert.ok(dialog);
    assert.ok(dialog.contains(w.document.activeElement), 'opening a dialog moves focus inside');
    w.document.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(w.document.getElementById('modalRoot').children.length, 0);
    assert.equal(w.document.activeElement, editClass, 'closing a dialog restores focus');

    click(w, '[data-action="navigate"][data-view="attendance"]');
    const timeInput = w.document.querySelector('[data-attendance-field="actualStart"]');
    assert.ok(timeInput);
    assert.equal(timeInput.labels.length, 1);
    assert.equal(timeInput.labels[0].htmlFor, timeInput.id);
    click(w, '[data-action="navigate"][data-view="settings"]');
    assert.equal(w.document.querySelector('[data-action="import-backup"]').tagName, 'BUTTON');
    assert.deepEqual(errors, []);
  } finally { w.close(); }
});

test('daily attendance filters and date/weekday stay synchronized', async () => {
  const { w, errors } = makeDom('https://preview.test/?demo=1');
  try {
    await wait(140);
    click(w, '[data-action="navigate"][data-view="attendance"]');
    const unmarked = w.document.querySelector('[data-filter="attendanceStatus"]');
    assert.ok(unmarked);
    unmarked.value = 'unmarked';
    unmarked.dispatchEvent(new w.Event('change', { bubbles: true }));
    const before = w.document.querySelectorAll('.session-card').length;
    assert.ok(before > 0);
    click(w, '[data-action="teacher-status"][data-status="present"]');
    await wait(50);
    assert.equal(w.document.querySelectorAll('.session-card').length, before - 1);
    const saved = JSON.parse(w.localStorage.getItem('th-ams-demo-v2'));
    assert.equal(saved.queue.length, 1);
    assert.equal(saved.queue[0].demo, true);
    const day = w.document.querySelector('[data-filter="day"]');
    day.value = 'Sat';
    day.dispatchEvent(new w.Event('change', { bubbles: true }));
    const date = w.document.querySelector('[data-filter="date"]').value;
    assert.equal(new Date(`${date}T12:00:00`).getDay(), 6);
    assert.deepEqual(errors, []);
  } finally { w.close(); }
});

test('offline attendance stays queued and syncs after reconnect', async () => {
  const { w, errors } = makeDom('https://staff.toeflhouse.com/', { server: true });
  try {
    await wait(300);
    click(w, '[data-action="navigate"][data-view="attendance"]');
    Object.defineProperty(w.navigator, 'onLine', { value: false, configurable: true });
    w.dispatchEvent(new w.Event('offline'));
    const status = w.document.querySelector('[data-action="teacher-status"][data-status="present"]');
    assert.ok(status);
    click(w, '[data-action="teacher-status"][data-status="present"]');
    await wait(60);
    const key = 'th-ams-v2:owner@example.com';
    const offlineSaved = JSON.parse(w.localStorage.getItem(key));
    assert.equal(offlineSaved.queue.length, 1);
    assert.equal(w.__db.requests.filter((request) => request.route === '/api/sync').length, 0);
    assert.equal(w.document.getElementById('offlineBanner').classList.contains('is-hidden'), false);
    const clientOpId = offlineSaved.queue[0].clientOpId;

    Object.defineProperty(w.navigator, 'onLine', { value: true, configurable: true });
    w.dispatchEvent(new w.Event('online'));
    await wait(400);
    const syncRequests = w.__db.requests.filter((request) => request.route === '/api/sync');
    assert.equal(syncRequests.length, 1);
    assert.equal(syncRequests[0].body.ops[0].clientOpId, clientOpId);
    const synced = JSON.parse(w.localStorage.getItem(key));
    assert.equal(synced.queue.length, 0);
    assert.equal(w.document.getElementById('offlineBanner').classList.contains('is-hidden'), true);
    assert.deepEqual(errors, []);
  } finally { w.close(); }
});

test('version conflict requires an explicit server or local resolution', async () => {
  const session = { id: 'conflict-session', date: '2026-12-28' };
  const queued = { clientOpId: 'conflict-op', date: session.date, sessionId: session.id, status: 'present', baseVersion: 0 };
  const { w, errors } = makeDom('https://staff.toeflhouse.com/', {
    server: true, conflict: true,
    seed(w) {
      w.localStorage.setItem('th-ams-v2:owner@example.com', JSON.stringify({ ownerEmail: 'owner@example.com', queue: [queued] }));
    }
  });
  try {
    await wait(300);
    assert.ok(w.document.querySelector('.conflict-banner'), 'conflict banner is visible');
    click(w, '[data-action="use-server-version"]');
    await wait(100);
    assert.equal(w.document.querySelector('.conflict-banner'), null);
    const saved = JSON.parse(w.localStorage.getItem('th-ams-v2:owner@example.com'));
    assert.equal(saved.queue.some((op) => op.clientOpId === 'conflict-op'), false);
    assert.equal(saved.records[`${session.date}|${session.id}`].status, 'absent');
    assert.deepEqual(errors, []);
  } finally { w.close(); }
});

test('server sync removes successful roster/profile operations and isolates demo queue', async () => {
  const demoOnly = { clientOpId: 'demo-only', demo: true, date: '2026-12-28', sessionId: 'demo-session', status: 'present' };
  const foreign = { clientOpId: 'foreign-op', ownerEmail: 'other@example.com', date: '2026-12-28', sessionId: 'foreign-session', status: 'present' };
  const { w, errors } = makeDom('https://staff.toeflhouse.com/', {
    server: true,
    seed(w) {
      w.localStorage.setItem('th-ams-demo-v2', JSON.stringify({ queue: [demoOnly] }));
      w.localStorage.setItem('th-ams-v2', JSON.stringify({ ownerEmail: 'other@example.com', queue: [foreign] }));
      w.localStorage.setItem('th-ams-v2:owner@example.com', JSON.stringify({ ownerEmail: 'owner@example.com', queue: [demoOnly] }));
    }
  });
  try {
    await wait(300);
    assert.ok(!w.document.getElementById('app').classList.contains('is-hidden'));
    assert.equal(w.document.querySelector('[data-action="demo"]').classList.contains('is-hidden'), true, 'production demo remains disabled');
    assert.equal(w.__db.requests.filter((request) => request.route === '/api/sync').length, 0, 'demo-only queue is not uploaded');
    click(w, '[data-action="navigate"][data-view="students"]');
    click(w, '[data-action="new-student"]');
    const form = w.document.querySelector('form[data-form="student"]');
    form.querySelector('[name="name"]').value = 'Test Student';
    form.querySelector('[name="classCode"]').value = form.querySelector('[name="classCode"]').options[1].value;
    form.querySelector('[name="active"]').checked = true;
    form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    await wait(400);
    assert.equal(w.__db.dbStudents.length, 1);
    let saved = JSON.parse(w.localStorage.getItem('th-ams-v2:owner@example.com'));
    assert.equal(saved.queue.some((op) => op.type === 'studentUpsert'), false);
    assert.ok(w.document.body.textContent.includes('Test Student'));
    click(w, '[data-action="navigate"][data-view="teachers"]');
    click(w, '[data-action="edit-teacher"]');
    const teacherForm = w.document.querySelector('form[data-form="teacher"]');
    teacherForm.querySelector('[name="phone"]').value = '0700000000';
    teacherForm.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    await wait(400);
    assert.equal(w.__db.dbTeachers[0].phone, '0700000000');
    saved = JSON.parse(w.localStorage.getItem('th-ams-v2:owner@example.com'));
    assert.equal(saved.queue.some((op) => op.type === 'teacherUpsert'), false);
    const syncBodies = w.__db.requests.filter((request) => request.route === '/api/sync').map((request) => request.body);
    assert.ok(syncBodies.every((body) => body.ops.every((op) => !op.demo && op.clientOpId !== 'foreign-op')));
    assert.deepEqual(errors, []);
  } finally { w.close(); }
});
