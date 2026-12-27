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
const BACKUP_VERSION = 2;
const DEFAULT_PROFILE_NAME = 'Основной';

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
  const title =
    typeof raw.title === 'string' && raw.title.trim()
      ? raw.title.trim()
      : kind === 'quickGrade'
        ? `${gradeValue} ×${weight}`
        : 'Пресет';
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : generateId(),
    title,
    kind,
    gradeValue,
    weight,
    symbolName:
      typeof raw.symbolName === 'string' && raw.symbolName
        ? raw.symbolName
        : kind === 'quickGrade'
          ? 'bolt.fill'
          : 'doc.text.magnifyingglass',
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

function sanitizeSubjectsList(rawSubjects) {
  if (!Array.isArray(rawSubjects)) return [];
  return rawSubjects
    .map((s, idx) => sanitizeSubject(s, idx))
    .filter(Boolean)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((s, idx) => ({ ...s, sortOrder: idx }));
}

function sanitizeFolder(raw, fallbackOrder) {
  if (!raw || typeof raw !== 'object') return null;
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) return null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : generateId(),
    name,
    sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : fallbackOrder,
    createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now(),
  };
}

function sanitizeProfile(raw, fallbackOrder, validFolderIds) {
  if (!raw || typeof raw !== 'object') return null;
  const name = typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : `Профиль ${fallbackOrder + 1}`;
  const folderId =
    typeof raw.folderId === 'string' && validFolderIds.has(raw.folderId) ? raw.folderId : null;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : generateId(),
    name,
    folderId,
    sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : fallbackOrder,
    createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : Date.now(),
    subjects: sanitizeSubjectsList(raw.subjects),
  };
}

function dedupeById(items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push(item);
  }
  return result;
}

export function createDefaultState() {
  const defaultProfile = {
    id: generateId(),
    name: DEFAULT_PROFILE_NAME,
    folderId: null,
    sortOrder: 0,
    createdAt: Date.now(),
    subjects: [],
  };
  return {
    version: BACKUP_VERSION,
    updatedAt: Date.now(),
    roundingThreshold: DEFAULT_THRESHOLD,
    customWeights: [],
    quickGrades: [],
    presets: defaultPresets(),
    profileFolders: [],
    profiles: [defaultProfile],
    activeProfileId: defaultProfile.id,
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
  const presets = Array.isArray(raw.presets)
    ? raw.presets
        .map((p, idx) => sanitizePreset(p, idx))
        .filter(Boolean)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((p, idx) => ({ ...p, sortOrder: idx }))
    : defaultPresets();

  const profileFolders = Array.isArray(raw.profileFolders)
    ? dedupeById(
        raw.profileFolders
          .map((f, idx) => sanitizeFolder(f, idx))
          .filter(Boolean)
          .sort((a, b) => a.sortOrder - b.sortOrder),
      ).map((f, idx) => ({ ...f, sortOrder: idx }))
    : [];

  const validFolderIds = new Set(profileFolders.map((f) => f.id));

  let profiles = [];
  if (Array.isArray(raw.profiles)) {
    profiles = dedupeById(
      raw.profiles
        .map((p, idx) => sanitizeProfile(p, idx, validFolderIds))
        .filter(Boolean)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    ).map((p, idx) => ({ ...p, sortOrder: idx }));
  }

  // Backward-compatible migration from v1 state (top-level subjects without profiles)
  if (profiles.length === 0) {
    const legacySubjects = sanitizeSubjectsList(raw.subjects);
    profiles = [
      {
        id: generateId(),
        name: DEFAULT_PROFILE_NAME,
        folderId: null,
        sortOrder: 0,
        createdAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
        subjects: legacySubjects,
      },
    ];
  }

  const activeProfileId =
    typeof raw.activeProfileId === 'string' && profiles.some((p) => p.id === raw.activeProfileId)
      ? raw.activeProfileId
      : profiles[0].id;

  return {
    version: BACKUP_VERSION,
    updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now(),
    roundingThreshold,
    customWeights,
    quickGrades,
    presets,
    profileFolders,
    profiles,
    activeProfileId,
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

  _activeProfileIn(state) {
    return state.profiles.find((p) => p.id === state.activeProfileId) ?? state.profiles[0];
  }

  // --- Profiles & Folders ---

  getActiveProfile() {
    return this._activeProfileIn(this._state);
  }

  getActiveSubjects() {
    return this.getActiveProfile().subjects;
  }

  getProfile(id) {
    return this._state.profiles.find((p) => p.id === id) ?? null;
  }

  getFolder(id) {
    return this._state.profileFolders.find((f) => f.id === id) ?? null;
  }

  setActiveProfile(id) {
    if (id === this._state.activeProfileId) return true;
    if (!this.getProfile(id)) return false;
    this._commit((s) => {
      s.activeProfileId = id;
    });
    return true;
  }

  addProfileFolder(name) {
    const trimmed = String(name ?? '').trim();
    if (!trimmed) return null;
    const folder = {
      id: generateId(),
      name: trimmed,
      sortOrder: this._state.profileFolders.length,
      createdAt: Date.now(),
    };
    this._commit((s) => {
      s.profileFolders.push(folder);
    });
    return folder;
  }

  updateProfileFolder(id, { name }) {
    const trimmed = String(name ?? '').trim();
    if (!trimmed) return;
    this._commit((s) => {
      const folder = s.profileFolders.find((f) => f.id === id);
      if (folder) folder.name = trimmed;
    });
  }

  moveProfileFolder(id, direction) {
    const idx = this._state.profileFolders.findIndex((f) => f.id === id);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= this._state.profileFolders.length) return;
    this._commit((s) => {
      const [moved] = s.profileFolders.splice(idx, 1);
      s.profileFolders.splice(targetIdx, 0, moved);
      s.profileFolders.forEach((f, i) => {
        f.sortOrder = i;
      });
    });
  }

  deleteProfileFolder(id) {
    if (!this.getFolder(id)) return false;
    this._commit((s) => {
      s.profileFolders = s.profileFolders
        .filter((f) => f.id !== id)
        .map((f, idx) => ({ ...f, sortOrder: idx }));
      for (const profile of s.profiles) {
        if (profile.folderId === id) {
          profile.folderId = null;
        }
      }
    });
    return true;
  }

  addProfile({ name, folderId = null, subjects = [], activate = true }) {
    const trimmed = String(name ?? '').trim();
    if (!trimmed) return null;
    const validFolderId =
      typeof folderId === 'string' && this._state.profileFolders.some((f) => f.id === folderId)
        ? folderId
        : null;
    const profile = {
      id: generateId(),
      name: trimmed,
      folderId: validFolderId,
      sortOrder: this._state.profiles.length,
      createdAt: Date.now(),
      subjects: sanitizeSubjectsList(subjects),
    };
    this._commit((s) => {
      s.profiles.push(profile);
      if (activate) {
        s.activeProfileId = profile.id;
      }
    });
    return profile;
  }

  updateProfile(id, { name, folderId }) {
    const trimmed = name !== undefined ? String(name ?? '').trim() : undefined;
    if (trimmed !== undefined && !trimmed) return;
    this._commit((s) => {
      const profile = s.profiles.find((p) => p.id === id);
      if (!profile) return;
      if (trimmed !== undefined) profile.name = trimmed;
      if (folderId !== undefined) {
        profile.folderId =
          typeof folderId === 'string' && s.profileFolders.some((f) => f.id === folderId)
            ? folderId
            : null;
      }
    });
  }

  copyProfile(sourceId, { name, folderId, includeGrades = false, activate = true } = {}) {
    const source = this.getProfile(sourceId);
    if (!source) return null;
    const trimmed = String(name ?? '').trim() || `${source.name} (копия)`;
    const targetFolderId =
      folderId !== undefined
        ? typeof folderId === 'string' && this._state.profileFolders.some((f) => f.id === folderId)
          ? folderId
          : null
        : source.folderId;

    const now = Date.now();
    const clonedSubjects = source.subjects.map((subj, idx) => ({
      id: generateId(),
      name: subj.name,
      symbolName: subj.symbolName,
      colorName: subj.colorName,
      sortOrder: idx,
      createdAt: now,
      grades: includeGrades
        ? subj.grades.map((g) =>
            createGradeItem({
              value: g.value,
              weight: g.weight,
              label: g.label,
              createdAt: g.createdAt,
            }),
          )
        : [],
      absences: includeGrades ? sanitizeAbsences(subj.absences) : 0,
    }));

    const copy = {
      id: generateId(),
      name: trimmed,
      folderId: targetFolderId,
      sortOrder: this._state.profiles.length,
      createdAt: now,
      subjects: clonedSubjects,
    };

    this._commit((s) => {
      s.profiles.push(copy);
      if (activate) {
        s.activeProfileId = copy.id;
      }
    });

    return copy;
  }

  clearProfileGrades(profileId = this._state.activeProfileId) {
    const target = this.getProfile(profileId);
    if (!target) {
      return { clearedSubjectsCount: 0, clearedGradesCount: 0, clearedAbsencesCount: 0 };
    }
    let clearedSubjectsCount = 0;
    let clearedGradesCount = 0;
    let clearedAbsencesCount = 0;

    for (const subj of target.subjects) {
      const gCount = subj.grades.length;
      const aCount = subj.absences || 0;
      if (gCount > 0 || aCount > 0) {
        clearedSubjectsCount += 1;
        clearedGradesCount += gCount;
        clearedAbsencesCount += aCount;
      }
    }

    if (clearedGradesCount === 0 && clearedAbsencesCount === 0) {
      return { clearedSubjectsCount: 0, clearedGradesCount: 0, clearedAbsencesCount: 0 };
    }

    this._commit((s) => {
      const profile = s.profiles.find((p) => p.id === profileId);
      if (!profile) return;
      for (const subj of profile.subjects) {
        subj.grades = [];
        subj.absences = 0;
      }
    });

    return { clearedSubjectsCount, clearedGradesCount, clearedAbsencesCount };
  }

  clearProfileAll(profileId = this._state.activeProfileId) {
    const target = this.getProfile(profileId);
    if (!target || target.subjects.length === 0) {
      return { removedSubjectsCount: 0 };
    }
    const removedSubjectsCount = target.subjects.length;
    this._commit((s) => {
      const profile = s.profiles.find((p) => p.id === profileId);
      if (!profile) return;
      profile.subjects = [];
    });
    return { removedSubjectsCount };
  }

  deleteProfile(id) {
    if (this._state.profiles.length <= 1) return false;
    const target = this.getProfile(id);
    if (!target) return false;

    this._commit((s) => {
      const deletedFolderId = target.folderId;
      s.profiles = s.profiles
        .filter((p) => p.id !== id)
        .map((p, idx) => ({ ...p, sortOrder: idx }));
      if (s.activeProfileId === id) {
        const sameFolder = s.profiles.find((p) => p.folderId === deletedFolderId);
        s.activeProfileId = (sameFolder ?? s.profiles[0]).id;
      }
    });
    return true;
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

  // --- Subjects (scoped to active profile) ---

  getSubject(id) {
    return this.getActiveSubjects().find((s) => s.id === id) ?? null;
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
    const activeSubjects = this.getActiveSubjects();
    const subject = {
      id: generateId(),
      name: trimmed,
      symbolName,
      colorName,
      sortOrder: activeSubjects.length,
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
      const profile = this._activeProfileIn(s);
      profile.subjects.push(subject);
    });
    return subject;
  }

  updateSubject(id, { name, symbolName, colorName }) {
    const trimmed = String(name ?? '').trim();
    if (!trimmed) return;
    this._commit((s) => {
      const profile = this._activeProfileIn(s);
      const subj = profile.subjects.find((item) => item.id === id);
      if (!subj) return;
      subj.name = trimmed;
      if (symbolName) subj.symbolName = symbolName;
      if (colorName) subj.colorName = colorName;
    });
  }

  deleteSubject(id) {
    this._commit((s) => {
      const profile = this._activeProfileIn(s);
      profile.subjects = profile.subjects
        .filter((item) => item.id !== id)
        .map((item, idx) => ({ ...item, sortOrder: idx }));
    });
  }

  moveSubject(id, direction) {
    const subjects = this.getActiveSubjects();
    const idx = subjects.findIndex((item) => item.id === id);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= subjects.length) return;
    this._commit((s) => {
      const profile = this._activeProfileIn(s);
      const [moved] = profile.subjects.splice(idx, 1);
      profile.subjects.splice(targetIdx, 0, moved);
      profile.subjects.forEach((item, i) => {
        item.sortOrder = i;
      });
    });
  }

  saveGradesToSubject(subjectId, grades, mode = 'append') {
    this._commit((s) => {
      const profile = this._activeProfileIn(s);
      const subj = profile.subjects.find((item) => item.id === subjectId);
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
      const profile = this._activeProfileIn(s);
      const subj = profile.subjects.find((entry) => entry.id === subjectId);
      if (subj) subj.grades.push(item);
    });
    return item;
  }

  updateSubjectGrade(subjectId, updated) {
    const clean = createGradeItem(updated);
    this._commit((s) => {
      const profile = this._activeProfileIn(s);
      const subj = profile.subjects.find((entry) => entry.id === subjectId);
      if (!subj) return;
      const idx = subj.grades.findIndex((g) => g.id === clean.id);
      if (idx !== -1) subj.grades[idx] = clean;
    });
  }

  deleteSubjectGrade(subjectId, gradeId) {
    this._commit((s) => {
      const profile = this._activeProfileIn(s);
      const subj = profile.subjects.find((entry) => entry.id === subjectId);
      if (!subj) return;
      subj.grades = subj.grades.filter((g) => g.id !== gradeId);
    });
  }

  deleteLastSubjectGrade(subjectId) {
    this._commit((s) => {
      const profile = this._activeProfileIn(s);
      const subj = profile.subjects.find((entry) => entry.id === subjectId);
      if (!subj || subj.grades.length === 0) return;
      subj.grades.pop();
    });
  }

  clearSubjectGrades(subjectId) {
    this._commit((s) => {
      const profile = this._activeProfileIn(s);
      const subj = profile.subjects.find((entry) => entry.id === subjectId);
      if (!subj || subj.grades.length === 0) return;
      subj.grades = [];
    });
  }

  setSubjectAbsences(subjectId, count) {
    const clean = sanitizeAbsences(count);
    this._commit((s) => {
      const profile = this._activeProfileIn(s);
      const subj = profile.subjects.find((entry) => entry.id === subjectId);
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

  importJournalSubjects(parsedSubjects, mode = 'replace', options = {}) {
    let createdSubjects = 0;
    let updatedSubjects = 0;
    let totalGrades = 0;
    let totalAbsences = 0;
    let resultProfileId = null;
    let resultProfileName = '';
    let createdProfile = false;

    this._commit((s) => {
      let targetProfile = null;
      if (options.createNewProfile) {
        const rawName = String(options.createNewProfile.name ?? '').trim();
        const profileName = rawName || `Профиль ${s.profiles.length + 1}`;
        const rawFolderId = options.createNewProfile.folderId;
        const folderId =
          typeof rawFolderId === 'string' && s.profileFolders.some((f) => f.id === rawFolderId)
            ? rawFolderId
            : null;
        targetProfile = {
          id: generateId(),
          name: profileName,
          folderId,
          sortOrder: s.profiles.length,
          createdAt: Date.now(),
          subjects: [],
        };
        s.profiles.push(targetProfile);
        if (options.createNewProfile.activate !== false) {
          s.activeProfileId = targetProfile.id;
        }
        createdProfile = true;
      } else if (options.targetProfileId) {
        targetProfile = s.profiles.find((p) => p.id === options.targetProfileId) ?? this._activeProfileIn(s);
      } else {
        targetProfile = this._activeProfileIn(s);
      }

      resultProfileId = targetProfile.id;
      resultProfileName = targetProfile.name;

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

        const existing = targetProfile.subjects.find((item) => item.name.trim().toLowerCase() === lower);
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
          targetProfile.subjects.push({
            id: generateId(),
            name: trimmedName,
            symbolName: entry.symbolName || 'book.closed.fill',
            colorName: entry.colorName || 'blue',
            sortOrder: targetProfile.subjects.length,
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
      profileId: resultProfileId,
      profileName: resultProfileName,
      createdProfile,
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

  // --- Full Backup Export / Import (all folders, profiles & settings) ---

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
      'profiles' in payload ||
      'profileFolders' in payload ||
      'subjects' in payload ||
      'quickGrades' in payload ||
      'presets' in payload;
    if (!hasRecognizedKeys) {
      throw new Error('В файле не найдены данные калькулятора.');
    }

    const restored = sanitizeState(payload);
    this._commit((s) => {
      s.version = BACKUP_VERSION;
      s.roundingThreshold = restored.roundingThreshold;
      s.customWeights = restored.customWeights;
      s.quickGrades = restored.quickGrades;
      s.presets = restored.presets;
      s.profileFolders = restored.profileFolders;
      s.profiles = restored.profiles;
      s.activeProfileId = restored.activeProfileId;
    });

    const totalSubjectsCount = restored.profiles.reduce((acc, p) => acc + p.subjects.length, 0);
    return {
      profilesCount: restored.profiles.length,
      foldersCount: restored.profileFolders.length,
      subjectsCount: totalSubjectsCount,
      quickGradesCount: restored.quickGrades.length,
    };
  }
}
