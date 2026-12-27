import {
  COMMON_THRESHOLDS,
  MIN_THRESHOLD,
  MAX_THRESHOLD,
  STANDARD_WEIGHTS,
  SUBJECT_COLORS,
  SUBJECT_CATALOG,
  AVAILABLE_SUBJECT_SYMBOLS,
  PRESET_SYMBOLS,
  gradeColor,
  subjectColor,
  summarize,
  overallSummary,
  requiredAverage,
  formatAverage,
  formatThreshold,
  formatWeight,
  parseWeight,
  pluralizedCountLabel,
} from './engine.js';
import { iconSvg } from './icons.js';
import { escapeHtml, hexToRgba } from './ui.js';

function sheetShell({ title, leftBtn = '', rightBtn = '', body, sheetId }) {
  return `
    <div class="sheet-backdrop" data-sheet-backdrop="${sheetId}">
      <div class="sheet-panel" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="sheet-grabber"></div>
        <div class="sheet-header">
          <div class="sheet-header-left">${leftBtn}</div>
          <h2 class="sheet-title">${escapeHtml(title)}</h2>
          <div class="sheet-header-right">${rightBtn}</div>
        </div>
        <div class="sheet-body">
          ${body}
        </div>
      </div>
    </div>
  `;
}

// 1. Threshold Editor Sheet
export function renderThresholdSheet(threshold) {
  const quickBtns = COMMON_THRESHOLDS.map((val) => {
    const active = Math.abs(threshold - val) < 1e-4;
    return `
      <button class="quick-chip-btn mono ${active ? 'active' : ''}" data-sheet-action="set-threshold" data-value="${val}">
        ${formatThreshold(val)}
      </button>
    `;
  }).join('');

  const boundariesHtml = [5, 4, 3]
    .map((grade) => {
      const boundary = requiredAverage(grade, threshold);
      return `
        <div class="form-row">
          <div class="form-row-left">
            <span class="boundary-badge" style="background-color: ${gradeColor(grade)}">${grade}</span>
            <span>Оценка «${grade}»</span>
          </div>
          <div class="form-row-right mono" data-boundary-grade="${grade}">от ${formatAverage(boundary)}</div>
        </div>
      `;
    })
    .join('');

  const boundary3 = requiredAverage(3, threshold);

  return sheetShell({
    sheetId: 'threshold',
    title: 'Порог оценки',
    rightBtn: `<button class="sheet-action-btn bold" data-sheet-action="close">Готово</button>`,
    body: `
      <div class="form-section">
        <div class="form-group form-block">
          <div class="threshold-hero">
            <span style="font-weight: 600;">Порог округления</span>
            <span class="threshold-hero-val mono" id="threshold-display">${formatThreshold(threshold)}</span>
          </div>
          <input
            type="range"
            class="ios-slider"
            id="threshold-slider"
            min="${MIN_THRESHOLD}"
            max="${MAX_THRESHOLD}"
            step="0.01"
            value="${formatThreshold(threshold)}"
            aria-label="Порог округления"
          >
          <div class="stepper-row">
            <span style="font-size: 14px; color: var(--text-secondary);">Точная настройка (±0.01)</span>
            <div class="stepper-controls">
              <button class="stepper-btn" data-sheet-action="step-threshold" data-delta="-0.01" aria-label="Уменьшить на 0.01">
                ${iconSvg('minus')}
              </button>
              <button class="stepper-btn" data-sheet-action="step-threshold" data-delta="0.01" aria-label="Увеличить на 0.01">
                ${iconSvg('plus')}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Быстрый выбор</div>
        <div class="form-group form-block">
          <div class="quick-grid-3">${quickBtns}</div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Границы итоговых оценок</div>
        <div class="form-group">
          ${boundariesHtml}
          <div class="form-row">
            <div class="form-row-left">
              <span class="boundary-badge" style="background-color: ${gradeColor(2)}">2</span>
              <span>Оценка «2»</span>
            </div>
            <div class="form-row-right mono" data-boundary-grade="2">ниже ${formatAverage(boundary3)}</div>
          </div>
        </div>
      </div>
    `,
  });
}

// 2. Custom Weight Sheet
export function renderCustomWeightSheet(draft) {
  const valid = parseWeight(draft.inputText) !== null;
  return sheetShell({
    sheetId: 'customWeight',
    title: 'Свой коэффициент',
    leftBtn: `<button class="sheet-action-btn" data-sheet-action="close">Отмена</button>`,
    rightBtn: `<button class="sheet-action-btn bold" id="custom-weight-submit" data-sheet-action="submit-custom-weight" ${
      valid ? '' : 'disabled'
    }>Применить</button>`,
    body: `
      <div class="form-section">
        <div class="form-group">
          <div class="form-row">
            <span style="font-size: 20px; font-weight: 700; color: var(--text-secondary);">×</span>
            <input
              type="text"
              inputmode="decimal"
              class="form-input mono"
              id="custom-weight-input"
              placeholder="Например, 1.25 или 2.5"
              value="${escapeHtml(draft.inputText)}"
              autocomplete="off"
            >
          </div>
          ${
            draft.hideSaveToggle
              ? ''
              : `
                <div class="form-row">
                  <span>Сохранить в списке коэффициентов</span>
                  <label class="ios-switch">
                    <input type="checkbox" id="custom-weight-save" ${draft.saveToList ? 'checked' : ''}>
                    <span class="ios-switch-slider"></span>
                  </label>
                </div>
              `
          }
        </div>
        <div class="form-section-footer">
          Допустимые значения от 0.1 до 20. Можно вводить точку или запятую.
        </div>
      </div>
    `,
  });
}

// 3. Grade Edit Sheet
export function renderGradeEditSheet(draft, availableWeights) {
  const parsed = parseWeight(draft.weightText);
  const gradeBtns = [2, 3, 4, 5]
    .map((g) => {
      const selected = draft.value === g;
      const color = gradeColor(g);
      const bg = selected ? color : hexToRgba(color, 0.14);
      const fg = selected ? '#FFFFFF' : color;
      return `
        <button
          class="grade-picker-btn mono"
          style="background-color: ${bg}; color: ${fg};"
          data-sheet-action="grade-edit-value"
          data-grade="${g}"
        >${g}</button>
      `;
    })
    .join('');

  const weightChips = availableWeights
    .map((w) => {
      const selected = parsed !== null && Math.abs(parsed - w) < 1e-4;
      return `
        <button
          class="weight-pill mono ${selected ? 'selected' : ''}"
          data-sheet-action="grade-edit-weight"
          data-weight="${w}"
        >×${formatWeight(w)}</button>
      `;
    })
    .join('');

  return sheetShell({
    sheetId: 'gradeEdit',
    title: 'Изменить оценку',
    leftBtn: `<button class="sheet-action-btn" data-sheet-action="close">Отмена</button>`,
    rightBtn: `<button class="sheet-action-btn bold" id="grade-edit-save" data-sheet-action="submit-grade-edit" ${
      parsed !== null ? '' : 'disabled'
    }>Сохранить</button>`,
    body: `
      <div class="form-section">
        <div class="form-section-title">Оценка</div>
        <div class="form-group form-block">
          <div class="grade-picker-grid">${gradeBtns}</div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Коэффициент</div>
        <div class="form-group">
          <div class="form-block" style="padding-bottom: 10px;">
            <div class="kb-scroll">${weightChips}</div>
          </div>
          <div class="form-row">
            <span>Точный вес</span>
            <input
              type="text"
              inputmode="decimal"
              class="form-input form-input-right mono"
              id="grade-edit-weight-input"
              value="${escapeHtml(draft.weightText)}"
              placeholder="1"
              autocomplete="off"
            >
          </div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Подпись (необязательно)</div>
        <div class="form-group">
          <div class="form-row">
            <input
              type="text"
              class="form-input"
              id="grade-edit-label-input"
              value="${escapeHtml(draft.label)}"
              placeholder="Например, Контрольная"
              autocomplete="off"
            >
          </div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-group">
          <button class="danger-row-btn" data-sheet-action="delete-grade-edit">
            ${iconSvg('trash')}
            <span>Удалить оценку</span>
          </button>
        </div>
      </div>
    `,
  });
}

// 4. Preset Manager Sheet
export function renderPresetManagerSheet(presets) {
  const rowsHtml =
    presets.length === 0
      ? `<div class="form-block" style="text-align: center; color: var(--text-secondary); font-size: 14px;">
          Нет пресетов. Нажмите «+», чтобы добавить быструю кнопку для типа работы или частой оценки.
        </div>`
      : presets
          .map((preset, idx) => {
            const leading =
              preset.kind === 'quickGrade'
                ? `<span class="boundary-badge" style="width: 34px; height: 34px; border-radius: 10px; background-color: ${gradeColor(
                    preset.gradeValue ?? 5,
                  )}">${preset.gradeValue ?? 5}</span>`
                : `<span style="width: 34px; height: 34px; border-radius: 10px; background: var(--accent-soft); color: var(--accent); display: inline-flex; align-items: center; justify-content: center;">${iconSvg(
                    preset.symbolName,
                  )}</span>`;

            const subtitle = preset.kind === 'quickGrade' ? 'Оценка × вес' : 'Тип работы и вес';

            return `
              <div class="form-row">
                <button class="form-row-left" style="flex: 1; text-align: left;" data-sheet-action="edit-preset" data-preset-id="${escapeHtml(
                  preset.id,
                )}">
                  ${leading}
                  <div style="min-width: 0;">
                    <div style="font-weight: 550; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHtml(
                      preset.title,
                    )}</div>
                    <div style="font-size: 12px; color: var(--text-secondary);">${subtitle}</div>
                  </div>
                </button>
                <div class="form-row-right">
                  <span class="rec-weight mono">×${formatWeight(preset.weight)}</span>
                  <button class="mini-icon-btn" data-sheet-action="move-preset-up" data-preset-id="${escapeHtml(
                    preset.id,
                  )}" ${idx === 0 ? 'disabled' : ''} aria-label="Вверх">${iconSvg('chevron.up')}</button>
                  <button class="mini-icon-btn" data-sheet-action="move-preset-down" data-preset-id="${escapeHtml(
                    preset.id,
                  )}" ${idx === presets.length - 1 ? 'disabled' : ''} aria-label="Вниз">${iconSvg('chevron.down')}</button>
                  <button class="mini-icon-btn danger" data-sheet-action="delete-preset" data-preset-id="${escapeHtml(
                    preset.id,
                  )}" aria-label="Удалить">${iconSvg('trash')}</button>
                </div>
              </div>
            `;
          })
          .join('');

  return sheetShell({
    sheetId: 'presetManager',
    title: 'Пресеты клавиатуры',
    leftBtn: `<button class="sheet-action-btn" data-sheet-action="close">Готово</button>`,
    rightBtn: `<button class="sheet-action-btn bold" data-sheet-action="add-preset" aria-label="Добавить пресет">${iconSvg(
      'plus',
    )}</button>`,
    body: `
      <div class="form-section">
        <div class="form-group">${rowsHtml}</div>
        <div class="form-section-footer">
          Пресеты отображаются прямо над клавиатурой оценок 2–5. Нажмите на пресет, чтобы отредактировать его.
        </div>
      </div>

      <div class="form-section">
        <div class="form-group">
          <button class="form-row form-row-btn" data-sheet-action="reset-presets" style="justify-content: center; color: var(--accent); font-weight: 550;">
            Восстановить пресеты по умолчанию
          </button>
        </div>
      </div>
    `,
  });
}

// 5. Preset Editor Sheet
export function renderPresetEditorSheet(draft, availableWeights) {
  const parsed = parseWeight(draft.weightText);
  const trimmedTitle = draft.title.trim();
  const effectiveTitle =
    trimmedTitle || (draft.kind === 'quickGrade' && parsed !== null ? `${draft.gradeValue} ×${formatWeight(parsed)}` : '');
  const canSave = parsed !== null && effectiveTitle.length > 0;

  const weightChips = availableWeights
    .map((w) => {
      const selected = parsed !== null && Math.abs(parsed - w) < 1e-4;
      return `
        <button
          class="weight-pill mono ${selected ? 'selected' : ''}"
          data-sheet-action="preset-edit-weight"
          data-weight="${w}"
        >×${formatWeight(w)}</button>
      `;
    })
    .join('');

  const gradeSection =
    draft.kind === 'quickGrade'
      ? `
        <div class="form-section">
          <div class="form-section-title">Оценка</div>
          <div class="form-group form-block">
            <div class="grade-picker-grid">
              ${[2, 3, 4, 5]
                .map((g) => {
                  const selected = draft.gradeValue === g;
                  const color = gradeColor(g);
                  return `<button class="grade-picker-btn mono" style="background-color: ${
                    selected ? color : hexToRgba(color, 0.14)
                  }; color: ${selected ? '#FFFFFF' : color};" data-sheet-action="preset-edit-grade" data-grade="${g}">${g}</button>`;
                })
                .join('')}
            </div>
          </div>
        </div>
      `
      : '';

  const symbolSection =
    draft.kind === 'weightProfile'
      ? `
        <div class="form-section">
          <div class="form-section-title">Иконка</div>
          <div class="form-group form-block">
            <div class="symbol-grid">
              ${PRESET_SYMBOLS.map((sym) => {
                const selected = draft.symbolName === sym;
                return `<button class="symbol-btn ${selected ? 'active' : ''}" style="${
                  selected ? 'background-color: var(--accent);' : ''
                }" data-sheet-action="preset-edit-symbol" data-symbol="${sym}">${iconSvg(sym)}</button>`;
              }).join('')}
            </div>
          </div>
        </div>
      `
      : '';

  const kindDesc =
    draft.kind === 'weightProfile'
      ? 'Выбирает коэффициент и подпись для следующих оценок'
      : 'Сразу добавляет выбранную оценку с нужным весом';

  return sheetShell({
    sheetId: 'presetEditor',
    title: draft.presetId ? 'Редактировать' : 'Новый пресет',
    leftBtn: `<button class="sheet-action-btn" data-sheet-action="close">Отмена</button>`,
    rightBtn: `<button class="sheet-action-btn bold" id="preset-save-btn" data-sheet-action="submit-preset-edit" ${
      canSave ? '' : 'disabled'
    }>Сохранить</button>`,
    body: `
      <div class="form-section">
        <div class="form-group form-block">
          <div class="segmented">
            <button class="segmented-btn ${
              draft.kind === 'weightProfile' ? 'active' : ''
            }" data-sheet-action="preset-edit-kind" data-kind="weightProfile">Тип работы и вес</button>
            <button class="segmented-btn ${
              draft.kind === 'quickGrade' ? 'active' : ''
            }" data-sheet-action="preset-edit-kind" data-kind="quickGrade">Оценка × вес</button>
          </div>
        </div>
        <div class="form-section-footer">${kindDesc}</div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Название</div>
        <div class="form-group">
          <div class="form-row">
            <input
              type="text"
              class="form-input"
              id="preset-title-input"
              value="${escapeHtml(draft.title)}"
              placeholder="${draft.kind === 'quickGrade' ? 'Например, КР на 5 (или авто)' : 'Например, Контрольная'}"
              autocomplete="off"
            >
          </div>
        </div>
      </div>

      ${gradeSection}

      <div class="form-section">
        <div class="form-section-title">Коэффициент</div>
        <div class="form-group">
          <div class="form-block" style="padding-bottom: 10px;">
            <div class="kb-scroll">${weightChips}</div>
          </div>
          <div class="form-row">
            <span>Своё значение</span>
            <input
              type="text"
              inputmode="decimal"
              class="form-input form-input-right mono"
              id="preset-weight-input"
              value="${escapeHtml(draft.weightText)}"
              placeholder="2"
              autocomplete="off"
            >
          </div>
        </div>
      </div>

      ${symbolSection}
    `,
  });
}

// 6. Subject Editor Sheet
export function renderSubjectEditorSheet(draft) {
  const activeHex = subjectColor(draft.colorName);
  const canSave = draft.name.trim().length > 0;

  const catalogSection = !draft.subjectId
    ? `
      <div class="form-section">
        <div class="form-section-title">Быстрый выбор предмета</div>
        <div class="form-group form-block">
          <div class="template-strip">
            ${SUBJECT_CATALOG.map((tpl) => {
              const selected = draft.name === tpl.name;
              const hex = subjectColor(tpl.colorName);
              return `
                <button
                  class="template-pill"
                  style="background-color: ${selected ? hex : hexToRgba(hex, 0.14)}; color: ${
                    selected ? '#FFFFFF' : hex
                  };"
                  data-sheet-action="subject-pick-template"
                  data-template-name="${escapeHtml(tpl.name)}"
                >
                  ${iconSvg(tpl.symbolName)}
                  <span>${escapeHtml(tpl.name)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `
    : '';

  return sheetShell({
    sheetId: 'subjectEditor',
    title: draft.subjectId ? 'Изменить предмет' : 'Новый предмет',
    leftBtn: `<button class="sheet-action-btn" data-sheet-action="close">Отмена</button>`,
    rightBtn: `<button class="sheet-action-btn bold" id="subject-save-btn" data-sheet-action="submit-subject-edit" ${
      canSave ? '' : 'disabled'
    }>Сохранить</button>`,
    body: `
      ${catalogSection}

      <div class="form-section">
        <div class="form-section-title">Название</div>
        <div class="form-group">
          <div class="form-row">
            <input
              type="text"
              class="form-input"
              id="subject-name-input"
              value="${escapeHtml(draft.name)}"
              placeholder="Например, Математика"
              autocomplete="off"
            >
          </div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Цвет</div>
        <div class="form-group form-block">
          <div class="color-grid">
            ${SUBJECT_COLORS.map((opt) => {
              const selected = draft.colorName === opt.id;
              return `
                <button
                  class="color-dot-btn"
                  style="background-color: ${opt.hex};"
                  data-sheet-action="subject-pick-color"
                  data-color="${opt.id}"
                  aria-label="${opt.name}"
                >${selected ? iconSvg('checkmark') : ''}</button>
              `;
            }).join('')}
          </div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Иконка</div>
        <div class="form-group form-block">
          <div class="symbol-grid">
            ${AVAILABLE_SUBJECT_SYMBOLS.map((sym) => {
              const selected = draft.symbolName === sym;
              return `
                <button
                  class="symbol-btn ${selected ? 'active' : ''}"
                  style="${selected ? `background-color: ${activeHex};` : ''}"
                  data-sheet-action="subject-pick-symbol"
                  data-symbol="${sym}"
                >${iconSvg(sym)}</button>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `,
  });
}

// 7. Save Quick Grades to Subject Sheet
export function renderSaveToSubjectSheet(draft, subjects, activeProfile, activeProfileFolder) {
  const profilePath = activeProfileFolder
    ? `${activeProfileFolder.name} / ${activeProfile?.name || 'Основной'}`
    : activeProfile?.name || 'Основной';

  const existingSection =
    subjects.length > 0
      ? `
        <div class="form-section">
          <div class="form-section-title">Режим сохранения в существующий</div>
          <div class="form-group form-block">
            <div class="segmented">
              <button class="segmented-btn ${
                draft.mode === 'append' ? 'active' : ''
              }" data-sheet-action="save-mode" data-mode="append">Добавить к оценкам</button>
              <button class="segmented-btn ${
                draft.mode === 'replace' ? 'active' : ''
              }" data-sheet-action="save-mode" data-mode="replace">Заменить оценки</button>
            </div>
          </div>
        </div>

        <div class="form-section">
          <div class="form-section-title">Выберите предмет</div>
          <div class="form-group">
            ${subjects
              .map((subj) => {
                const hex = subjectColor(subj.colorName);
                return `
                  <button class="form-row form-row-btn" data-sheet-action="save-to-existing-subject" data-subject-id="${escapeHtml(
                    subj.id,
                  )}">
                    <div class="form-row-left">
                      <span class="subject-icon-box" style="width: 34px; height: 34px; border-radius: 10px; background-color: ${hexToRgba(
                        hex,
                        0.16,
                      )}; color: ${hex};">${iconSvg(subj.symbolName)}</span>
                      <div>
                        <div style="font-weight: 550;">${escapeHtml(subj.name)}</div>
                        <div style="font-size: 12px; color: var(--text-secondary);">${pluralizedCountLabel(
                          subj.grades.length,
                          'оценка',
                          'оценки',
                          'оценок',
                        )}</div>
                      </div>
                    </div>
                    <div class="form-row-right" style="color: var(--accent);">
                      ${iconSvg('arrow.down.doc')}
                    </div>
                  </button>
                `;
              })
              .join('')}
          </div>
        </div>
      `
      : '';

  return sheetShell({
    sheetId: 'saveToSubject',
    title: 'Сохранить в предмет',
    leftBtn: `<button class="sheet-action-btn" data-sheet-action="close">Отмена</button>`,
    body: `
      <div style="display: flex; justify-content: center;">
        <span class="profile-context-pill">
          ${iconSvg('person.crop.circle')}
          <span>Профиль: ${escapeHtml(profilePath)}</span>
        </span>
      </div>

      <div class="form-section">
        <div class="form-group">
          <button class="form-row form-row-btn" data-sheet-action="save-to-new-subject">
            <div class="form-row-left" style="color: var(--accent); font-weight: 550;">
              ${iconSvg('plus')}
              <span>Создать новый предмет с этими оценками</span>
            </div>
          </button>
        </div>
      </div>
      ${existingSection}
    `,
  });
}

// 8. Settings Sheet
export function renderSettingsSheet({ threshold, customWeights, isStandalone }) {
  const customWeightsRows = customWeights
    .map(
      (w) => `
      <div class="form-row">
        <span>Свой коэффициент</span>
        <div class="form-row-right">
          <span class="mono" style="color: var(--accent); font-weight: 650;">×${formatWeight(w)}</span>
          <button class="mini-icon-btn danger" data-sheet-action="remove-custom-weight" data-weight="${w}" aria-label="Удалить коэффициент ${formatWeight(
            w,
          )}">
            ${iconSvg('trash')}
          </button>
        </div>
      </div>
    `,
    )
    .join('');

  const installGuide = !isStandalone
    ? `
      <div class="form-section">
        <div class="form-section-title">Установка на iPhone (офлайн)</div>
        <div class="form-group form-block">
          <div class="install-steps">
            <div>1. Откройте эту страницу в <strong>Safari</strong>.</div>
            <div>2. Нажмите кнопку <strong>«Поделиться»</strong> внизу экрана.</div>
            <div>3. Выберите <strong>«На экран „Домой“»</strong> → «Добавить».</div>
            <div>После этого приложение работает без интернета и без переподписи.</div>
          </div>
        </div>
      </div>
    `
    : '';

  return sheetShell({
    sheetId: 'settings',
    title: 'Настройки',
    rightBtn: `<button class="sheet-action-btn bold" data-sheet-action="close">Готово</button>`,
    body: `
      <div class="form-section">
        <div class="form-section-title">Расчёт и округление</div>
        <div class="form-group">
          <button class="form-row form-row-btn" data-sheet-action="settings-open-threshold">
            <div class="form-row-left">
              ${iconSvg('dial.medium')}
              <span>Порог оценки</span>
            </div>
            <div class="form-row-right mono">
              <span>${formatThreshold(threshold)}</span>
              ${iconSvg('chevron.right', 'icon row-chevron')}
            </div>
          </button>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Коэффициенты оценок</div>
        <div class="form-group">
          <div class="form-row">
            <span style="color: var(--text-secondary);">Стандартные</span>
            <span class="mono" style="font-size: 13.5px; color: var(--text-secondary);">
              ${STANDARD_WEIGHTS.map((w) => `×${formatWeight(w)}`).join(', ')}
            </span>
          </div>
          ${customWeightsRows}
          <button class="form-row form-row-btn" data-sheet-action="settings-add-weight">
            <div class="form-row-left" style="color: var(--accent);">
              ${iconSvg('plus')}
              <span>Добавить свой коэффициент</span>
            </div>
          </button>
        </div>
        <div class="form-section-footer">
          Добавленные коэффициенты появляются в панели выбора веса на клавиатуре.
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Клавиатура</div>
        <div class="form-group">
          <button class="form-row form-row-btn" data-sheet-action="settings-open-presets">
            <div class="form-row-left">
              ${iconSvg('slider.horizontal.3')}
              <span>Пресеты клавиатуры</span>
            </div>
            <div class="form-row-right">
              ${iconSvg('chevron.right', 'icon row-chevron')}
            </div>
          </button>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Резервная копия</div>
        <div class="form-group">
          <button class="form-row form-row-btn" data-sheet-action="export-backup">
            <div class="form-row-left">
              ${iconSvg('square.and.arrow.up')}
              <span>Экспорт полной копии (JSON)</span>
            </div>
            <div class="form-row-right">
              ${iconSvg('chevron.right', 'icon row-chevron')}
            </div>
          </button>
          <button class="form-row form-row-btn" data-sheet-action="import-backup">
            <div class="form-row-left">
              ${iconSvg('square.and.arrow.down')}
              <span>Восстановить из файла</span>
            </div>
            <div class="form-row-right">
              ${iconSvg('chevron.right', 'icon row-chevron')}
            </div>
          </button>
        </div>
        <div class="form-section-footer">
          Сохраняет все папки, профили, предметы, оценки и настройки в один файл JSON. Все данные хранятся локально на устройстве.
        </div>
      </div>

      ${installGuide}

      <div class="form-section">
        <div class="form-section-title">Формула</div>
        <div class="form-group form-block">
          <div style="font-size: 14px; font-weight: 550; margin-bottom: 6px;">
            Средневзвешенный балл = Σ(оценка × вес) / Σ(вес)
          </div>
          <div style="font-size: 12.5px; color: var(--text-secondary); line-height: 1.45;">
            Если дробная часть среднего балла больше или равна порогу (${formatThreshold(
              threshold,
            )}), итоговая оценка округляется вверх.
          </div>
        </div>
      </div>
    `,
  });
}

function renderFolderPickerChips(folders, selectedFolderId, actionName) {
  const chips = [
    `<button class="folder-chip ${selectedFolderId === null ? 'active' : ''}" data-sheet-action="${actionName}" data-folder-id="">
      <span>Без папки</span>
    </button>`,
    ...folders.map(
      (folder) => `
      <button class="folder-chip ${selectedFolderId === folder.id ? 'active' : ''}" data-sheet-action="${actionName}" data-folder-id="${escapeHtml(
        folder.id,
      )}">
        ${iconSvg('folder.fill')}
        <span>${escapeHtml(folder.name)}</span>
      </button>
    `,
    ),
  ];
  return `<div class="folder-picker-list">${chips.join('')}</div>`;
}

// 9. XLSX Import Preview Sheet
export function renderXlsxImportSheet(draft, existingSubjects, threshold, { activeProfile, folders = [] } = {}) {
  const isNewProfile = draft.targetMode === 'new';
  const existingNames = isNewProfile
    ? new Set()
    : new Set(existingSubjects.map((s) => s.name.trim().toLowerCase()));
  const selectedItems = draft.items.filter((item) => item.selected);
  const selectedGrades = selectedItems.reduce((acc, s) => acc + s.grades.length, 0);
  const selectedAbsences = selectedItems.reduce((acc, s) => acc + s.absences, 0);
  const allSelected = draft.items.length > 0 && selectedItems.length === draft.items.length;
  const canConfirm =
    selectedItems.length > 0 && (!isNewProfile || String(draft.newProfileName || '').trim().length > 0);

  const rowsHtml = draft.items
    .map((item, idx) => {
      const sSummary = summarize(item.grades, threshold);
      const hex = subjectColor(item.colorName);
      const willUpdate = existingNames.has(item.name.trim().toLowerCase());
      const subParts = [];
      if (sSummary) {
        subParts.push(
          `<span class="mono" style="color: ${gradeColor(sSummary.roundedGrade)}; font-weight: 650;">${formatAverage(
            sSummary.weightedAverage,
          )}</span>`,
        );
        subParts.push(`<span>${pluralizedCountLabel(sSummary.totalCount, 'оценка', 'оценки', 'оценок')}</span>`);
      } else {
        subParts.push('<span>Нет оценок</span>');
      }
      if (item.absences > 0) {
        subParts.push(`<span class="absence-pill mono">Н: ${item.absences}</span>`);
      }

      return `
        <button class="xlsx-subject-row" data-sheet-action="xlsx-toggle-item" data-index="${idx}">
          <span class="xlsx-check ${item.selected ? 'checked' : ''}">
            ${item.selected ? iconSvg('checkmark') : ''}
          </span>
          <span class="subject-icon-box" style="width: 34px; height: 34px; border-radius: 10px; background-color: ${hexToRgba(
            hex,
            0.16,
          )}; color: ${hex};">${iconSvg(item.symbolName)}</span>
          <div style="flex: 1; min-width: 0;">
            <div style="font-size: 14.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
              ${escapeHtml(item.name)}
            </div>
            <div style="display: flex; align-items: center; gap: 6px; margin-top: 2px; font-size: 12px; color: var(--text-secondary); flex-wrap: wrap;">
              ${subParts.join('<span class="dot-sep">•</span>')}
            </div>
          </div>
          <span class="xlsx-status-tag ${willUpdate ? 'update' : ''}">
            ${willUpdate ? 'Обновит' : 'Новый'}
          </span>
        </button>
      `;
    })
    .join('');

  const targetDetailsSection = isNewProfile
    ? `
      <div class="form-section">
        <div class="form-section-title">Новый профиль</div>
        <div class="form-group">
          <div class="form-row">
            <input
              type="text"
              class="form-input"
              id="xlsx-profile-name-input"
              value="${escapeHtml(draft.newProfileName || '')}"
              placeholder="Например, 3 четверть"
              autocomplete="off"
            >
          </div>
          ${
            folders.length > 0
              ? `
                <div class="form-block" style="border-top: 0.5px solid var(--separator);">
                  <div style="font-size: 12px; font-weight: 600; color: var(--text-secondary); margin-bottom: 8px;">Папка</div>
                  ${renderFolderPickerChips(folders, draft.newProfileFolderId ?? null, 'xlsx-pick-folder')}
                </div>
              `
              : ''
          }
        </div>
        <div class="form-section-footer">
          Будет создан новый профиль и сразу сделан активным.
        </div>
      </div>
    `
    : `
      <div class="form-section">
        <div class="form-section-title">Для существующих предметов</div>
        <div class="form-group form-block">
          <div class="segmented">
            <button class="segmented-btn ${
              draft.mode === 'replace' ? 'active' : ''
            }" data-sheet-action="xlsx-set-mode" data-mode="replace">Заменить оценки</button>
            <button class="segmented-btn ${
              draft.mode === 'append' ? 'active' : ''
            }" data-sheet-action="xlsx-set-mode" data-mode="append">Добавить к текущим</button>
          </div>
        </div>
        <div class="form-section-footer">
          ${
            draft.mode === 'replace'
              ? `Оценки и пропуски (Н) в совпадающих предметах профиля «${escapeHtml(
                  activeProfile?.name || 'Основной',
                )}» обновятся данными из файла.`
              : `Оценки и пропуски (Н) из файла добавятся к текущим в профиле «${escapeHtml(
                  activeProfile?.name || 'Основной',
                )}».`
          }
        </div>
      </div>
    `;

  return sheetShell({
    sheetId: 'xlsxImport',
    title: 'Импорт из .xlsx',
    leftBtn: `<button class="sheet-action-btn" data-sheet-action="close">Отмена</button>`,
    rightBtn: `<button class="sheet-action-btn bold" id="xlsx-confirm-btn" data-sheet-action="xlsx-confirm-import" ${
      canConfirm ? '' : 'disabled'
    }>Импорт (${selectedItems.length})</button>`,
    body: `
      <div class="form-section">
        <div class="form-group form-block">
          <div class="xlsx-banner-title">${escapeHtml(draft.title || draft.fileName || 'Выгрузка из журнала')}</div>
          <div class="xlsx-banner-stats mono">
            Выбрано: ${pluralizedCountLabel(selectedItems.length, 'предмет', 'предмета', 'предметов')} •
            ${pluralizedCountLabel(selectedGrades, 'оценка', 'оценки', 'оценок')} •
            Н: ${selectedAbsences}
          </div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Куда импортировать</div>
        <div class="form-group form-block">
          <div class="segmented">
            <button class="segmented-btn ${
              !isNewProfile ? 'active' : ''
            }" data-sheet-action="xlsx-set-target-mode" data-target-mode="current">В текущий профиль</button>
            <button class="segmented-btn ${
              isNewProfile ? 'active' : ''
            }" data-sheet-action="xlsx-set-target-mode" data-target-mode="new">Новый профиль</button>
          </div>
        </div>
      </div>

      ${targetDetailsSection}

      <div class="form-section">
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 0 12px;">
          <span class="form-section-title" style="padding: 0;">Предметы в файле</span>
          <button class="sheet-action-btn" style="font-size: 13px; padding: 0;" data-sheet-action="xlsx-toggle-all">
            ${allSelected ? 'Снять все' : 'Выбрать все'}
          </button>
        </div>
        <div class="form-group">${rowsHtml}</div>
      </div>
    `,
  });
}

// 10. Profiles & Folders Manager Sheet
function profileStatsLine(profile, threshold) {
  const subjectsCount = profile.subjects.length;
  if (subjectsCount === 0) {
    return '<span>Нет предметов</span>';
  }
  const overall = overallSummary(
    profile.subjects.map((s) => s.grades),
    threshold,
  );
  const parts = [`<span>${pluralizedCountLabel(subjectsCount, 'предмет', 'предмета', 'предметов')}</span>`];
  if (overall.averageOfRoundedGrades !== null) {
    parts.push(`<span class="mono">ср. ${formatAverage(overall.averageOfRoundedGrades)}</span>`);
  } else {
    parts.push('<span>нет оценок</span>');
  }
  return parts.join('<span class="dot-sep">•</span>');
}

function profileTotals(profile) {
  let gradesCount = 0;
  let absencesCount = 0;
  for (const subj of profile.subjects) {
    gradesCount += subj.grades.length;
    absencesCount += subj.absences || 0;
  }
  return {
    subjectsCount: profile.subjects.length,
    gradesCount,
    absencesCount,
  };
}

function renderProfileListRow(profile, isActive, threshold) {
  return `
    <div class="profile-row">
      <button
        class="profile-row-main"
        data-sheet-action="profiles-select"
        data-profile-id="${escapeHtml(profile.id)}"
      >
        <span class="profile-check ${isActive ? 'active' : ''}">
          ${isActive ? iconSvg('checkmark') : ''}
        </span>
        <div class="profile-row-info">
          <div class="profile-row-title-line">
            <span class="profile-row-name ${isActive ? 'active' : ''}">${escapeHtml(profile.name)}</span>
          </div>
          <div class="profile-row-sub">${profileStatsLine(profile, threshold)}</div>
        </div>
      </button>
      <div class="profile-row-actions">
        <button
          class="mini-icon-btn"
          data-sheet-action="profiles-copy"
          data-profile-id="${escapeHtml(profile.id)}"
          aria-label="Копировать профиль ${escapeHtml(profile.name)}"
          title="Копировать в новый профиль"
        >${iconSvg('doc.on.doc')}</button>
        <button
          class="mini-icon-btn"
          data-sheet-action="profiles-edit"
          data-profile-id="${escapeHtml(profile.id)}"
          aria-label="Настроить профиль ${escapeHtml(profile.name)}"
          title="Настроить профиль"
        >${iconSvg('pencil')}</button>
      </div>
    </div>
  `;
}

export function renderProfilesSheet({
  profiles,
  folders,
  activeProfileId,
  threshold,
  collapsedFolderIds = new Set(),
}) {
  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0];
  const activeTotals = profileTotals(activeProfile);
  const canClearGrades = activeTotals.gradesCount > 0 || activeTotals.absencesCount > 0;
  const canClearAll = activeTotals.subjectsCount > 0;

  const foldersHtml = folders
    .map((folder) => {
      const folderProfiles = profiles.filter((p) => p.folderId === folder.id);
      const isCollapsed = collapsedFolderIds.has(folder.id);

      const listBody = isCollapsed
        ? ''
        : `
          <div class="form-group">
            ${
              folderProfiles.length > 0
                ? folderProfiles.map((p) => renderProfileListRow(p, p.id === activeProfile.id, threshold)).join('')
                : `
                  <div class="folder-empty-row">
                    <span>В папке пока нет профилей</span>
                    <button
                      class="sheet-action-btn"
                      style="font-size: 13.5px; padding: 2px 4px;"
                      data-sheet-action="profiles-new-profile-in-folder"
                      data-folder-id="${escapeHtml(folder.id)}"
                    >+ Создать</button>
                  </div>
                `
            }
          </div>
        `;

      return `
        <div class="form-section">
          <div class="folder-section-header">
            <button
              class="folder-header-toggle"
              data-sheet-action="profiles-toggle-folder"
              data-folder-id="${escapeHtml(folder.id)}"
              aria-expanded="${!isCollapsed}"
            >
              ${iconSvg(isCollapsed ? 'chevron.right' : 'chevron.down', 'icon folder-chevron')}
              ${iconSvg('folder.fill', 'icon folder-icon')}
              <span class="folder-header-name">${escapeHtml(folder.name)}</span>
              <span class="folder-count-badge mono">${folderProfiles.length}</span>
            </button>
            <div class="folder-header-actions">
              <button
                class="mini-icon-btn"
                data-sheet-action="profiles-new-profile-in-folder"
                data-folder-id="${escapeHtml(folder.id)}"
                aria-label="Добавить профиль в папку ${escapeHtml(folder.name)}"
                title="Новый профиль в папке"
              >${iconSvg('plus')}</button>
              <button
                class="mini-icon-btn"
                data-sheet-action="profiles-edit-folder"
                data-folder-id="${escapeHtml(folder.id)}"
                aria-label="Редактировать папку ${escapeHtml(folder.name)}"
                title="Настроить папку"
              >${iconSvg('pencil')}</button>
            </div>
          </div>
          ${listBody}
        </div>
      `;
    })
    .join('');

  const rootProfiles = profiles.filter((p) => !p.folderId);
  const rootSectionHtml =
    rootProfiles.length > 0 || folders.length === 0
      ? `
        <div class="form-section">
          <div class="form-section-title">${folders.length > 0 ? 'Без папки' : 'Профили'}</div>
          <div class="form-group">
            ${rootProfiles.map((p) => renderProfileListRow(p, p.id === activeProfile.id, threshold)).join('')}
          </div>
        </div>
      `
      : '';

  return sheetShell({
    sheetId: 'profiles',
    title: 'Профили',
    rightBtn: `<button class="sheet-action-btn bold" data-sheet-action="close">Готово</button>`,
    body: `
      <div class="profiles-action-grid">
        <button class="profiles-action-card" data-sheet-action="profiles-new-profile">
          ${iconSvg('plus')}
          <span>Новый профиль</span>
        </button>
        <button class="profiles-action-card" data-sheet-action="profiles-new-folder">
          ${iconSvg('folder.badge.plus')}
          <span>Новая папка</span>
        </button>
        <button class="profiles-action-card" data-sheet-action="profiles-open-xlsx-import">
          ${iconSvg('tablecells')}
          <span>Импорт .xlsx</span>
        </button>
      </div>

      ${foldersHtml}
      ${rootSectionHtml}

      <div class="form-section">
        <div class="form-section-title">Очистка: «${escapeHtml(activeProfile.name)}»</div>
        <div class="form-group">
          <button
            class="warning-row-btn"
            data-sheet-action="profiles-clear-grades"
            data-profile-id="${escapeHtml(activeProfile.id)}"
            ${canClearGrades ? '' : 'disabled'}
          >
            <div class="form-row-left">
              <span class="action-row-icon warning">${iconSvg('eraser')}</span>
              <div>
                <div class="action-row-title warning">Очистить только оценки</div>
                <div class="action-row-sub">Предметы останутся, оценки и пропуски (Н) сбросятся</div>
              </div>
            </div>
          </button>
          <button
            class="danger-action-row"
            data-sheet-action="profiles-clear-all"
            data-profile-id="${escapeHtml(activeProfile.id)}"
            ${canClearAll ? '' : 'disabled'}
          >
            <div class="form-row-left">
              <span class="action-row-icon danger">${iconSvg('trash')}</span>
              <div>
                <div class="action-row-title danger">Очистить весь профиль</div>
                <div class="action-row-sub">Удалятся все предметы вместе с оценками и пропусками</div>
              </div>
            </div>
          </button>
        </div>
      </div>
    `,
  });
}

// 11. Profile Editor Sheet (Create / Rename / Move / Copy / Clear / Delete)
export function renderProfileEditorSheet(draft, { folders = [], profilesCount = 1, profile = null } = {}) {
  const canSave = String(draft.name || '').trim().length > 0;
  const isEditing = Boolean(draft.profileId && profile);
  const totals = isEditing ? profileTotals(profile) : { subjectsCount: 0, gradesCount: 0, absencesCount: 0 };
  const canClearGrades = totals.gradesCount > 0 || totals.absencesCount > 0;
  const canClearAll = totals.subjectsCount > 0;
  const canDelete = profilesCount > 1;

  const existingActions = isEditing
    ? `
      <div class="form-section">
        <div class="form-section-title">Действия</div>
        <div class="form-group">
          <button class="form-row form-row-btn" data-sheet-action="profile-editor-open-copy">
            <div class="form-row-left">
              <span class="action-row-icon accent">${iconSvg('doc.on.doc')}</span>
              <div>
                <div class="action-row-title">Копировать в новый профиль</div>
                <div class="action-row-sub">С оценками или только список предметов</div>
              </div>
            </div>
            <div class="form-row-right">${iconSvg('chevron.right', 'icon row-chevron')}</div>
          </button>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Очистка профиля</div>
        <div class="form-group">
          <button
            class="warning-row-btn"
            data-sheet-action="profiles-clear-grades"
            data-profile-id="${escapeHtml(profile.id)}"
            ${canClearGrades ? '' : 'disabled'}
          >
            <div class="form-row-left">
              <span class="action-row-icon warning">${iconSvg('eraser')}</span>
              <div>
                <div class="action-row-title warning">Очистить только оценки</div>
                <div class="action-row-sub">Предметы останутся, оценки и пропуски (Н) сбросятся</div>
              </div>
            </div>
          </button>
          <button
            class="danger-action-row"
            data-sheet-action="profiles-clear-all"
            data-profile-id="${escapeHtml(profile.id)}"
            ${canClearAll ? '' : 'disabled'}
          >
            <div class="form-row-left">
              <span class="action-row-icon danger">${iconSvg('trash')}</span>
              <div>
                <div class="action-row-title danger">Очистить весь профиль</div>
                <div class="action-row-sub">Удалятся все предметы, оценки и пропуски</div>
              </div>
            </div>
          </button>
        </div>
      </div>

      <div class="form-section">
        <div class="form-group">
          <button
            class="danger-row-btn"
            data-sheet-action="profile-editor-delete"
            ${canDelete ? '' : 'disabled'}
            style="${canDelete ? '' : 'opacity: 0.4;'}"
          >
            ${iconSvg('trash')}
            <span>Удалить профиль</span>
          </button>
        </div>
        ${
          canDelete
            ? ''
            : '<div class="form-section-footer">Нельзя удалить единственный профиль. Если нужно начать заново, воспользуйтесь очисткой выше.</div>'
        }
      </div>
    `
    : '';

  return sheetShell({
    sheetId: 'profileEditor',
    title: isEditing ? 'Настройка профиля' : 'Новый профиль',
    leftBtn: `<button class="sheet-action-btn" data-sheet-action="close">Отмена</button>`,
    rightBtn: `<button class="sheet-action-btn bold" id="profile-save-btn" data-sheet-action="submit-profile-edit" ${
      canSave ? '' : 'disabled'
    }>Сохранить</button>`,
    body: `
      <div class="form-section">
        <div class="form-section-title">Название</div>
        <div class="form-group">
          <div class="form-row">
            <input
              type="text"
              class="form-input"
              id="profile-name-input"
              value="${escapeHtml(draft.name || '')}"
              placeholder="Например, 1 четверть или Иван"
              autocomplete="off"
            >
          </div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Папка</div>
        <div class="form-group form-block">
          ${renderFolderPickerChips(folders, draft.folderId ?? null, 'profile-edit-folder')}
        </div>
        ${
          folders.length === 0
            ? '<div class="form-section-footer">Папки можно создать в списке профилей — например, «9 класс» для всех четвертей.</div>'
            : ''
        }
      </div>

      ${existingActions}
    `,
  });
}

// 12. Copy Profile Sheet
export function renderProfileCopySheet(draft, { sourceProfile, folders = [] } = {}) {
  const canSave = String(draft.name || '').trim().length > 0;
  const totals = sourceProfile ? profileTotals(sourceProfile) : { subjectsCount: 0, gradesCount: 0, absencesCount: 0 };

  return sheetShell({
    sheetId: 'profileCopy',
    title: 'Копировать профиль',
    leftBtn: `<button class="sheet-action-btn" data-sheet-action="close">Отмена</button>`,
    rightBtn: `<button class="sheet-action-btn bold" id="profile-copy-save-btn" data-sheet-action="submit-profile-copy" ${
      canSave ? '' : 'disabled'
    }>Создать</button>`,
    body: `
      <div class="form-section">
        <div class="form-group form-block">
          <div class="xlsx-banner-title">Из профиля «${escapeHtml(sourceProfile?.name || '')}»</div>
          <div class="xlsx-banner-stats mono">
            ${pluralizedCountLabel(totals.subjectsCount, 'предмет', 'предмета', 'предметов')} •
            ${pluralizedCountLabel(totals.gradesCount, 'оценка', 'оценки', 'оценок')} •
            Н: ${totals.absencesCount}
          </div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Название нового профиля</div>
        <div class="form-group">
          <div class="form-row">
            <input
              type="text"
              class="form-input"
              id="profile-copy-name-input"
              value="${escapeHtml(draft.name || '')}"
              placeholder="Например, 2 четверть"
              autocomplete="off"
            >
          </div>
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Что скопировать</div>
        <div class="form-group form-block">
          <div class="segmented">
            <button
              class="segmented-btn ${!draft.includeGrades ? 'active' : ''}"
              data-sheet-action="profile-copy-mode"
              data-include-grades="false"
            >Только предметы</button>
            <button
              class="segmented-btn ${draft.includeGrades ? 'active' : ''}"
              data-sheet-action="profile-copy-mode"
              data-include-grades="true"
            >С оценками</button>
          </div>
        </div>
        <div class="form-section-footer">
          ${
            draft.includeGrades
              ? 'Создастся полная копия: все предметы, оценки, коэффициенты и пропуски (Н).'
              : 'Перенесётся только список предметов (названия, цвета и иконки) без оценок и пропусков.'
          }
        </div>
      </div>

      <div class="form-section">
        <div class="form-section-title">Папка</div>
        <div class="form-group form-block">
          ${renderFolderPickerChips(folders, draft.folderId ?? null, 'profile-copy-folder')}
        </div>
      </div>

      <div class="form-section">
        <div class="form-group">
          <div class="form-row">
            <span>Сразу переключиться на копию</span>
            <label class="ios-switch">
              <input type="checkbox" id="profile-copy-activate" ${draft.activate !== false ? 'checked' : ''}>
              <span class="ios-switch-slider"></span>
            </label>
          </div>
        </div>
      </div>
    `,
  });
}

// 13. Folder Editor Sheet
export function renderFolderEditorSheet(
  draft,
  { foldersCount = 0, folderIndex = -1, profilesInFolderCount = 0 } = {},
) {
  const canSave = String(draft.name || '').trim().length > 0;
  const isEditing = Boolean(draft.folderId);

  const existingSections = isEditing
    ? `
      ${
        foldersCount > 1
          ? `
            <div class="form-section">
              <div class="form-section-title">Порядок папок</div>
              <div class="form-group">
                <button
                  class="form-row form-row-btn"
                  data-sheet-action="folder-move-up"
                  ${folderIndex <= 0 ? 'disabled' : ''}
                  style="${folderIndex <= 0 ? 'opacity: 0.4;' : ''}"
                >
                  <div class="form-row-left">
                    ${iconSvg('chevron.up')}
                    <span>Переместить выше</span>
                  </div>
                </button>
                <button
                  class="form-row form-row-btn"
                  data-sheet-action="folder-move-down"
                  ${folderIndex < 0 || folderIndex >= foldersCount - 1 ? 'disabled' : ''}
                  style="${folderIndex < 0 || folderIndex >= foldersCount - 1 ? 'opacity: 0.4;' : ''}"
                >
                  <div class="form-row-left">
                    ${iconSvg('chevron.down')}
                    <span>Переместить ниже</span>
                  </div>
                </button>
              </div>
            </div>
          `
          : ''
      }

      <div class="form-section">
        <div class="form-group">
          <button class="danger-row-btn" data-sheet-action="folder-delete">
            ${iconSvg('trash')}
            <span>Удалить папку</span>
          </button>
        </div>
        <div class="form-section-footer">
          ${
            profilesInFolderCount > 0
              ? `Профили внутри (${profilesInFolderCount}) не удалятся — они перейдут в раздел «Без папки».`
              : 'Пустая папка будет удалена.'
          }
        </div>
      </div>
    `
    : '';

  return sheetShell({
    sheetId: 'folderEditor',
    title: isEditing ? 'Настройка папки' : 'Новая папка',
    leftBtn: `<button class="sheet-action-btn" data-sheet-action="close">Отмена</button>`,
    rightBtn: `<button class="sheet-action-btn bold" id="folder-save-btn" data-sheet-action="submit-folder-edit" ${
      canSave ? '' : 'disabled'
    }>Сохранить</button>`,
    body: `
      <div class="form-section">
        <div class="form-section-title">Название папки</div>
        <div class="form-group">
          <div class="form-row">
            <input
              type="text"
              class="form-input"
              id="folder-name-input"
              value="${escapeHtml(draft.name || '')}"
              placeholder="Например, 9 класс"
              autocomplete="off"
            >
          </div>
        </div>
        <div class="form-section-footer">
          В папке удобно группировать четверти одного класса или учебные годы.
        </div>
      </div>

      ${existingSections}
    `,
  });
}
