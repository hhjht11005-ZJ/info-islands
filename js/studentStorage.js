/* Each tab keeps its teacher binding. Student data is stored in a teacher namespace. */
(() => {
  const raw = window.localStorage || localStorage;
  let teacherId = new URLSearchParams(window.location.search).get('t')?.trim() || raw.getItem('island_teacher_id') || '';
  const shared = key => !String(key).startsWith('ii:');
  const prefix = () => `ii:tenant:${encodeURIComponent(teacherId || 'DEFAULT')}:`;
  const physical = key => shared(key) ? key : prefix() + key;
  const keys = () => {
    const result = [];
    for (let i = 0; i < raw.length; i++) {
      const key = raw.key(i);
      if (key.startsWith(prefix())) result.push(key.slice(prefix().length));
      else if (shared(key)) result.push(key);
    }
    return result;
  };
  window.StudentStorage = {
    get teacherId() { return teacherId; },
    bindTeacher(id) { teacherId = String(id || '').trim(); },
    getItem(key) { return raw.getItem(physical(key)); },
    setItem(key, value) { raw.setItem(physical(key), value); },
    removeItem(key) { raw.removeItem(physical(key)); },
    key(index) { return keys()[index] ?? null; },
    get length() { return keys().length; }
  };
})();
