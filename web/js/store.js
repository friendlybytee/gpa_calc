import {
  DEFAULT_THRESHOLD,
  STANDARD_WEIGHTS,
  clampedThreshold,
  normalizedWeight,
  createGradeItem,
  defaultPresets,
  generateId,
} from './engine.js';

const STORAGE_KEY = 'avg_calc.pwa_state.v1';
const IDB_NAME = 'avg_calculator_pwa_db';
const IDB_STORE = 'app_state';
const IDB_KEY = 'singleton';
const BACKUP_VERSION = 1;

function cleanCustomWeights(weights) {
  if (!Array.isArray(weights)) return [];
  const result = [];
  for (const w of weights) {
    const num = Number(w);
    if (!Number.isFinite(num) || num < 0.1 || num > 20.0) continue;
    const norm = normalizedWeight(num);
    const isStd = STANDARD_WEIGHTS.some((sw) => Math.abs(sw - norm) < 1e-4);
    if (!isStd && !result.some((rw) => Math.abs(rw - norm) < 1e-4)) {
      result.push(norm);
    }
  }
  return result.sort((a, b) => a - b);
}

function sanitizePreset(raw, fallbackOrder) {
  if (!raw || typeof raw !== 'object') return null;
  const kind = raw.kind === 'quickGrade' ? 'quickGrade' : 'weightProfile';
  const weight = normalizedWeight(raw.weight ?? 1.0);
  const gradeValue =
    kind === 'quickGrade' ? Math.min(5, Math.max(2, Math.round(Number(raw.gradeValue ?? 5)))) : null;
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : kind === 'quickGrade' ? `${gradeValue} ×${weight}` : 'Пресет';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : generateId(),
    title,
    kind,
    gradeValue,
    weight,
    symbolName: typeof raw.symbolName === 'string' && raw.symbolName ? raw.symbolName : kind === 'quickGrade' ? 'bolt.fill' : 'doc.text.magnifyingglass',
    sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : fallbackOrder,
  };
}

function sanitizeAbsences(raw) {
  const num = Math.floor(Number(raw));
  return Number.isFinite(num) && num > 0 ? Math.min(999, num) : 0;
}

function sanitizeSubject(raw, fallbackOrder) {
  if (!raw || typeof raw !== 'object') return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  const grades = Array.isArray(raw.grades) ? raw.grades.map((g) => createGradeItem(g)) : [];
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : generateId(),
    name,
    symbolName: typeof raw.symbolName === 'string' && raw.symbolName ? raw.symbolName : 'book.closed.fill',
    colorName: typeof raw.colorName === 'string' && raw.colorName ? raw.colorName : 'blue',
    sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : fallbackOrder,
    createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now(),
    grades,
    absences: sanitizeAbsences(raw.absences),
  };
}

export function createDefaultState() {
  return {
    version: BACKUP_VERSION,
    updatedAt: Date.now(),
    roundingThreshold: DEFAULT_THRESHOLD,
    customWeights: [],
    quickGrades: [],
    subjects: [],
    presets: defaultPresets(),
  };
}

export function sanitizeState(raw) {
  if (!raw || typeof raw !== 'object') {
    return createDefaultState();
  }
  const roundingThreshold =
    raw.roundingThreshold !== undefined ? clampedThreshold(raw.roundingThreshold) : DEFAULT_THRESHOLD;
  const customWeights = cleanCustomWeights(raw.customWeights);
  const quickGrades = Array.isArray(raw.quickGrades) ? raw.quickGrades.map((g) => createGradeItem(g)) : [];
  const subjects = Array.isArray(raw.subjects)
    ? raw.subjects
        .map((s, idx) => sanitizeSubject(s, idx))
        .filter(Boolean)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((s, idx) => ({ ...s, sortOrder: idx }))
    : [];
  const presets = Array.isArray(raw.presets)
    ? raw.presets
        .map((p, idx) => sanitizePreset(p, idx))
        .filter(Boolean)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((p, idx) => ({ ...p, sortOrder: idx }))
    : defaultPresets();

  return {
    version: BACKUP_VERSION,
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
    roundingThreshold,
    customWeights,
    quickGrades,
    subjects,
    presets,
  };
}

function openIdb() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readFromIdb() {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => {
        db.close();
        resolve(req.result ?? null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeToIdb(state) {
  const db = await openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(state, IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export class AppStore {
  constructor(initialState = null) {
    this._listeners = new Set();
    this._hasLocal = false;

    if (initialState) {
      this._state = sanitizeState(initialState);
    } else {
      const local = this._readLocal();
      if (local) {
        this._hasLocal = true;
        this._state = sanitizeState(local);
      } else {
        this._state = createDefaultState();
        this._writeLocal(this._state);
      }
    }
  }

  _readLocal() {
    if (typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  _writeLocal(state) {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted modes; IndexedDB remains primary.
    }
  }

  async hydrateFromIndexedDB() {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.persist === 'function') {
      navigator.storage.persist().catch(() => {});
    }

    const idbData = await readFromIdb();
    if (!idbData) {
      await writeToIdb(this._state);
      return;
    }

    const idbState = sanitizeState(idbData);
    if (!this._hasLocal || idbState.updatedAt > this._state.updatedAt) {
      this._state = idbState;
      this._writeLocal(this._state);
      this._notify();
    } else if (this._state.updatedAt > idbState.updatedAt) {
      await writeToIdb(this._state);
    }
  }

  get state() {
    return this._state;
  }

  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }

  _notify() {
    for (const listener of this._listeners) {
      listener(this._state);
    }
  }

  _commit(mutator) {
    const next = structuredClone(this._state);
    mutator(next);
    next.updatedAt = Date.now();
    this._state = next;
    this._hasLocal = true;
    this._writeLocal(this._state);
    writeToIdb(this._state).catch(() => {});
    this._notify();
  }

  // --- Settings & Weights ---

  getAllAvailableWeights() {
    const combined = [...STANDARD_WEIGHTS];
    for (const w of this._state.customWeights) {
      if (!combined.some((cw) => Math.abs(cw - w) < 1e-4)) {
        combined.push(w);
      }
    }
    return combined.sort((a, b) => a - b);
  }

  setRoundingThreshold(value) {
    const clamped = clampedThreshold(value);
    if (Math.abs(clamped - this._state.roundingThreshold) < 1e-6) return;
    this._commit((s) => {
      s.roundingThreshold = clamped;
    });
  }

  addCustomWeight(rawWeight) {
    const norm = normalizedWeight(rawWeight);
    const isStd = STANDARD_WEIGHTS.some((sw) => Math.abs(sw - norm) < 1e-4);
    const exists = this._state.customWeights.some((cw) => Math.abs(cw - norm) < 1e-4);
    if (!isStd && !exists) {
      this._commit((s) => {
        s.customWeights = [...s.customWeights, norm].sort((a, b) => a - b);
      });
    }
    return norm;
  }

  removeCustomWeight(weight) {
    this._commit((s) => {
      s.customWeights = s.customWeights.filter((w) => Math.abs(w - weight) >= 1e-4);
    });
  }

  // --- Quick Calculator Grades ---

  addQuickGrade(value, weight = 1.0, label = null) {
    const item = createGradeItem({ value, weight, label });
    this._commit((s) => {
      s.quickGrades.push(item);
    });
    return item;
  }

  updateQuickGrade(updated) {
    const clean = createGradeItem(updated);
    this._commit((s) => {
      const idx = s.quickGrades.findIndex((g) => g.id === clean.id);
      if (idx !== -1) s.quickGrades[idx] = clean;
    });
  }

  deleteQuickGrade(id) {
    this._commit((s) => {
      s.quickGrades = s.quickGrades.filter((g) => g.id !== id);
    });
  }

  deleteLastQuickGrade() {
    if (this._state.quickGrades.length === 0) return;
    this._commit((s) => {
      s.quickGrades.pop();
    });
  }

  clearQuickGrades() {
    if (this._state.quickGrades.length === 0) return;
    this._commit((s) => {
      s.quickGrades = [];
    });
  }

  // --- Subjects ---

  getSubject(id) {
    return this._state.subjects.find((s) => s.id === id) ?? null;
  }

  addSubject({
    name,
    symbolName = 'book.closed.fill',
    colorName = 'blue',
    initialGrades = [],
    absences = 0,
  }) {
    const trimmed = String(name ?? '').trim();
    if (!trimmed) return null;
    const subject = {
      id: generateId(),
      name: trimmed,
      symbolName,
      colorName,
      sortOrder: this._state.subjects.length,
      createdAt: Date.now(),
      grades: initialGrades.map((g) =>
        createGradeItem({
          value: g.value,
          weight: g.weight,
          label: g.label,
          createdAt: g.createdAt,
        }),
      ),
      absences: sanitizeAbsences(absences),
    };
    this._commit((s) => {
      s.subjects.push(subject);
    });
    return subject;
  }

  updateSubject(id, { name, symbolName, colorName }) {
    const trimmed = String(name ?? '').trim();
    if (!trimmed) return;
    this._commit((s) => {
      const subj = s.subjects.find((item) => item.id === id);
      if (!subj) return;
      subj.name = trimmed;
      if (symbolName) subj.symbolName = symbolName;
      if (colorName) subj.colorName = colorName;
    });
  }

  deleteSubject(id) {
    this._commit((s) => {
      s.subjects = s.subjects
        .filter((item) => item.id !== id)
        .map((item, idx) => ({ ...item, sortOrder: idx }));
    });
  }

  moveSubject(id, direction) {
    const idx = this._state.subjects.findIndex((item) => item.id === id);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= this._state.subjects.length) return;
    this._commit((s) => {
      const [moved] = s.subjects.splice(idx, 1);
      s.subjects.splice(targetIdx, 0, moved);
      s.subjects.forEach((item, i) => {
        item.sortOrder = i;
      });
    });
  }

  saveGradesToSubject(subjectId, grades, mode = 'append') {
    this._commit((s) => {
      const subj = s.subjects.find((item) => item.id === subjectId);
      if (!subj) return;
      const copies = grades.map((g) =>
        createGradeItem({
          value: g.value,
          weight: g.weight,
          label: g.label,
          createdAt: g.createdAt,
        }),
      );
      if (mode === 'replace') {
        subj.grades = copies;
      } else {
        subj.grades.push(...copies);
      }
    });
  }

  addSubjectGrade(subjectId, value, weight = 1.0, label = null) {
    const item = createGradeItem({ value, weight, label });
    this._commit((s) => {
      const subj = s.subjects.find((entry) => entry.id === subjectId);
      if (subj) subj.grades.push(item);
    });
    return item;
  }

  updateSubjectGrade(subjectId, updated) {
    const clean = createGradeItem(updated);
    this._commit((s) => {
      const subj = s.subjects.find((entry) => entry.id === subjectId);
      if (!subj) return;
      const idx = subj.grades.findIndex((g) => g.id === clean.id);
      if (idx !== -1) subj.grades[idx] = clean;
    });
  }

  deleteSubjectGrade(subjectId, gradeId) {
    this._commit((s) => {
      const subj = s.subjects.find((entry) => entry.id === subjectId);
      if (!subj) return;
      subj.grades = subj.grades.filter((g) => g.id !== gradeId);
    });
  }

  deleteLastSubjectGrade(subjectId) {
    this._commit((s) => {
      const subj = s.subjects.find((entry) => entry.id === subjectId);
      if (!subj || subj.grades.length === 0) return;
      subj.grades.pop();
    });
  }

  clearSubjectGrades(subjectId) {
    this._commit((s) => {
      const subj = s.subjects.find((entry) => entry.id === subjectId);
      if (!subj || subj.grades.length === 0) return;
      subj.grades = [];
    });
  }

  setSubjectAbsences(subjectId, count) {
    const clean = sanitizeAbsences(count);
    this._commit((s) => {
      const subj = s.subjects.find((entry) => entry.id === subjectId);
      if (subj) subj.absences = clean;
    });
  }

  adjustSubjectAbsences(subjectId, delta) {
    const subj = this.getSubject(subjectId);
    if (!subj) return;
    const next = sanitizeAbsences((subj.absences ?? 0) + delta);
    if (next === (subj.absences ?? 0)) return;
    this.setSubjectAbsences(subjectId, next);
  }

  importJournalSubjects(parsedSubjects, mode = 'replace') {
    let createdSubjects = 0;
    let updatedSubjects = 0;
    let totalGrades = 0;
    let totalAbsences = 0;

    this._commit((s) => {
      for (const entry of parsedSubjects) {
        const trimmedName = String(entry.name ?? '').trim();
        if (!trimmedName) continue;
        const lower = trimmedName.toLowerCase();
        const gradeCopies = (entry.grades ?? []).map((g) =>
          createGradeItem({
            value: g.value,
            weight: g.weight,
            label: g.label ?? null,
          }),
        );
        const absencesCount = sanitizeAbsences(entry.absences);
        totalGrades += gradeCopies.length;
        totalAbsences += absencesCount;

        const existing = s.subjects.find((item) => item.name.trim().toLowerCase() === lower);
        if (existing) {
          if (mode === 'replace') {
            existing.grades = gradeCopies;
            existing.absences = absencesCount;
          } else {
            existing.grades.push(...gradeCopies);
            existing.absences = sanitizeAbsences((existing.absences ?? 0) + absencesCount);
          }
          updatedSubjects += 1;
        } else {
          s.subjects.push({
            id: generateId(),
            name: trimmedName,
            symbolName: entry.symbolName || 'book.closed.fill',
            colorName: entry.colorName || 'blue',
            sortOrder: s.subjects.length,
            createdAt: Date.now(),
            grades: gradeCopies,
            absences: absencesCount,
          });
          createdSubjects += 1;
        }
      }
    });

    return {
      createdSubjects,
      updatedSubjects,
      totalTouchedSubjects: createdSubjects + updatedSubjects,
      totalGrades,
      totalAbsences,
    };
  }

  // --- Keyboard Presets ---

  addPreset({ title, kind, gradeValue = null, weight, symbolName = 'doc.text.magnifyingglass' }) {
    const preset = sanitizePreset(
      {
        id: generateId(),
        title,
        kind,
        gradeValue,
        weight,
        symbolName: kind === 'quickGrade' ? 'bolt.fill' : symbolName,
        sortOrder: this._state.presets.length,
      },
      this._state.presets.length,
    );
    if (!preset) return null;
    this._commit((s) => {
      s.presets.push(preset);
    });
    return preset;
  }

  updatePreset(id, { title, kind, gradeValue = null, weight, symbolName }) {
    this._commit((s) => {
      const idx = s.presets.findIndex((p) => p.id === id);
      if (idx === -1) return;
      const updated = sanitizePreset(
        {
          id,
          title,
          kind,
          gradeValue,
          weight,
          symbolName: kind === 'quickGrade' ? 'bolt.fill' : symbolName,
          sortOrder: idx,
        },
        idx,
      );
      if (updated) s.presets[idx] = updated;
    });
  }

  deletePreset(id) {
    this._commit((s) => {
      s.presets = s.presets
        .filter((p) => p.id !== id)
        .map((p, idx) => ({ ...p, sortOrder: idx }));
    });
  }

  movePreset(id, direction) {
    const idx = this._state.presets.findIndex((p) => p.id === id);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= this._state.presets.length) return;
    this._commit((s) => {
      const [moved] = s.presets.splice(idx, 1);
      s.presets.splice(targetIdx, 0, moved);
      s.presets.forEach((p, i) => {
        p.sortOrder = i;
      });
    });
  }

  resetPresetsToDefaults() {
    this._commit((s) => {
      s.presets = defaultPresets();
    });
  }

  // --- Backup Export / Import ---

  exportBackupJson() {
    return JSON.stringify(
      {
        app: 'AvgCalculatorPWA',
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        data: this._state,
      },
      null,
      2,
    );
  }

  importBackupJson(jsonText) {
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      throw new Error('Файл повреждён или не является корректным JSON.');
    }

    const payload = parsed && typeof parsed === 'object' && parsed.data ? parsed.data : parsed;
    if (!payload || typeof payload !== 'object') {
      throw new Error('Неверный формат резервной копии.');
    }

    const hasRecognizedKeys =
      'roundingThreshold' in payload ||
      'subjects' in payload ||
      'quickGrades' in payload ||
      'presets' in payload;
    if (!hasRecognizedKeys) {
      throw new Error('В файле не найдены данные калькулятора.');
    }

    const restored = sanitizeState(payload);
    this._commit((s) => {
      s.roundingThreshold = restored.roundingThreshold;
      s.customWeights = restored.customWeights;
      s.quickGrades = restored.quickGrades;
      s.subjects = restored.subjects;
      s.presets = restored.presets;
    });

    return {
      subjectsCount: restored.subjects.length,
      quickGradesCount: restored.quickGrades.length,
    };
  }
}
