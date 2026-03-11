(function () {
    'use strict';

    const STORAGE_KEY = 'mini-workspace:v1';
    const MAX_RECENTS = 6;

    function uid() {
        return Math.random().toString(16).slice(2) + Date.now().toString(16);
    }

    function nowISO() {
        return new Date().toISOString();
    }

    function fmtDate(iso) {
        try {
            const d = new Date(iso);
            return new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(d);
        } catch {
            return iso;
        }
    }

    function clampInt(n, min, max, fallback) {
        const x = Number.parseInt(String(n), 10);
        if (Number.isNaN(x)) return fallback;
        return Math.max(min, Math.min(max, x));
    }

    function loadState() {
        const base = {
            theme: 'dark',
            profile: { name: '', bio: '' },
            todos: [],
            notes: [],
            focus: {
                focusMin: 25,
                breakMin: 5,
                longBreakMin: 15,
                round: 1,
                mode: 'focus',
                remainingSec: 25 * 60,
                running: false,
                lastTickAt: null,
                log: []
            }
        };
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return base;
            const parsed = JSON.parse(raw);
            return {
                ...base,
                ...parsed,
                profile: { ...base.profile, ...(parsed.profile || {}) },
                focus: { ...base.focus, ...(parsed.focus || {}) }
            };
        } catch {
            return base;
        }
    }

    function saveState() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {
            // ignore
        }
    }

    function setTheme(theme) {
        state.theme = theme === 'light' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', state.theme);
        saveState();
        toast('테마 변경', state.theme === 'dark' ? '다크 모드' : '라이트 모드');
    }

    function toast(title, desc) {
        const host = el.toaster;
        if (!host) return;
        const t = document.createElement('div');
        t.className = 'toast';
        t.innerHTML = '<div class="toast__title"></div><div class="toast__desc"></div>';
        t.querySelector('.toast__title').textContent = title || '알림';
        t.querySelector('.toast__desc').textContent = desc || '';
        host.appendChild(t);
        const timeout = window.setTimeout(() => {
            t.remove();
        }, 3200);
        t.addEventListener('click', () => {
            window.clearTimeout(timeout);
            t.remove();
        });
    }

    function openDialog() {
        el.dialogBackdrop.hidden = false;
        el.dialogBackdrop.removeAttribute('hidden');
        el.cmdkInput.value = '';
        renderCmdk();
        window.setTimeout(() => el.cmdkInput.focus(), 0);
    }

    function closeDialog() {
        el.dialogBackdrop.hidden = true;
        el.dialogBackdrop.setAttribute('hidden', '');
    }

    function currentRoute() {
        const hash = window.location.hash || '#/home';
        const route = hash.startsWith('#') ? hash.slice(1) : hash;
        return route.startsWith('/') ? route : '/home';
    }

    function navigate(route) {
        window.location.hash = route.startsWith('#') ? route : '#' + route;
    }

    function setActiveNav(route) {
        document.querySelectorAll('.nav__item').forEach((a) => {
            a.classList.toggle('is-active', a.dataset.route === route);
        });
    }

    function setPage(route) {
        const pages = document.querySelectorAll('.page[data-page]');
        pages.forEach((p) => p.classList.toggle('is-active', p.dataset.page === route));
        setActiveNav(route);
        const meta = ROUTES[route] || ROUTES['/home'];
        el.pageTitle.textContent = meta.title;
        el.pageKicker.textContent = meta.kicker;
        el.main.focus();
    }

    function exportJSON() {
        const data = JSON.stringify(state, null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'mini-workspace.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast('내보내기 완료', 'mini-workspace.json 다운로드');
    }

    function importJSONFile(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const parsed = JSON.parse(String(reader.result || '{}'));
                state = sanitizeImportedState(parsed);
                saveState();
                hydrateAll();
                toast('가져오기 완료', '데이터를 적용했어요.');
            } catch {
                toast('가져오기 실패', 'JSON 파일을 확인해주세요.');
            }
        };
        reader.readAsText(file);
    }

    function sanitizeImportedState(x) {
        const next = loadState();
        if (!x || typeof x !== 'object') return next;
        if (x.theme === 'light' || x.theme === 'dark') next.theme = x.theme;
        if (x.profile && typeof x.profile === 'object') {
            next.profile.name = String(x.profile.name || '').slice(0, 40);
            next.profile.bio = String(x.profile.bio || '').slice(0, 800);
        }
        if (Array.isArray(x.todos)) {
            next.todos = x.todos
                .filter(Boolean)
                .map((t) => ({
                    id: String(t.id || uid()),
                    title: String(t.title || '').slice(0, 100),
                    done: Boolean(t.done),
                    createdAt: String(t.createdAt || nowISO())
                }))
                .filter((t) => t.title.trim() !== '');
        }
        if (Array.isArray(x.notes)) {
            next.notes = x.notes
                .filter(Boolean)
                .map((n) => ({
                    id: String(n.id || uid()),
                    title: String(n.title || '').slice(0, 80),
                    tags: Array.isArray(n.tags) ? n.tags.map((s) => String(s).slice(0, 24)) : [],
                    body: String(n.body || '').slice(0, 6000),
                    updatedAt: String(n.updatedAt || nowISO()),
                    createdAt: String(n.createdAt || nowISO())
                }));
        }
        if (x.focus && typeof x.focus === 'object') {
            next.focus.focusMin = clampInt(x.focus.focusMin, 1, 120, next.focus.focusMin);
            next.focus.breakMin = clampInt(x.focus.breakMin, 1, 60, next.focus.breakMin);
            next.focus.longBreakMin = clampInt(x.focus.longBreakMin, 1, 60, next.focus.longBreakMin);
            next.focus.round = clampInt(x.focus.round, 1, 999, next.focus.round);
            next.focus.mode = x.focus.mode === 'break' || x.focus.mode === 'longBreak' ? x.focus.mode : 'focus';
            next.focus.remainingSec = clampInt(x.focus.remainingSec, 0, 24 * 3600, next.focus.remainingSec);
            next.focus.running = Boolean(x.focus.running);
            next.focus.lastTickAt = x.focus.lastTickAt ? String(x.focus.lastTickAt) : null;
            if (Array.isArray(x.focus.log)) {
                next.focus.log = x.focus.log
                    .filter(Boolean)
                    .slice(0, 200)
                    .map((l) => ({
                        id: String(l.id || uid()),
                        type: String(l.type || 'FOCUS'),
                        minutes: clampInt(l.minutes, 1, 240, 25),
                        at: String(l.at || nowISO())
                    }));
            }
        }
        return next;
    }

    function resetAll() {
        if (!confirm('정말로 모든 데이터를 초기화할까요? (되돌릴 수 없음)')) return;
        localStorage.removeItem(STORAGE_KEY);
        state = loadState();
        applyThemeFromState();
        hydrateAll();
        toast('초기화 완료', '로컬 데이터가 삭제됐어요.');
    }

    // ----- Todo -----
    let todoFilter = 'all';
    let todoSearch = '';
    let draggingId = null;

    function addTodo(title) {
        const text = String(title || '').trim();
        if (!text) {
            toast('입력 필요', '할 일을 입력해주세요.');
            return;
        }
        state.todos.unshift({ id: uid(), title: text.slice(0, 100), done: false, createdAt: nowISO() });
        if (el.todoInput && el.todoInput.value === title) el.todoInput.value = '';
        if (el.quickTodo && el.quickTodo.value === title) el.quickTodo.value = '';
        saveState();
        renderTodos();
        renderHome();
        toast('추가됨', '할 일을 추가했어요.');
    }

    function toggleTodo(id) {
        const t = state.todos.find((x) => x.id === id);
        if (!t) return;
        t.done = !t.done;
        saveState();
        renderTodos();
        renderHome();
    }

    function deleteTodo(id) {
        const idx = state.todos.findIndex((x) => x.id === id);
        if (idx < 0) return;
        state.todos.splice(idx, 1);
        saveState();
        renderTodos();
        renderHome();
        toast('삭제됨', '할 일을 삭제했어요.');
    }

    function clearCompletedTodos() {
        const before = state.todos.length;
        state.todos = state.todos.filter((t) => !t.done);
        const removed = before - state.todos.length;
        saveState();
        renderTodos();
        renderHome();
        toast('정리 완료', removed ? `완료 ${removed}개 삭제` : '삭제할 완료 항목이 없어요.');
    }

    function clearAllTodos() {
        if (!confirm('할 일을 전부 삭제할까요?')) return;
        state.todos = [];
        saveState();
        renderTodos();
        renderHome();
        toast('삭제 완료', '할 일을 모두 삭제했어요.');
    }

    function filteredTodos() {
        return state.todos
            .filter((t) => (todoFilter === 'active' ? !t.done : todoFilter === 'completed' ? t.done : true))
            .filter((t) => (todoSearch ? t.title.toLowerCase().includes(todoSearch.toLowerCase()) : true));
    }

    function renderTodos() {
        const list = el.todoList;
        list.innerHTML = '';
        const items = filteredTodos();

        items.forEach((t) => {
            const li = document.createElement('li');
            li.className = 'todo-item' + (t.done ? ' is-completed' : '');
            li.draggable = true;
            li.dataset.id = t.id;

            const check = document.createElement('button');
            check.type = 'button';
            check.className = 'todo-check';
            check.setAttribute('aria-label', '완료 토글');
            check.addEventListener('click', () => toggleTodo(t.id));

            const text = document.createElement('div');
            text.className = 'todo-text';
            text.innerHTML = '<div class="todo-title"></div><div class="todo-meta"></div>';
            text.querySelector('.todo-title').textContent = t.title;
            text.querySelector('.todo-meta').textContent = fmtDate(t.createdAt);

            const actions = document.createElement('div');
            actions.className = 'todo-actions';

            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'btn btn--ghost btn--sm';
            del.textContent = '삭제';
            del.addEventListener('click', () => deleteTodo(t.id));

            actions.appendChild(del);
            li.appendChild(check);
            li.appendChild(text);
            li.appendChild(actions);

            li.addEventListener('dragstart', () => {
                draggingId = t.id;
                li.classList.add('is-dragging');
            });
            li.addEventListener('dragend', () => {
                draggingId = null;
                li.classList.remove('is-dragging');
            });
            li.addEventListener('dragover', (e) => {
                e.preventDefault();
            });
            li.addEventListener('drop', (e) => {
                e.preventDefault();
                const targetId = li.dataset.id;
                if (!draggingId || !targetId || draggingId === targetId) return;
                reorderTodo(draggingId, targetId);
            });

            list.appendChild(li);
        });

        const total = state.todos.length;
        const done = state.todos.filter((t) => t.done).length;
        const active = total - done;
        el.count.textContent = `${active} 진행 / ${done} 완료 / 총 ${total}`;
    }

    function reorderTodo(fromId, toId) {
        const fromIdx = state.todos.findIndex((t) => t.id === fromId);
        const toIdx = state.todos.findIndex((t) => t.id === toId);
        if (fromIdx < 0 || toIdx < 0) return;
        const [moved] = state.todos.splice(fromIdx, 1);
        state.todos.splice(toIdx, 0, moved);
        saveState();
        renderTodos();
        renderHome();
    }

    // ----- Notes -----
    let editingNoteId = null;
    let noteSearch = '';

    function parseTags(text) {
        return String(text || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 8);
    }

    function saveNote() {
        const title = String(el.noteTitle.value || '').trim().slice(0, 80);
        const body = String(el.noteBody.value || '').trim().slice(0, 6000);
        const tags = parseTags(el.noteTags.value);

        if (!title && !body) {
            toast('입력 필요', '제목 또는 내용을 입력해주세요.');
            return;
        }

        const ts = nowISO();
        if (editingNoteId) {
            const n = state.notes.find((x) => x.id === editingNoteId);
            if (n) {
                n.title = title || '제목 없음';
                n.body = body;
                n.tags = tags;
                n.updatedAt = ts;
            }
        } else {
            state.notes.unshift({
                id: uid(),
                title: title || '제목 없음',
                body,
                tags,
                createdAt: ts,
                updatedAt: ts
            });
        }

        editingNoteId = null;
        saveState();
        renderNotes();
        renderHome();
        toast('저장됨', '노트를 저장했어요.');
    }

    function clearNoteEditor() {
        editingNoteId = null;
        el.noteTitle.value = '';
        el.noteTags.value = '';
        el.noteBody.value = '';
        toast('초기화', '작성 내용을 비웠어요.');
    }

    function openNote(id) {
        const n = state.notes.find((x) => x.id === id);
        if (!n) return;
        editingNoteId = n.id;
        el.noteTitle.value = n.title || '';
        el.noteTags.value = (n.tags || []).join(', ');
        el.noteBody.value = n.body || '';
        toast('편집 모드', '노트를 불러왔어요.');
    }

    function deleteNote(id) {
        if (!confirm('이 노트를 삭제할까요?')) return;
        const idx = state.notes.findIndex((x) => x.id === id);
        if (idx < 0) return;
        state.notes.splice(idx, 1);
        if (editingNoteId === id) clearNoteEditor();
        saveState();
        renderNotes();
        renderHome();
        toast('삭제됨', '노트를 삭제했어요.');
    }

    function visibleNotes() {
        const q = noteSearch.trim().toLowerCase();
        if (!q) return state.notes;
        return state.notes.filter((n) => {
            const text = `${n.title}\n${n.body}\n${(n.tags || []).join(' ')}`.toLowerCase();
            return text.includes(q);
        });
    }

    function renderNotes() {
        el.noteList.innerHTML = '';
        const items = visibleNotes();
        items.forEach((n) => {
            const card = document.createElement('div');
            card.className = 'note';
            card.dataset.id = n.id;

            const title = document.createElement('div');
            title.className = 'note__title';
            title.textContent = n.title || '제목 없음';

            const meta = document.createElement('div');
            meta.className = 'note__meta';
            const t1 = document.createElement('span');
            t1.className = 'tag';
            t1.textContent = fmtDate(n.updatedAt);
            meta.appendChild(t1);
            (n.tags || []).slice(0, 6).forEach((tg) => {
                const tag = document.createElement('span');
                tag.className = 'tag';
                tag.textContent = tg;
                meta.appendChild(tag);
            });

            const body = document.createElement('div');
            body.className = 'note__body';
            body.textContent = (n.body || '').slice(0, 140) + ((n.body || '').length > 140 ? '…' : '');

            const actions = document.createElement('div');
            actions.className = 'row row--right';

            const del = document.createElement('button');
            del.type = 'button';
            del.className = 'btn btn--ghost btn--sm';
            del.textContent = '삭제';
            del.addEventListener('click', (e) => {
                e.stopPropagation();
                deleteNote(n.id);
            });

            actions.appendChild(del);

            card.appendChild(title);
            card.appendChild(meta);
            card.appendChild(body);
            card.appendChild(actions);

            card.addEventListener('click', () => openNote(n.id));
            el.noteList.appendChild(card);
        });
    }

    // ----- Focus Timer -----
    let timerInterval = null;

    function modeLabel(mode) {
        if (mode === 'break') return 'BREAK';
        if (mode === 'longBreak') return 'LONG BREAK';
        return 'FOCUS';
    }

    function durationForMode(mode) {
        if (mode === 'break') return state.focus.breakMin * 60;
        if (mode === 'longBreak') return state.focus.longBreakMin * 60;
        return state.focus.focusMin * 60;
    }

    function fmtMMSS(sec) {
        const s = Math.max(0, sec | 0);
        const mm = String(Math.floor(s / 60)).padStart(2, '0');
        const ss = String(s % 60).padStart(2, '0');
        return `${mm}:${ss}`;
    }

    function syncFocusInputsFromState() {
        el.focusMin.value = String(state.focus.focusMin);
        el.breakMin.value = String(state.focus.breakMin);
        el.longBreakMin.value = String(state.focus.longBreakMin);
    }

    function applyFocusInputsToState() {
        state.focus.focusMin = clampInt(el.focusMin.value, 1, 120, 25);
        state.focus.breakMin = clampInt(el.breakMin.value, 1, 60, 5);
        state.focus.longBreakMin = clampInt(el.longBreakMin.value, 1, 60, 15);
        saveState();
    }

    function setTimerMode(nextMode, keepRound) {
        state.focus.mode = nextMode;
        if (!keepRound) state.focus.round = 1;
        state.focus.remainingSec = durationForMode(nextMode);
        state.focus.running = false;
        state.focus.lastTickAt = null;
        saveState();
        renderFocus();
    }

    function startTimer() {
        if (state.focus.running) return;
        applyFocusInputsToState();
        state.focus.running = true;
        state.focus.lastTickAt = Date.now();
        saveState();
        tickTimer();
        timerInterval = window.setInterval(tickTimer, 250);
        toast('타이머 시작', modeLabel(state.focus.mode));
    }

    function pauseTimer() {
        state.focus.running = false;
        state.focus.lastTickAt = null;
        saveState();
        if (timerInterval) window.clearInterval(timerInterval);
        timerInterval = null;
        renderFocus();
        toast('일시정지', '타이머를 멈췄어요.');
    }

    function resetTimer() {
        applyFocusInputsToState();
        state.focus.remainingSec = durationForMode(state.focus.mode);
        state.focus.running = false;
        state.focus.lastTickAt = null;
        saveState();
        if (timerInterval) window.clearInterval(timerInterval);
        timerInterval = null;
        renderFocus();
        toast('리셋', '타이머를 초기화했어요.');
    }

    function maybeNotify(title, body) {
        if (!('Notification' in window)) return;
        if (Notification.permission !== 'granted') return;
        try {
            new Notification(title, { body });
        } catch {
            // ignore
        }
    }

    function pushFocusLog(type, minutes) {
        state.focus.log.unshift({
            id: uid(),
            type,
            minutes,
            at: nowISO()
        });
        state.focus.log = state.focus.log.slice(0, 200);
        saveState();
        renderFocusLog();
        renderHome();
    }

    function finishSegment() {
        const mode = state.focus.mode;
        const minutes = mode === 'focus' ? state.focus.focusMin : mode === 'break' ? state.focus.breakMin : state.focus.longBreakMin;
        pushFocusLog(modeLabel(mode), minutes);

        if (mode === 'focus') {
            const isLong = state.focus.round % 4 === 0;
            state.focus.mode = isLong ? 'longBreak' : 'break';
            state.focus.remainingSec = durationForMode(state.focus.mode);
            state.focus.running = false;
            state.focus.lastTickAt = null;
            maybeNotify('집중 완료', isLong ? '긴 휴식으로 전환해요.' : '짧은 휴식으로 전환해요.');
            toast('세그먼트 완료', '휴식으로 전환');
        } else {
            state.focus.mode = 'focus';
            state.focus.round += 1;
            state.focus.remainingSec = durationForMode('focus');
            state.focus.running = false;
            state.focus.lastTickAt = null;
            maybeNotify('휴식 완료', '다시 집중 시작할 시간!');
            toast('휴식 완료', '집중으로 전환');
        }
        saveState();
        renderFocus();
    }

    function tickTimer() {
        if (!state.focus.running) return;
        const now = Date.now();
        const last = typeof state.focus.lastTickAt === 'number' ? state.focus.lastTickAt : now;
        const delta = Math.floor((now - last) / 1000);
        if (delta <= 0) return;
        state.focus.lastTickAt = now;
        state.focus.remainingSec = Math.max(0, state.focus.remainingSec - delta);
        saveState();
        renderFocusTimeOnly();
        if (state.focus.remainingSec <= 0) {
            pauseTimer();
            finishSegment();
        }
    }

    function clearFocusLog() {
        if (!confirm('집중 로그를 삭제할까요?')) return;
        state.focus.log = [];
        saveState();
        renderFocusLog();
        renderHome();
        toast('삭제 완료', '집중 로그를 비웠어요.');
    }

    function enableNotifications() {
        if (!('Notification' in window)) {
            toast('지원 안 됨', '이 브라우저는 알림을 지원하지 않아요.');
            return;
        }
        Notification.requestPermission().then((p) => {
            toast('알림', p === 'granted' ? '알림이 켜졌어요.' : '알림이 거부됐어요.');
        });
    }

    function renderFocusTimeOnly() {
        el.timerTime.textContent = fmtMMSS(state.focus.remainingSec);
    }

    function renderFocus() {
        syncFocusInputsFromState();
        el.timerTime.textContent = fmtMMSS(state.focus.remainingSec);
        el.timerMode.textContent = modeLabel(state.focus.mode);
        el.timerRound.textContent = 'Round ' + state.focus.round;
        renderFocusLog();
    }

    function renderFocusLog() {
        el.focusLog.innerHTML = '';
        state.focus.log.slice(0, 30).forEach((l) => {
            const item = document.createElement('div');
            item.className = 'log-item';
            item.innerHTML = '<div class="log-item__top"><div class="log-item__title"></div><div class="badge"></div></div><div class="log-item__meta"></div>';
            item.querySelector('.log-item__title').textContent = l.type;
            item.querySelector('.badge').textContent = `${l.minutes}분`;
            item.querySelector('.log-item__meta').textContent = fmtDate(l.at);
            el.focusLog.appendChild(item);
        });
    }

    // ----- Home -----
    function recentItems() {
        const rec = [];
        state.todos.slice(0, 10).forEach((t) => {
            rec.push({
                type: 'TODO',
                title: t.title,
                meta: (t.done ? '완료' : '진행 중') + ' · ' + fmtDate(t.createdAt),
                route: '/todo',
                sortKey: Date.parse(t.createdAt) || 0
            });
        });
        state.notes.slice(0, 10).forEach((n) => {
            rec.push({
                type: 'NOTE',
                title: n.title || '제목 없음',
                meta: '업데이트 · ' + fmtDate(n.updatedAt),
                route: '/notes',
                sortKey: Date.parse(n.updatedAt) || 0
            });
        });
        rec.sort((a, b) => (b.sortKey || 0) - (a.sortKey || 0));
        return rec.slice(0, MAX_RECENTS);
    }

    function renderHome() {
        const total = state.todos.length;
        const done = state.todos.filter((t) => t.done).length;
        const active = total - done;
        el.statActive.textContent = String(active);
        el.statDone.textContent = String(done);
        el.statNotes.textContent = String(state.notes.length);

        const name = String(state.profile.name || '').trim();
        el.brandSubtitle.textContent = name ? `${name}의 워크스페이스` : '개인용 대시보드';

        el.recent.innerHTML = '';
        const rec = recentItems();
        if (!rec.length) {
            const empty = document.createElement('div');
            empty.className = 'muted';
            empty.textContent = '아직 항목이 없어요. 홈에서 빠른 추가를 사용해보세요.';
            el.recent.appendChild(empty);
            return;
        }
        rec.forEach((r) => {
            const row = document.createElement('div');
            row.className = 'recent-item';
            row.innerHTML = '<div><div class="recent-item__title"></div><div class="recent-item__meta"></div></div><div class="badge"></div>';
            row.querySelector('.recent-item__title').textContent = r.title;
            row.querySelector('.recent-item__meta').textContent = r.meta;
            row.querySelector('.badge').textContent = r.type;
            row.addEventListener('click', () => navigate(r.route));
            el.recent.appendChild(row);
        });
    }

    // ----- Cmdk -----
    const COMMANDS = [
        { label: '홈', hint: 'Dashboard', route: '/home' },
        { label: '할 일', hint: 'Todo', route: '/todo' },
        { label: '노트', hint: 'Notes', route: '/notes' },
        { label: '집중', hint: 'Focus timer', route: '/focus' },
        { label: '설정', hint: 'Settings', route: '/settings' },
        { label: 'JSON 내보내기', hint: 'Export', action: exportJSON },
        { label: '테마 토글', hint: 'Theme', action: () => setTheme(state.theme === 'dark' ? 'light' : 'dark') }
    ];

    function renderCmdk() {
        const q = String(el.cmdkInput.value || '').trim().toLowerCase();
        const items = COMMANDS.filter((c) => !q || `${c.label} ${c.hint}`.toLowerCase().includes(q));
        el.cmdkList.innerHTML = '';
        items.forEach((c) => {
            const item = document.createElement('div');
            item.className = 'cmdk-item';
            item.innerHTML = '<div></div><div class="cmdk-item__hint"></div>';
            item.firstChild.textContent = c.label;
            item.querySelector('.cmdk-item__hint').textContent = c.hint;
            item.addEventListener('click', () => {
                closeDialog();
                if (c.route) navigate(c.route);
                if (c.action) c.action();
            });
            el.cmdkList.appendChild(item);
        });
    }

    // ----- Global Search -----
    function handleGlobalSearch() {
        const q = String(el.globalSearch.value || '').trim().toLowerCase();
        if (!q) return;
        if (q.includes('todo') || q.includes('할 일')) navigate('/todo');
        else if (q.includes('note') || q.includes('노트')) navigate('/notes');
        else if (q.includes('focus') || q.includes('집중') || q.includes('timer')) navigate('/focus');
        else if (q.includes('setting') || q.includes('설정')) navigate('/settings');
        else toast('검색 결과', '해당 키워드로 이동할 페이지가 없어요. (todo / notes / focus / settings)');
        el.globalSearch.value = '';
    }

    // ----- Hydration / Events -----
    const ROUTES = {
        '/home': { title: '홈', kicker: 'Workspace' },
        '/todo': { title: '할 일', kicker: 'Tasks' },
        '/notes': { title: '노트', kicker: 'Notes' },
        '/focus': { title: '집중', kicker: 'Pomodoro' },
        '/settings': { title: '설정', kicker: 'Preferences' }
    };

    const el = {
        main: document.getElementById('main'),
        sidebar: document.getElementById('sidebar'),
        sidebarToggle: document.getElementById('sidebar-toggle'),
        themeToggle: document.getElementById('theme-toggle'),
        cmdkOpen: document.getElementById('cmdk-open'),
        pageTitle: document.getElementById('page-title'),
        pageKicker: document.getElementById('page-kicker'),
        brandSubtitle: document.getElementById('brand-subtitle'),
        globalSearch: document.getElementById('global-search'),
        exportBtn: document.getElementById('export-btn'),
        importBtn: document.getElementById('import-btn'),
        toaster: document.getElementById('toaster'),

        // Home
        statActive: document.getElementById('stat-active'),
        statDone: document.getElementById('stat-done'),
        statNotes: document.getElementById('stat-notes'),
        quickTodo: document.getElementById('quick-todo'),
        quickTodoAdd: document.getElementById('quick-todo-add'),
        quickNote: document.getElementById('quick-note'),
        quickNoteAdd: document.getElementById('quick-note-add'),
        recent: document.getElementById('recent'),

        // Todo
        todoInput: document.getElementById('todo-input'),
        addBtn: document.getElementById('add-btn'),
        todoList: document.getElementById('todo-list'),
        todoSearch: document.getElementById('todo-search'),
        count: document.getElementById('count'),
        todoClearCompleted: document.getElementById('todo-clear-completed'),
        todoClearAll: document.getElementById('todo-clear-all'),

        // Notes
        noteTitle: document.getElementById('note-title'),
        noteTags: document.getElementById('note-tags'),
        noteBody: document.getElementById('note-body'),
        noteClear: document.getElementById('note-clear'),
        noteSave: document.getElementById('note-save'),
        noteList: document.getElementById('note-list'),
        noteSearch: document.getElementById('note-search'),

        // Focus
        timerTime: document.getElementById('timer-time'),
        timerMode: document.getElementById('timer-mode'),
        timerRound: document.getElementById('timer-round'),
        timerStart: document.getElementById('timer-start'),
        timerPause: document.getElementById('timer-pause'),
        timerReset: document.getElementById('timer-reset'),
        focusMin: document.getElementById('focus-min'),
        breakMin: document.getElementById('break-min'),
        longBreakMin: document.getElementById('longbreak-min'),
        notifyEnable: document.getElementById('notify-enable'),
        focusClearLog: document.getElementById('focus-clear-log'),
        focusLog: document.getElementById('focus-log'),

        // Settings
        profileName: document.getElementById('profile-name'),
        profileBio: document.getElementById('profile-bio'),
        profileSave: document.getElementById('profile-save'),
        dataExport: document.getElementById('data-export'),
        dataImport: document.getElementById('data-import'),
        dataReset: document.getElementById('data-reset'),
        importFile: document.getElementById('import-file'),

        // Dialog
        dialogBackdrop: document.getElementById('dialog-backdrop'),
        dialogClose: document.getElementById('dialog-close'),
        cmdkInput: document.getElementById('cmdk-input'),
        cmdkList: document.getElementById('cmdk-list')
    };

    let state = loadState();

    function applyThemeFromState() {
        document.documentElement.setAttribute('data-theme', state.theme === 'light' ? 'light' : 'dark');
    }

    function hydrateProfile() {
        el.profileName.value = state.profile.name || '';
        el.profileBio.value = state.profile.bio || '';
    }

    function hydrateFocus() {
        state.focus.focusMin = clampInt(state.focus.focusMin, 1, 120, 25);
        state.focus.breakMin = clampInt(state.focus.breakMin, 1, 60, 5);
        state.focus.longBreakMin = clampInt(state.focus.longBreakMin, 1, 60, 15);
        if (!state.focus.remainingSec || state.focus.remainingSec < 0) state.focus.remainingSec = durationForMode(state.focus.mode);
        syncFocusInputsFromState();
        renderFocus();

        if (state.focus.running) {
            state.focus.running = false;
            state.focus.lastTickAt = null;
            saveState();
        }
    }

    function hydrateAll() {
        hydrateProfile();
        renderTodos();
        renderNotes();
        hydrateFocus();
        renderHome();
        setPage(currentRoute());
    }

    // Events: global
    window.addEventListener('hashchange', () => {
        const route = currentRoute();
        setPage(ROUTES[route] ? route : '/home');
        el.sidebar.classList.remove('is-open');
    });

    el.sidebarToggle.addEventListener('click', () => {
        el.sidebar.classList.toggle('is-open');
    });

    el.themeToggle.addEventListener('click', () => setTheme(state.theme === 'dark' ? 'light' : 'dark'));
    el.cmdkOpen.addEventListener('click', openDialog);
    el.dialogClose.addEventListener('click', closeDialog);
    el.dialogBackdrop.addEventListener('click', (e) => {
        if (e.target === el.dialogBackdrop) closeDialog();
    });
    el.cmdkInput.addEventListener('input', renderCmdk);

    document.addEventListener('keydown', (e) => {
        const isMac = navigator.platform.toLowerCase().includes('mac');
        const mod = isMac ? e.metaKey : e.ctrlKey;
        if (mod && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (el.dialogBackdrop.hidden) openDialog();
            else closeDialog();
        }
        if (e.key === 'Escape' && !el.dialogBackdrop.hidden) closeDialog();
    });

    el.globalSearch.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') handleGlobalSearch();
    });

    el.exportBtn.addEventListener('click', exportJSON);
    el.importBtn.addEventListener('click', () => el.importFile.click());
    el.importFile.addEventListener('change', () => {
        const file = el.importFile.files && el.importFile.files[0];
        importJSONFile(file);
        el.importFile.value = '';
    });

    // Events: home
    el.quickTodoAdd.addEventListener('click', () => addTodo(el.quickTodo.value));
    el.quickTodo.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addTodo(el.quickTodo.value);
    });
    el.quickNoteAdd.addEventListener('click', () => {
        const body = String(el.quickNote.value || '').trim();
        if (!body) return toast('입력 필요', '노트 내용을 입력해주세요.');
        el.noteTitle.value = '빠른 메모';
        el.noteTags.value = 'quick';
        el.noteBody.value = body;
        el.quickNote.value = '';
        navigate('/notes');
        toast('이동', '노트 페이지에서 저장해요.');
    });

    // Events: todo
    el.addBtn.addEventListener('click', () => addTodo(el.todoInput.value));
    el.todoInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') addTodo(el.todoInput.value);
    });
    el.todoSearch.addEventListener('input', () => {
        todoSearch = String(el.todoSearch.value || '');
        renderTodos();
    });
    document.querySelectorAll('.segmented__btn[data-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
            todoFilter = btn.dataset.filter || 'all';
            document.querySelectorAll('.segmented__btn[data-filter]').forEach((b) => b.classList.toggle('is-active', b === btn));
            renderTodos();
        });
    });
    el.todoClearCompleted.addEventListener('click', clearCompletedTodos);
    el.todoClearAll.addEventListener('click', clearAllTodos);

    // Events: notes
    el.noteSave.addEventListener('click', saveNote);
    el.noteClear.addEventListener('click', clearNoteEditor);
    el.noteSearch.addEventListener('input', () => {
        noteSearch = String(el.noteSearch.value || '');
        renderNotes();
    });

    // Autosave draft (simple)
    ['input', 'change'].forEach((ev) => {
        el.noteTitle.addEventListener(ev, () => saveDraft());
        el.noteTags.addEventListener(ev, () => saveDraft());
        el.noteBody.addEventListener(ev, () => saveDraft());
    });

    function saveDraft() {
        try {
            const draft = {
                title: String(el.noteTitle.value || '').slice(0, 80),
                tags: String(el.noteTags.value || '').slice(0, 80),
                body: String(el.noteBody.value || '').slice(0, 6000),
                editingNoteId
            };
            localStorage.setItem(STORAGE_KEY + ':draft', JSON.stringify(draft));
        } catch {
            // ignore
        }
    }

    function loadDraft() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY + ':draft');
            if (!raw) return;
            const d = JSON.parse(raw);
            if (!d || typeof d !== 'object') return;
            el.noteTitle.value = String(d.title || '');
            el.noteTags.value = String(d.tags || '');
            el.noteBody.value = String(d.body || '');
            editingNoteId = d.editingNoteId || null;
        } catch {
            // ignore
        }
    }

    // Events: focus
    el.timerStart.addEventListener('click', startTimer);
    el.timerPause.addEventListener('click', pauseTimer);
    el.timerReset.addEventListener('click', resetTimer);
    el.notifyEnable.addEventListener('click', enableNotifications);
    el.focusClearLog.addEventListener('click', clearFocusLog);
    [el.focusMin, el.breakMin, el.longBreakMin].forEach((inp) => {
        inp.addEventListener('change', () => {
            applyFocusInputsToState();
            resetTimer();
        });
    });

    // Events: settings
    el.profileSave.addEventListener('click', () => {
        state.profile.name = String(el.profileName.value || '').slice(0, 40);
        state.profile.bio = String(el.profileBio.value || '').slice(0, 800);
        saveState();
        renderHome();
        toast('저장됨', '프로필을 저장했어요.');
    });
    el.dataExport.addEventListener('click', exportJSON);
    el.dataImport.addEventListener('click', () => el.importFile.click());
    el.dataReset.addEventListener('click', resetAll);

    // Startup
    applyThemeFromState();
    loadDraft();
    hydrateAll();

    if (!window.location.hash) navigate('/home');
})();
