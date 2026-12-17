import {
  SUBJECT_CATALOG,
  formatAverage,
  formatThreshold,
  formatWeight,
  parseWeight,
  normalizedWeight,
  clampedThreshold,
  requiredAverage,
  pluralizedCountLabel,
} from './engine.js';
import { AppStore } from './store.js';
import { parseJournalXlsx } from './xlsx.js';
import {
  renderNavBar,
  renderTabBar,
  renderCalculatorContent,
  renderKeyboard,
  renderSubjectsTab,
  renderConfirmDialog,
} from './ui.js';
import {
  renderThresholdSheet,
  renderCustomWeightSheet,
  renderGradeEditSheet,
  renderPresetManagerSheet,
  renderPresetEditorSheet,
  renderSubjectEditorSheet,
  renderSaveToSubjectSheet,
  renderSettingsSheet,
  renderXlsxImportSheet,
} from './sheets.js';

const store = new AppStore();

const navBarEl = document.getElementById('nav-bar');
const mainScrollEl = document.getElementById('main-scroll');
const keyboardDockEl = document.getElementById('keyboard-dock');
const tabBarEl = document.getElementById('tab-bar');
const toastContainerEl = document.getElementById('toast-container');
const sheetRootEl = document.getElementById('sheet-root');
const confirmRootEl = document.getElementById('confirm-root');
const backupFileInput = document.getElementById('backup-file-input');
const xlsxFileInput = document.getElementById('xlsx-file-input');

const uiState = {
  tab: 'calculator', // 'calculator' | 'subjects'
  activeSubjectId: null,
  subjectsEditMode: false,
  activeWeight: 1.0,
  activeLabel: null,
  selectedTargetGrade: null,
  sheetStack: [], // array of { type, draft }
  confirmDialog: null, // { title, confirmLabel, destructive, onConfirm }
};

let toastTimer = null;
let backspaceLongPressTimer = null;
let backspaceLongPressTriggered = false;
let suppressNextSheetRerender = false;

function isStandaloneMode() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

function showToast(message) {
  toastContainerEl.innerHTML = `<div class="toast">${escapeToast(message)}</div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastContainerEl.innerHTML = '';
  }, 2400);
}

function escapeToast(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function showConfirm({ title, confirmLabel, destructive = true, onConfirm }) {
  uiState.confirmDialog = { title, confirmLabel, destructive, onConfirm };
  renderConfirm();
}

function closeConfirm() {
  uiState.confirmDialog = null;
  renderConfirm();
}

function pushSheet(type, draft = {}) {
  uiState.sheetStack.push({ type, draft });
  renderSheets(true);
}

function popSheet() {
  uiState.sheetStack.pop();
  renderSheets(false);
}

function currentSheet() {
  return uiState.sheetStack[uiState.sheetStack.length - 1] ?? null;
}

function isCalculatorVisible() {
  return uiState.tab === 'calculator' || (uiState.tab === 'subjects' && uiState.activeSubjectId !== null);
}

function activeGrades() {
  if (uiState.tab === 'subjects' && uiState.activeSubjectId !== null) {
    return store.getSubject(uiState.activeSubjectId)?.grades ?? [];
  }
  return store.state.quickGrades;
}

function addGradeToCurrent(value, weight, label) {
  if (uiState.tab === 'subjects' && uiState.activeSubjectId !== null) {
    store.addSubjectGrade(uiState.activeSubjectId, value, weight, label);
  } else {
    store.addQuickGrade(value, weight, label);
  }
}

function updateGradeInCurrent(updated) {
  if (uiState.tab === 'subjects' && uiState.activeSubjectId !== null) {
    store.updateSubjectGrade(uiState.activeSubjectId, updated);
  } else {
    store.updateQuickGrade(updated);
  }
}

function deleteGradeInCurrent(gradeId) {
  if (uiState.tab === 'subjects' && uiState.activeSubjectId !== null) {
    store.deleteSubjectGrade(uiState.activeSubjectId, gradeId);
  } else {
    store.deleteQuickGrade(gradeId);
  }
}

function deleteLastInCurrent() {
  if (uiState.tab === 'subjects' && uiState.activeSubjectId !== null) {
    store.deleteLastSubjectGrade(uiState.activeSubjectId);
  } else {
    store.deleteLastQuickGrade();
  }
}

function clearAllInCurrent(skipConfirm = false) {
  const grades = activeGrades();
  if (grades.length === 0) return;

  const doClear = () => {
    if (uiState.tab === 'subjects' && uiState.activeSubjectId !== null) {
      store.clearSubjectGrades(uiState.activeSubjectId);
    } else {
      store.clearQuickGrades();
    }
  };

  if (!skipConfirm && grades.length >= 4) {
    showConfirm({
      title: 'Очистить все оценки?',
      confirmLabel: `Очистить (${grades.length})`,
      destructive: true,
      onConfirm: doClear,
    });
  } else {
    doClear();
  }
}

function renderApp() {
  const state = store.state;
  const activeSubject =
    uiState.activeSubjectId !== null ? store.getSubject(uiState.activeSubjectId) : null;

  if (uiState.activeSubjectId !== null && !activeSubject) {
    uiState.activeSubjectId = null;
  }
  if (state.subjects.length === 0) {
    uiState.subjectsEditMode = false;
  }

  // Preserve horizontal scroll offsets in keyboard strips
  const prevWeightsScroll = document.getElementById('weights-scroll')?.scrollLeft ?? 0;
  const prevPresetsScroll = document.getElementById('presets-scroll')?.scrollLeft ?? 0;

  // Nav Bar
  navBarEl.innerHTML = renderNavBar({
    tab: uiState.tab,
    activeSubject,
    hasQuickGrades: state.quickGrades.length > 0,
    subjectsEditMode: uiState.subjectsEditMode,
    hasSubjects: state.subjects.length > 0,
  });

  // Main Content
  if (isCalculatorVisible()) {
    const grades = activeGrades();
    mainScrollEl.innerHTML = renderCalculatorContent({
      grades,
      threshold: state.roundingThreshold,
      activeWeight: uiState.activeWeight,
      selectedTargetGrade: uiState.selectedTargetGrade,
      absences: activeSubject ? activeSubject.absences || 0 : null,
    });

    keyboardDockEl.classList.remove('hidden');
    keyboardDockEl.classList.toggle('with-safe-bottom', activeSubject !== null);
    keyboardDockEl.innerHTML = renderKeyboard({
      availableWeights: store.getAllAvailableWeights(),
      presets: state.presets,
      activeWeight: uiState.activeWeight,
      activeLabel: uiState.activeLabel,
      canDelete: grades.length > 0,
    });

    const newWeightsScroll = document.getElementById('weights-scroll');
    const newPresetsScroll = document.getElementById('presets-scroll');
    if (newWeightsScroll) newWeightsScroll.scrollLeft = prevWeightsScroll;
    if (newPresetsScroll) newPresetsScroll.scrollLeft = prevPresetsScroll;
    bindBackspaceLongPress();
  } else {
    mainScrollEl.innerHTML = renderSubjectsTab({
      subjects: state.subjects,
      threshold: state.roundingThreshold,
      editMode: uiState.subjectsEditMode,
    });
    keyboardDockEl.classList.add('hidden');
    keyboardDockEl.innerHTML = '';
  }

  // Tab Bar (hidden when inside subject detail, just like iOS navigation push)
  if (activeSubject !== null) {
    tabBarEl.classList.add('hidden');
  } else {
    tabBarEl.classList.remove('hidden');
    tabBarEl.innerHTML = renderTabBar(uiState.tab);
  }

  // Re-render open sheet if data changed underneath (without stealing text input or slider drag)
  if (uiState.sheetStack.length > 0 && !suppressNextSheetRerender) {
    const activeEl = document.activeElement;
    const isTypingInSheet =
      activeEl &&
      sheetRootEl.contains(activeEl) &&
      (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA');
    if (!isTypingInSheet) {
      renderSheets(false);
    }
  }
  suppressNextSheetRerender = false;
}

function renderSheets(autoFocus = false) {
  const top = currentSheet();
  if (!top) {
    sheetRootEl.innerHTML = '';
    return;
  }

  const state = store.state;
  let html = '';

  switch (top.type) {
    case 'threshold':
      html = renderThresholdSheet(state.roundingThreshold);
      break;
    case 'customWeight':
      html = renderCustomWeightSheet(top.draft);
      break;
    case 'gradeEdit':
      html = renderGradeEditSheet(top.draft, store.getAllAvailableWeights());
      break;
    case 'presetManager':
      html = renderPresetManagerSheet(state.presets);
      break;
    case 'presetEditor':
      html = renderPresetEditorSheet(top.draft, store.getAllAvailableWeights());
      break;
    case 'subjectEditor':
      html = renderSubjectEditorSheet(top.draft);
      break;
    case 'saveToSubject':
      html = renderSaveToSubjectSheet(top.draft, state.subjects);
      break;
    case 'settings':
      html = renderSettingsSheet({
        threshold: state.roundingThreshold,
        customWeights: state.customWeights,
        isStandalone: isStandaloneMode(),
      });
      break;
    case 'xlsxImport':
      html = renderXlsxImportSheet(top.draft, state.subjects, state.roundingThreshold);
      break;
  }

  sheetRootEl.innerHTML = html;

  if (autoFocus) {
    const focusMap = {
      customWeight: '#custom-weight-input',
      subjectEditor: !top.draft.subjectId ? '#subject-name-input' : null,
    };
    const sel = focusMap[top.type];
    if (sel) {
      requestAnimationFrame(() => {
        const input = sheetRootEl.querySelector(sel);
        if (input) input.focus();
      });
    }
  }
}

function renderConfirm() {
  if (!uiState.confirmDialog) {
    confirmRootEl.innerHTML = '';
    return;
  }
  confirmRootEl.innerHTML = renderConfirmDialog(uiState.confirmDialog);
}

// --- Backspace Long Press ---
function bindBackspaceLongPress() {
  const btn = document.getElementById('backspace-btn');
  if (!btn || btn.disabled) return;

  const startPress = () => {
    backspaceLongPressTriggered = false;
    clearTimeout(backspaceLongPressTimer);
    backspaceLongPressTimer = setTimeout(() => {
      backspaceLongPressTriggered = true;
      clearAllInCurrent(false);
    }, 600);
  };

  const cancelPress = () => {
    clearTimeout(backspaceLongPressTimer);
  };

  btn.addEventListener('pointerdown', startPress);
  btn.addEventListener('pointerup', cancelPress);
  btn.addEventListener('pointerleave', cancelPress);
  btn.addEventListener('pointercancel', cancelPress);
}

// --- Delegated Click Events for Main App ---
document.getElementById('app').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.disabled) return;

  const action = btn.dataset.action;

  switch (action) {
    case 'switch-tab': {
      const nextTab = btn.dataset.tab;
      if (nextTab === 'calculator' || nextTab === 'subjects') {
        uiState.tab = nextTab;
        if (nextTab === 'calculator') {
          uiState.activeSubjectId = null;
        }
        uiState.selectedTargetGrade = null;
        mainScrollEl.scrollTop = 0;
        renderApp();
      }
      break;
    }

    case 'open-settings':
      pushSheet('settings');
      break;

    case 'open-threshold':
      pushSheet('threshold');
      break;

    case 'open-custom-weight':
      pushSheet('customWeight', {
        inputText: '',
        saveToList: true,
        hideSaveToggle: false,
        onConfirm: (weight, save) => {
          uiState.activeWeight = save ? store.addCustomWeight(weight) : normalizedWeight(weight);
          uiState.activeLabel = null;
          renderApp();
        },
      });
      break;

    case 'open-preset-manager':
      pushSheet('presetManager');
      break;

    case 'open-save-to-subject':
      pushSheet('saveToSubject', { mode: 'append' });
      break;

    case 'select-weight': {
      const w = Number(btn.dataset.weight);
      if (Number.isFinite(w)) {
        uiState.activeWeight = w;
        uiState.activeLabel = null;
        renderApp();
      }
      break;
    }

    case 'tap-preset': {
      const preset = store.state.presets.find((p) => p.id === btn.dataset.presetId);
      if (!preset) return;
      if (preset.kind === 'quickGrade') {
        addGradeToCurrent(preset.gradeValue ?? 5, preset.weight, preset.title);
      } else {
        const isSelected =
          uiState.activeLabel === preset.title && Math.abs(uiState.activeWeight - preset.weight) < 1e-4;
        if (isSelected) {
          uiState.activeLabel = null;
        } else {
          uiState.activeWeight = preset.weight;
          uiState.activeLabel = preset.title;
        }
        renderApp();
      }
      break;
    }

    case 'add-grade': {
      const grade = Number(btn.dataset.grade);
      if (grade >= 2 && grade <= 5) {
        addGradeToCurrent(grade, uiState.activeWeight, uiState.activeLabel);
      }
      break;
    }

    case 'backspace':
      if (backspaceLongPressTriggered) {
        backspaceLongPressTriggered = false;
        return;
      }
      deleteLastInCurrent();
      break;

    case 'clear-grades':
      clearAllInCurrent(false);
      break;

    case 'select-target': {
      const g = Number(btn.dataset.grade);
      if (g >= 3 && g <= 5) {
        uiState.selectedTargetGrade = g;
        renderApp();
      }
      break;
    }

    case 'edit-grade': {
      const gradeId = btn.dataset.gradeId;
      const item = activeGrades().find((g) => g.id === gradeId);
      if (!item) return;
      pushSheet('gradeEdit', {
        id: item.id,
        value: item.value,
        weightText: formatWeight(item.weight),
        label: item.label ?? '',
        createdAt: item.createdAt,
      });
      break;
    }

    // Subjects actions
    case 'open-xlsx-import':
      xlsxFileInput.value = '';
      xlsxFileInput.click();
      break;

    case 'adjust-absences': {
      const delta = Number(btn.dataset.delta);
      if (uiState.activeSubjectId && Number.isFinite(delta)) {
        store.adjustSubjectAbsences(uiState.activeSubjectId, delta);
      }
      break;
    }

    case 'add-subject':
      pushSheet('subjectEditor', {
        subjectId: null,
        name: '',
        symbolName: 'book.closed.fill',
        colorName: 'blue',
        initialGrades: [],
      });
      break;

    case 'toggle-subjects-edit':
      uiState.subjectsEditMode = !uiState.subjectsEditMode;
      renderApp();
      break;

    case 'open-subject': {
      const id = btn.dataset.subjectId;
      if (store.getSubject(id)) {
        uiState.activeSubjectId = id;
        uiState.selectedTargetGrade = null;
        mainScrollEl.scrollTop = 0;
        renderApp();
      }
      break;
    }

    case 'back-to-subjects':
      uiState.activeSubjectId = null;
      uiState.selectedTargetGrade = null;
      mainScrollEl.scrollTop = 0;
      renderApp();
      break;

    case 'edit-active-subject': {
      const subj = store.getSubject(uiState.activeSubjectId);
      if (!subj) return;
      pushSheet('subjectEditor', {
        subjectId: subj.id,
        name: subj.name,
        symbolName: subj.symbolName,
        colorName: subj.colorName,
        initialGrades: [],
      });
      break;
    }

    case 'edit-subject': {
      const subj = store.getSubject(btn.dataset.subjectId);
      if (!subj) return;
      pushSheet('subjectEditor', {
        subjectId: subj.id,
        name: subj.name,
        symbolName: subj.symbolName,
        colorName: subj.colorName,
        initialGrades: [],
      });
      break;
    }

    case 'move-subject-up':
      store.moveSubject(btn.dataset.subjectId, -1);
      break;

    case 'move-subject-down':
      store.moveSubject(btn.dataset.subjectId, 1);
      break;

    case 'delete-subject': {
      const subj = store.getSubject(btn.dataset.subjectId);
      if (!subj) return;
      showConfirm({
        title: `Удалить предмет «${subj.name}» и все его оценки?`,
        confirmLabel: 'Удалить предмет',
        destructive: true,
        onConfirm: () => {
          store.deleteSubject(subj.id);
        },
      });
      break;
    }
  }
});

// --- Sheet Click & Input Handling ---
sheetRootEl.addEventListener('click', (e) => {
  // Click outside sheet panel closes it
  if (e.target.hasAttribute('data-sheet-backdrop')) {
    popSheet();
    return;
  }

  const btn = e.target.closest('[data-sheet-action]');
  if (!btn || btn.disabled) return;

  const action = btn.dataset.sheetAction;
  const top = currentSheet();
  if (!top) return;

  switch (action) {
    case 'close':
      popSheet();
      break;

    // Threshold
    case 'set-threshold':
      store.setRoundingThreshold(Number(btn.dataset.value));
      renderSheets(false);
      break;

    case 'step-threshold': {
      const delta = Number(btn.dataset.delta);
      store.setRoundingThreshold(clampedThreshold(store.state.roundingThreshold + delta));
      renderSheets(false);
      break;
    }

    // Custom Weight
    case 'submit-custom-weight': {
      const parsed = parseWeight(top.draft.inputText);
      if (parsed === null) return;
      const save = top.draft.hideSaveToggle ? true : top.draft.saveToList;
      const cb = top.draft.onConfirm;
      popSheet();
      if (cb) cb(parsed, save);
      break;
    }

    // Grade Edit
    case 'grade-edit-value':
      top.draft.value = Number(btn.dataset.grade);
      renderSheets(false);
      break;

    case 'grade-edit-weight':
      top.draft.weightText = formatWeight(Number(btn.dataset.weight));
      renderSheets(false);
      break;

    case 'submit-grade-edit': {
      const w = parseWeight(top.draft.weightText);
      if (w === null) return;
      updateGradeInCurrent({
        id: top.draft.id,
        value: top.draft.value,
        weight: w,
        label: top.draft.label.trim() || null,
        createdAt: top.draft.createdAt,
      });
      popSheet();
      break;
    }

    case 'delete-grade-edit':
      deleteGradeInCurrent(top.draft.id);
      popSheet();
      break;

    // Preset Manager
    case 'add-preset':
      pushSheet('presetEditor', {
        presetId: null,
        kind: 'weightProfile',
        title: '',
        gradeValue: 5,
        weightText: '2',
        symbolName: 'doc.text.magnifyingglass',
      });
      break;

    case 'edit-preset': {
      const preset = store.state.presets.find((p) => p.id === btn.dataset.presetId);
      if (!preset) return;
      pushSheet('presetEditor', {
        presetId: preset.id,
        kind: preset.kind,
        title: preset.title,
        gradeValue: preset.gradeValue ?? 5,
        weightText: formatWeight(preset.weight),
        symbolName: preset.symbolName,
      });
      break;
    }

    case 'move-preset-up':
      store.movePreset(btn.dataset.presetId, -1);
      renderSheets(false);
      break;

    case 'move-preset-down':
      store.movePreset(btn.dataset.presetId, 1);
      renderSheets(false);
      break;

    case 'delete-preset':
      store.deletePreset(btn.dataset.presetId);
      renderSheets(false);
      break;

    case 'reset-presets':
      showConfirm({
        title: 'Заменить текущие пресеты на стандартные?',
        confirmLabel: 'Восстановить',
        destructive: true,
        onConfirm: () => {
          store.resetPresetsToDefaults();
          renderSheets(false);
        },
      });
      break;

    // Preset Editor
    case 'preset-edit-kind':
      top.draft.kind = btn.dataset.kind;
      renderSheets(false);
      break;

    case 'preset-edit-grade':
      top.draft.gradeValue = Number(btn.dataset.grade);
      renderSheets(false);
      break;

    case 'preset-edit-weight':
      top.draft.weightText = formatWeight(Number(btn.dataset.weight));
      renderSheets(false);
      break;

    case 'preset-edit-symbol':
      top.draft.symbolName = btn.dataset.symbol;
      renderSheets(false);
      break;

    case 'submit-preset-edit': {
      const parsed = parseWeight(top.draft.weightText);
      if (parsed === null) return;
      const trimmedTitle = top.draft.title.trim();
      const effectiveTitle =
        trimmedTitle ||
        (top.draft.kind === 'quickGrade' ? `${top.draft.gradeValue} ×${formatWeight(parsed)}` : '');
      if (!effectiveTitle) return;

      const payload = {
        title: effectiveTitle,
        kind: top.draft.kind,
        gradeValue: top.draft.kind === 'quickGrade' ? top.draft.gradeValue : null,
        weight: parsed,
        symbolName: top.draft.symbolName,
      };
      if (top.draft.presetId) {
        store.updatePreset(top.draft.presetId, payload);
      } else {
        store.addPreset(payload);
      }
      popSheet();
      break;
    }

    // Subject Editor
    case 'subject-pick-template': {
      const tpl = SUBJECT_CATALOG.find((t) => t.name === btn.dataset.templateName);
      if (!tpl) return;
      top.draft.name = tpl.name;
      top.draft.symbolName = tpl.symbolName;
      top.draft.colorName = tpl.colorName;
      renderSheets(false);
      break;
    }

    case 'subject-pick-color':
      top.draft.colorName = btn.dataset.color;
      renderSheets(false);
      break;

    case 'subject-pick-symbol':
      top.draft.symbolName = btn.dataset.symbol;
      renderSheets(false);
      break;

    case 'submit-subject-edit': {
      const trimmed = top.draft.name.trim();
      if (!trimmed) return;
      if (top.draft.subjectId) {
        store.updateSubject(top.draft.subjectId, {
          name: trimmed,
          symbolName: top.draft.symbolName,
          colorName: top.draft.colorName,
        });
        popSheet();
      } else {
        const onCreated = top.draft.onCreated;
        store.addSubject({
          name: trimmed,
          symbolName: top.draft.symbolName,
          colorName: top.draft.colorName,
          initialGrades: top.draft.initialGrades ?? [],
        });
        popSheet();
        if (onCreated) onCreated(trimmed);
      }
      break;
    }

    // Save To Subject
    case 'save-mode':
      top.draft.mode = btn.dataset.mode;
      renderSheets(false);
      break;

    case 'save-to-new-subject':
      pushSheet('subjectEditor', {
        subjectId: null,
        name: '',
        symbolName: 'book.closed.fill',
        colorName: 'blue',
        initialGrades: [...store.state.quickGrades],
        onCreated: (createdName) => {
          // Close the underlying saveToSubject sheet too
          if (currentSheet()?.type === 'saveToSubject') {
            popSheet();
          }
          showToast(`Сохранено в «${createdName}»`);
        },
      });
      break;

    case 'save-to-existing-subject': {
      const subj = store.getSubject(btn.dataset.subjectId);
      if (!subj) return;
      store.saveGradesToSubject(subj.id, store.state.quickGrades, top.draft.mode);
      popSheet();
      showToast(`Сохранено в «${subj.name}»`);
      break;
    }

    // Settings
    case 'settings-open-threshold':
      pushSheet('threshold');
      break;

    case 'settings-add-weight':
      pushSheet('customWeight', {
        inputText: '',
        saveToList: true,
        hideSaveToggle: true,
        onConfirm: (weight) => {
          store.addCustomWeight(weight);
          renderSheets(false);
        },
      });
      break;

    case 'remove-custom-weight':
      store.removeCustomWeight(Number(btn.dataset.weight));
      renderSheets(false);
      break;

    case 'settings-open-presets':
      pushSheet('presetManager');
      break;

    case 'settings-open-xlsx-import':
      xlsxFileInput.value = '';
      xlsxFileInput.click();
      break;

    case 'export-backup':
      exportBackupFile();
      break;

    case 'import-backup':
      backupFileInput.value = '';
      backupFileInput.click();
      break;

    // XLSX Import Preview Sheet
    case 'xlsx-set-mode':
      top.draft.mode = btn.dataset.mode === 'append' ? 'append' : 'replace';
      renderSheets(false);
      break;

    case 'xlsx-toggle-item': {
      const idx = Number(btn.dataset.index);
      if (top.draft.items[idx]) {
        top.draft.items[idx].selected = !top.draft.items[idx].selected;
        renderSheets(false);
      }
      break;
    }

    case 'xlsx-toggle-all': {
      const allSelected = top.draft.items.every((item) => item.selected);
      for (const item of top.draft.items) {
        item.selected = !allSelected;
      }
      renderSheets(false);
      break;
    }

    case 'xlsx-confirm-import': {
      const chosen = top.draft.items.filter((item) => item.selected);
      if (chosen.length === 0) return;
      const result = store.importJournalSubjects(chosen, top.draft.mode);
      // Close import sheet (and settings if opened from settings)
      uiState.sheetStack = [];
      uiState.tab = 'subjects';
      uiState.activeSubjectId = null;
      renderSheets(false);
      renderApp();
      const subjLabel = pluralizedCountLabel(result.totalTouchedSubjects, 'предмет', 'предмета', 'предметов');
      const gradesLabel = pluralizedCountLabel(result.totalGrades, 'оценка', 'оценки', 'оценок');
      const absPart = result.totalAbsences > 0 ? `, Н: ${result.totalAbsences}` : '';
      showToast(`Импортировано: ${subjLabel} (${gradesLabel}${absPart})`);
      break;
    }
  }
});

sheetRootEl.addEventListener('input', (e) => {
  const top = currentSheet();
  if (!top) return;
  const target = e.target;

  if (target.id === 'threshold-slider') {
    const nextVal = clampedThreshold(Number(target.value));
    suppressNextSheetRerender = true;
    store.setRoundingThreshold(nextVal);
    updateThresholdSheetLive(nextVal);
    return;
  }

  if (target.id === 'custom-weight-input') {
    top.draft.inputText = target.value;
    const btn = document.getElementById('custom-weight-submit');
    if (btn) btn.disabled = parseWeight(target.value) === null;
    return;
  }

  if (target.id === 'custom-weight-save') {
    top.draft.saveToList = target.checked;
    return;
  }

  if (target.id === 'grade-edit-weight-input') {
    top.draft.weightText = target.value;
    const btn = document.getElementById('grade-edit-save');
    if (btn) btn.disabled = parseWeight(target.value) === null;
    return;
  }

  if (target.id === 'grade-edit-label-input') {
    top.draft.label = target.value;
    return;
  }

  if (target.id === 'preset-title-input') {
    top.draft.title = target.value;
    updatePresetSaveState(top.draft);
    return;
  }

  if (target.id === 'preset-weight-input') {
    top.draft.weightText = target.value;
    updatePresetSaveState(top.draft);
    return;
  }

  if (target.id === 'subject-name-input') {
    top.draft.name = target.value;
    const btn = document.getElementById('subject-save-btn');
    if (btn) btn.disabled = target.value.trim().length === 0;
  }
});

function updateThresholdSheetLive(threshold) {
  const display = document.getElementById('threshold-display');
  if (display) display.textContent = formatThreshold(threshold);

  sheetRootEl.querySelectorAll('[data-sheet-action="set-threshold"]').forEach((btn) => {
    const val = Number(btn.dataset.value);
    btn.classList.toggle('active', Math.abs(threshold - val) < 1e-4);
  });

  for (const grade of [5, 4, 3]) {
    const el = sheetRootEl.querySelector(`[data-boundary-grade="${grade}"]`);
    if (el) el.textContent = `от ${formatAverage(requiredAverage(grade, threshold))}`;
  }
  const el2 = sheetRootEl.querySelector('[data-boundary-grade="2"]');
  if (el2) el2.textContent = `ниже ${formatAverage(requiredAverage(3, threshold))}`;
}

function updatePresetSaveState(draft) {
  const parsed = parseWeight(draft.weightText);
  const trimmed = draft.title.trim();
  const effectiveTitle =
    trimmed || (draft.kind === 'quickGrade' && parsed !== null ? `${draft.gradeValue} ×${formatWeight(parsed)}` : '');
  const btn = document.getElementById('preset-save-btn');
  if (btn) btn.disabled = parsed === null || effectiveTitle.length === 0;
}

// --- Confirm Dialog Handling ---
confirmRootEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  if (btn.dataset.action === 'confirm-cancel' && e.target !== btn && !btn.classList.contains('confirm-btn')) {
    return;
  }
  const action = btn.dataset.action;
  if (action === 'confirm-accept') {
    const cb = uiState.confirmDialog?.onConfirm;
    closeConfirm();
    if (cb) cb();
  } else if (action === 'confirm-cancel') {
    closeConfirm();
  }
});

// --- Backup Export / Import ---
function exportBackupFile() {
  const json = store.exportBackupJson();
  const dateStr = new Date().toISOString().slice(0, 10);
  const filename = `avg-calculator-backup-${dateStr}.json`;
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast('Резервная копия сохранена');
}

backupFileInput.addEventListener('change', () => {
  const file = backupFileInput.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const report = store.importBackupJson(String(reader.result ?? ''));
      showToast(`Восстановлено (предметов: ${report.subjectsCount})`);
      renderSheets(false);
    } catch (err) {
      showToast(err.message || 'Не удалось прочитать файл');
    }
  };
  reader.onerror = () => {
    showToast('Ошибка чтения файла');
  };
  reader.readAsText(file);
});

// --- XLSX File Import ---
xlsxFileInput.addEventListener('change', async () => {
  const file = xlsxFileInput.files?.[0];
  if (!file) return;
  try {
    const buffer = await file.arrayBuffer();
    const parsed = await parseJournalXlsx(buffer);
    pushSheet('xlsxImport', {
      fileName: file.name,
      title: parsed.title,
      mode: 'replace',
      items: parsed.subjects.map((subj) => ({
        ...subj,
        selected: true,
      })),
    });
  } catch (err) {
    showToast(err?.message || 'Не удалось прочитать .xlsx файл');
  }
});

// --- Desktop Keyboard Shortcuts ---
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (uiState.confirmDialog) {
      closeConfirm();
    } else if (uiState.sheetStack.length > 0) {
      popSheet();
    }
    return;
  }

  // Enter submits simple input sheets
  if (e.key === 'Enter' && uiState.sheetStack.length > 0) {
    const top = currentSheet();
    if (top?.type === 'customWeight') {
      const submitBtn = document.getElementById('custom-weight-submit');
      if (submitBtn && !submitBtn.disabled) submitBtn.click();
    }
    return;
  }

  if (uiState.sheetStack.length > 0 || uiState.confirmDialog || !isCalculatorVisible()) {
    return;
  }
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;

  if (['2', '3', '4', '5'].includes(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
    addGradeToCurrent(Number(e.key), uiState.activeWeight, uiState.activeLabel);
  } else if (e.key === 'Backspace' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    deleteLastInCurrent();
  }
});

// --- Subscribe & Boot ---
store.subscribe(() => {
  renderApp();
});

renderApp();
store.hydrateFromIndexedDB();

// --- Service Worker Registration (Offline Support) ---
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
      // Service worker registration requires HTTPS or localhost.
    });
  });
}
