import {
  gradeColor,
  subjectColor,
  summarize,
  availableTargetGrades,
  requiredAverage,
  recommendations,
  overallSummary,
  formatAverage,
  formatThreshold,
  formatWeight,
  pluralizedCountLabel,
  pluralizedGradeNoun,
} from './engine.js';
import { iconSvg } from './icons.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function renderNavBar({
  tab,
  activeSubject,
  activeProfile,
  activeProfileFolder,
  hasQuickGrades,
  subjectsEditMode,
  hasSubjects,
}) {
  if (tab === 'subjects' && activeSubject) {
    return `
      <div class="nav-left">
        <button class="nav-btn" data-action="back-to-subjects" aria-label="Назад к предметам">
          ${iconSvg('chevron.left')}
          <span>Предметы</span>
        </button>
      </div>
      <h1 class="nav-title">${escapeHtml(activeSubject.name)}</h1>
      <div class="nav-right">
        <button class="nav-btn" data-action="edit-active-subject" aria-label="Редактировать предмет">
          ${iconSvg('pencil')}
        </button>
      </div>
    `;
  }

  if (tab === 'subjects') {
    const profileName = activeProfile?.name || 'Предметы';
    const folderLine = activeProfileFolder
      ? `<span class="nav-profile-folder">${escapeHtml(activeProfileFolder.name)}</span>`
      : '';
    return `
      <div class="nav-left">
        <button class="nav-btn" data-action="open-settings" aria-label="Настройки">
          ${iconSvg('gearshape')}
        </button>
      </div>
      <button class="nav-profile-btn" data-action="open-profiles" aria-label="Сменить профиль: ${escapeHtml(
        profileName,
      )}" title="Профили">
        ${folderLine}
        <span class="nav-profile-name-row">
          <span class="nav-profile-name">${escapeHtml(profileName)}</span>
          ${iconSvg('chevron.down', 'icon nav-profile-chevron')}
        </span>
      </button>
      <div class="nav-right">
        ${
          hasSubjects
            ? `<button class="nav-btn" data-action="toggle-subjects-edit">${
                subjectsEditMode ? 'Готово' : 'Править'
              }</button>`
            : ''
        }
        <button class="nav-btn" data-action="add-subject" aria-label="Добавить предмет">
          ${iconSvg('plus')}
        </button>
      </div>
    `;
  }

  // Quick Calculator Tab
  return `
    <div class="nav-left">
      ${
        hasQuickGrades
          ? `<button class="nav-btn nav-btn-pill" data-action="open-save-to-subject">
              ${iconSvg('folder.badge.plus')}
              <span>В предмет</span>
            </button>`
          : ''
      }
    </div>
    <h1 class="nav-title">Калькулятор</h1>
    <div class="nav-right">
      <button class="nav-btn" data-action="open-settings" aria-label="Настройки">
        ${iconSvg('gearshape')}
      </button>
    </div>
  `;
}

export function renderTabBar(tab) {
  return `
    <button class="tab-btn ${tab === 'calculator' ? 'active' : ''}" data-action="switch-tab" data-tab="calculator" aria-current="${
    tab === 'calculator' ? 'page' : 'false'
  }">
      ${iconSvg('function')}
      <span>Калькулятор</span>
    </button>
    <button class="tab-btn ${tab === 'subjects' ? 'active' : ''}" data-action="switch-tab" data-tab="subjects" aria-current="${
    tab === 'subjects' ? 'page' : 'false'
  }">
      ${iconSvg('books.vertical')}
      <span>Предметы</span>
    </button>
  `;
}

export function renderCalculatorContent({
  grades,
  threshold,
  activeWeight,
  selectedTargetGrade,
  absences = null,
}) {
  const summary = summarize(grades, threshold);
  const targets = availableTargetGrades(summary);
  let effectiveTarget = null;
  if (targets.length > 0) {
    effectiveTarget =
      selectedTargetGrade !== null && targets.includes(selectedTargetGrade)
        ? selectedTargetGrade
        : targets[0];
  }

  return [
    renderResultCard(summary, threshold, absences),
    summary ? renderTargetHintCard({ summary, grades, threshold, activeWeight, targets, effectiveTarget }) : '',
    renderGradesListCard(grades),
  ].join('');
}

function renderResultCard(summary, threshold, absences = null) {
  let badgeHtml;
  if (summary) {
    const color = gradeColor(summary.roundedGrade);
    badgeHtml = `
      <div class="final-badge filled" style="background-color: ${color}">
        <span class="final-badge-num mono">${summary.roundedGrade}</span>
        <span class="final-badge-caption">Итог</span>
      </div>
    `;
  } else {
    badgeHtml = `
      <div class="final-badge empty">
        <span class="final-badge-num">—</span>
        <span class="final-badge-caption">Итог</span>
      </div>
    `;
  }

  let progressHtml = '';
  if (summary) {
    const lowerBound = Math.min(4.0, Math.max(2.0, Math.floor(summary.weightedAverage)));
    const upperBound = lowerBound + 1.0;
    const normalizedVal = Math.min(1.0, Math.max(0.0, (summary.weightedAverage - lowerBound) / (upperBound - lowerBound)));
    const barColor = gradeColor(summary.roundedGrade);
    const widthPct = Math.max(3, normalizedVal * 100);
    const markerPct = threshold * 100;

    progressHtml = `
      <div class="threshold-progress">
        <div class="progress-track">
          <div class="progress-rail">
            <div class="progress-fill" style="width: ${widthPct.toFixed(2)}%; background-color: ${barColor}"></div>
          </div>
          <div class="progress-marker" style="left: ${markerPct.toFixed(2)}%"></div>
        </div>
        <div class="progress-labels mono">
          <span>${formatAverage(lowerBound)}</span>
          <span class="mid">Порог ${formatAverage(lowerBound + threshold)}</span>
          <span>${formatAverage(upperBound)}</span>
        </div>
      </div>
    `;
  }

  const metaHtml = summary
    ? `
      <div class="result-meta">
        ${iconSvg('number')}
        <span>${pluralizedCountLabel(summary.totalCount, 'оценка', 'оценки', 'оценок')}</span>
        <span class="dot-sep">•</span>
        <span class="mono">Сумма весов: ${formatWeight(summary.totalWeight)}</span>
      </div>
    `
    : `<div class="result-meta">Нажмите на оценку ниже</div>`;

  const absencesBarHtml =
    absences !== null
      ? `
        <div class="absences-bar">
          <div class="absences-bar-left">
            <span class="absence-letter-badge ${absences > 0 ? 'has-absences' : ''}">Н</span>
            <span>Пропуски</span>
          </div>
          <div class="absence-stepper">
            <button
              class="absence-step-btn"
              data-action="adjust-absences"
              data-delta="-1"
              ${absences <= 0 ? 'disabled' : ''}
              aria-label="Уменьшить пропуски"
            >${iconSvg('minus')}</button>
            <span class="absence-count-val mono">${absences}</span>
            <button
              class="absence-step-btn"
              data-action="adjust-absences"
              data-delta="1"
              aria-label="Добавить пропуск"
            >${iconSvg('plus')}</button>
          </div>
        </div>
      `
      : '';

  return `
    <section class="card">
      <div class="result-top">
        <div>
          <div class="result-label">Средний балл</div>
          <div class="result-value mono ${summary ? '' : 'empty'}">
            ${summary ? formatAverage(summary.weightedAverage) : '0.00'}
          </div>
        </div>
        ${badgeHtml}
      </div>
      ${progressHtml}
      <div class="result-footer">
        ${metaHtml}
        <button class="threshold-pill mono" data-action="open-threshold">
          ${iconSvg('dial.medium')}
          <span>Порог ${formatThreshold(threshold)}</span>
        </button>
      </div>
      ${absencesBarHtml}
    </section>
  `;
}

function renderTargetHintCard({ summary, grades, threshold, activeWeight, targets, effectiveTarget }) {
  if (summary.roundedGrade === 5) {
    const floor5 = requiredAverage(5, threshold);
    const marginHtml =
      summary.marginAboveCurrentThreshold !== null
        ? `<div class="target-achieved-sub mono">Запас над порогом ${formatAverage(floor5)}: +${formatAverage(
            summary.marginAboveCurrentThreshold,
          )}</div>`
        : '';

    return `
      <section class="card card-compact">
        <div class="target-achieved">
          ${iconSvg('checkmark.seal.fill')}
          <div>
            <div class="target-achieved-title">Итоговая пятёрка достигнута</div>
            ${marginHtml}
          </div>
        </div>
      </section>
    `;
  }

  if (effectiveTarget === null) return '';

  const reqAvg = requiredAverage(effectiveTarget, threshold);
  const recs = recommendations({
    currentItems: grades,
    targetGrade: effectiveTarget,
    threshold,
    activeWeight,
  });

  const targetPillsHtml =
    targets.length > 1
      ? `<div class="target-pills">
          ${targets
            .map((candidate) => {
              const isSelected = candidate === effectiveTarget;
              const style = isSelected ? `style="background-color: ${gradeColor(candidate)}"` : '';
              return `<button class="target-pill-btn ${
                isSelected ? 'active' : ''
              }" ${style} data-action="select-target" data-grade="${candidate}">До ${candidate}</button>`;
            })
            .join('')}
        </div>`
      : '';

  const recsHtml =
    recs.length === 0
      ? `<div class="target-empty">Нужно больше 99 оценок, чтобы достичь ${formatAverage(reqAvg)}</div>`
      : `<div class="recs-list">
          ${recs
            .map(
              (rec) => `
              <div class="rec-row">
                <span class="rec-badge" style="background-color: ${gradeColor(rec.gradeToAdd)}">${rec.gradeToAdd}</span>
                <span class="rec-text">Ещё ${rec.countNeeded} ${pluralizedGradeNoun(
                  rec.gradeToAdd,
                  rec.countNeeded,
                )}</span>
                <span class="rec-weight mono">×${formatWeight(rec.weight)}</span>
                <span class="rec-result mono">→ ${formatAverage(rec.resultingAverage)}</span>
              </div>
            `,
            )
            .join('')}
        </div>`;

  return `
    <section class="card card-compact">
      <div class="target-header">
        <div class="target-title mono">
          <span style="color: ${gradeColor(effectiveTarget)}; display: inline-flex;">${iconSvg('target')}</span>
          <span>До ${effectiveTarget} (от ${formatAverage(reqAvg)})</span>
        </div>
        ${targetPillsHtml}
      </div>
      ${recsHtml}
    </section>
  `;
}

function renderGradesListCard(grades) {
  const clearBtnHtml =
    grades.length > 0
      ? `<button class="clear-btn" data-action="clear-grades">Очистить</button>`
      : '';

  const bodyHtml =
    grades.length === 0
      ? `
        <div class="grades-empty">
          ${iconSvg('graduationcap')}
          <div class="grades-empty-title">Список оценок пуст</div>
          <div class="grades-empty-desc">Выберите коэффициент или пресет и нажимайте оценки от 2 до 5</div>
        </div>
      `
      : `
        <div class="grades-flow">
          ${grades.map((item) => renderGradeChip(item)).join('')}
        </div>
      `;

  return `
    <section class="card card-compact">
      <div class="grades-header">
        <div class="grades-header-left">
          <span class="grades-title">Оценки</span>
          ${grades.length > 0 ? '<span class="grades-hint">Нажмите для редактирования</span>' : ''}
        </div>
        ${clearBtnHtml}
      </div>
      ${bodyHtml}
    </section>
  `;
}

function renderGradeChip(item) {
  const color = gradeColor(item.value);
  const bg = hexToRgba(color, 0.11);
  const border = hexToRgba(color, 0.24);
  const weightBg = hexToRgba(color, 0.18);
  const showWeight = Math.abs(item.weight - 1.0) > 1e-4;
  const showLabel = item.label && !item.label.includes('×');

  return `
    <button
      class="grade-chip"
      style="background-color: ${bg}; border-color: ${border};"
      data-action="edit-grade"
      data-grade-id="${escapeHtml(item.id)}"
      aria-label="Оценка ${item.value}, вес ${formatWeight(item.weight)}"
    >
      <span class="grade-chip-val mono" style="color: ${color}">${item.value}</span>
      ${
        showWeight
          ? `<span class="grade-chip-weight mono" style="background-color: ${weightBg}; color: ${color}">×${formatWeight(
              item.weight,
            )}</span>`
          : ''
      }
      ${showLabel ? `<span class="grade-chip-label">${escapeHtml(item.label)}</span>` : ''}
    </button>
  `;
}

export function renderKeyboard({
  availableWeights,
  presets,
  activeWeight,
  activeLabel,
  canDelete,
}) {
  const displayedWeights = [...availableWeights];
  if (!displayedWeights.some((w) => Math.abs(w - activeWeight) < 1e-4)) {
    displayedWeights.push(activeWeight);
    displayedWeights.sort((a, b) => a - b);
  }

  const weightsHtml = displayedWeights
    .map((w) => {
      const isWeightMatch = Math.abs(activeWeight - w) < 1e-4;
      const isSelected = isWeightMatch && activeLabel === null;
      const cls = isSelected ? 'selected' : isWeightMatch ? 'match' : '';
      return `
        <button
          class="weight-pill mono ${cls}"
          data-action="select-weight"
          data-weight="${w}"
          aria-label="Коэффициент ${formatWeight(w)}"
        >×${formatWeight(w)}</button>
      `;
    })
    .join('');

  const presetsHtml = presets
    .map((preset) => {
      if (preset.kind === 'quickGrade') {
        const g = preset.gradeValue ?? 5;
        const color = gradeColor(g);
        const bg = hexToRgba(color, 0.13);
        const border = hexToRgba(color, 0.28);
        const showWeight = Math.abs(preset.weight - 1.0) > 1e-4 && !preset.title.includes('×');
        return `
          <button
            class="preset-btn quick"
            style="background-color: ${bg}; border-color: ${border};"
            data-action="tap-preset"
            data-preset-id="${escapeHtml(preset.id)}"
          >
            <span class="preset-quick-dot" style="background-color: ${color}">${g}</span>
            <span>${escapeHtml(preset.title)}</span>
            ${showWeight ? `<span class="preset-btn-weight mono">×${formatWeight(preset.weight)}</span>` : ''}
          </button>
        `;
      }

      const isSelected =
        activeLabel === preset.title && Math.abs(activeWeight - preset.weight) < 1e-4;
      return `
        <button
          class="preset-btn ${isSelected ? 'selected' : ''}"
          data-action="tap-preset"
          data-preset-id="${escapeHtml(preset.id)}"
        >
          ${iconSvg(preset.symbolName)}
          <span>${escapeHtml(preset.title)}</span>
          <span class="preset-btn-weight mono">×${formatWeight(preset.weight)}</span>
        </button>
      `;
    })
    .join('');

  const gradeKeysHtml = [2, 3, 4, 5]
    .map((grade) => {
      const color = gradeColor(grade);
      let subHtml = '';
      if (activeLabel) {
        subHtml = `<span class="grade-key-sub">${escapeHtml(activeLabel)} ×${formatWeight(activeWeight)}</span>`;
      } else if (Math.abs(activeWeight - 1.0) > 1e-4) {
        subHtml = `<span class="grade-key-sub mono">×${formatWeight(activeWeight)}</span>`;
      }
      return `
        <button
          class="grade-key"
          style="background-color: ${color};"
          data-action="add-grade"
          data-grade="${grade}"
          aria-label="Добавить оценку ${grade} с весом ${formatWeight(activeWeight)}"
        >
          <span class="grade-key-num mono">${grade}</span>
          ${subHtml}
        </button>
      `;
    })
    .join('');

  return `
    <div class="kb-row">
      <div class="kb-scroll" id="weights-scroll">
        <span class="kb-weight-label">Вес:</span>
        ${weightsHtml}
      </div>
      <button class="custom-weight-btn" data-action="open-custom-weight" aria-label="Задать свой коэффициент">
        ${iconSvg('plus')}
        <span>Свой</span>
      </button>
    </div>

    <div class="kb-row">
      <div class="kb-scroll" id="presets-scroll">
        ${presetsHtml}
      </div>
      <button class="preset-manage-btn" data-action="open-preset-manager" aria-label="Настроить пресеты">
        ${iconSvg('slider.horizontal.3')}
      </button>
    </div>

    <div class="grade-keys-row">
      ${gradeKeysHtml}
      <button
        class="backspace-key"
        id="backspace-btn"
        data-action="backspace"
        ${canDelete ? '' : 'disabled'}
        aria-label="Удалить последнюю оценку (удерживайте для очистки)"
      >
        ${iconSvg('delete.left.fill')}
        <span class="backspace-label">Удалить</span>
      </button>
    </div>
  `;
}

export function renderSubjectsTab({ subjects, activeProfile, threshold, editMode }) {
  if (subjects.length === 0) {
    const profileLabel = activeProfile?.name ? `В профиле «${escapeHtml(activeProfile.name)}» пока нет предметов.` : 'Нет предметов.';
    return `
      <div class="empty-state-screen">
        <div class="empty-state-icon">${iconSvg('books.vertical')}</div>
        <h2 class="empty-state-title">Нет предметов</h2>
        <p class="empty-state-desc">
          ${profileLabel} Добавьте их вручную или откройте профили для импорта .xlsx и копирования.
        </p>
        <div class="empty-state-actions">
          <button class="primary-btn" data-action="add-subject">
            ${iconSvg('plus')}
            <span>Добавить предмет</span>
          </button>
          <button class="secondary-btn" data-action="open-profiles">
            ${iconSvg('person.crop.circle')}
            <span>Профили и импорт .xlsx</span>
          </button>
        </div>
      </div>
    `;
  }

  const overall = overallSummary(
    subjects.map((s) => s.grades),
    threshold,
  );
  const totalAbsences = subjects.reduce((acc, s) => acc + (s.absences || 0), 0);

  const overallValueHtml =
    overall.averageOfRoundedGrades !== null
      ? `
        <div class="overall-avg-row">
          <span class="overall-avg-num mono">${formatAverage(overall.averageOfRoundedGrades)}</span>
          ${
            overall.averageOfExactAverages !== null
              ? `<span class="overall-exact mono">точн. ${formatAverage(overall.averageOfExactAverages)}</span>`
              : ''
          }
        </div>
      `
      : `<div class="overall-avg-row"><span class="overall-avg-num empty">—</span></div>`;

  const distHtml = [5, 4, 3, 2]
    .map((grade) => {
      const count = overall.gradeDistribution[grade] ?? 0;
      const color = gradeColor(grade);
      const cellBg = count > 0 ? hexToRgba(color, 0.1) : 'var(--bg-fill-tertiary)';
      const dotBg = count > 0 ? color : 'var(--bg-fill-secondary)';
      const dotColor = count > 0 ? '#FFFFFF' : 'var(--text-secondary)';
      const countColor = count > 0 ? 'var(--text-primary)' : 'var(--text-secondary)';
      return `
        <div class="dist-cell" style="background-color: ${cellBg}">
          <span class="dist-dot" style="background-color: ${dotBg}; color: ${dotColor}">${grade}</span>
          <span class="dist-count mono" style="color: ${countColor}">${count}</span>
        </div>
      `;
    })
    .join('');

  const rowsHtml = subjects
    .map((subject, idx) => {
      const sSummary = summarize(subject.grades, threshold);
      const sColor = subjectColor(subject.colorName);
      const iconBg = hexToRgba(sColor, 0.15);

      const absences = subject.absences || 0;
      const absenceBadge =
        absences > 0 ? `<span class="absence-pill mono">Н: ${absences}</span>` : '';

      const subInfoHtml = sSummary
        ? `
          <div class="subject-sub">
            <span class="subject-avg mono" style="color: ${gradeColor(sSummary.roundedGrade)}">${formatAverage(
              sSummary.weightedAverage,
            )}</span>
            <span class="dot-sep">•</span>
            <span>${pluralizedCountLabel(sSummary.totalCount, 'оценка', 'оценки', 'оценок')}</span>
            ${absenceBadge}
          </div>
        `
        : `<div class="subject-sub"><span>Нет оценок</span>${absenceBadge}</div>`;

      const rightControls = editMode
        ? `
          <div class="subject-edit-controls">
            <button class="mini-icon-btn" data-action="move-subject-up" data-subject-id="${escapeHtml(subject.id)}" ${
            idx === 0 ? 'disabled' : ''
          } aria-label="Вверх">${iconSvg('chevron.up')}</button>
            <button class="mini-icon-btn" data-action="move-subject-down" data-subject-id="${escapeHtml(subject.id)}" ${
            idx === subjects.length - 1 ? 'disabled' : ''
          } aria-label="Вниз">${iconSvg('chevron.down')}</button>
            <button class="mini-icon-btn" data-action="edit-subject" data-subject-id="${escapeHtml(
              subject.id,
            )}" aria-label="Изменить">${iconSvg('pencil')}</button>
            <button class="mini-icon-btn danger" data-action="delete-subject" data-subject-id="${escapeHtml(
              subject.id,
            )}" aria-label="Удалить">${iconSvg('trash')}</button>
          </div>
        `
        : `
          ${
            sSummary
              ? `<span class="subject-grade-badge filled mono" style="background-color: ${gradeColor(
                  sSummary.roundedGrade,
                )}">${sSummary.roundedGrade}</span>`
              : `<span class="subject-grade-badge empty">—</span>`
          }
          ${iconSvg('chevron.right', 'icon row-chevron')}
        `;

      return `
        <div class="subject-row">
          <button class="subject-row-main" data-action="${
            editMode ? 'edit-subject' : 'open-subject'
          }" data-subject-id="${escapeHtml(subject.id)}">
            <span class="subject-icon-box" style="background-color: ${iconBg}; color: ${sColor}">
              ${iconSvg(subject.symbolName)}
            </span>
            <div class="subject-info">
              <div class="subject-name">${escapeHtml(subject.name)}</div>
              ${subInfoHtml}
            </div>
          </button>
          ${rightControls}
        </div>
      `;
    })
    .join('');

  return `
    <section class="card">
      <div class="overall-top">
        <div>
          <div class="result-label">Общий средний балл</div>
          ${overallValueHtml}
        </div>
        <button class="threshold-pill mono" data-action="open-threshold">
          ${iconSvg('dial.medium')}
          <span>Порог ${formatThreshold(threshold)}</span>
        </button>
      </div>
      <div class="dist-grid">${distHtml}</div>
      <div class="overall-footer-row">
        <span class="overall-caption" style="margin-top: 0;">
          Оценено предметов: ${overall.subjectCountWithGrades} из ${overall.totalSubjectsCount}
        </span>
        <span class="absence-pill mono" style="${
          totalAbsences === 0 ? 'background: var(--bg-fill-tertiary); color: var(--text-secondary);' : ''
        }">Пропуски (Н): ${totalAbsences}</span>
      </div>
    </section>

    <div class="section-header-row">
      <span class="section-heading">Учебные предметы</span>
    </div>

    <section class="subjects-group">
      ${rowsHtml}
    </section>
  `;
}

export function renderConfirmDialog({ title, confirmLabel, destructive = true }) {
  return `
    <div class="confirm-backdrop" data-action="confirm-cancel">
      <div class="confirm-stack" role="dialog" aria-modal="true">
        <div class="confirm-group">
          <div class="confirm-title">${escapeHtml(title)}</div>
          <button class="confirm-btn ${destructive ? 'destructive' : ''}" data-action="confirm-accept">
            ${escapeHtml(confirmLabel)}
          </button>
        </div>
        <div class="confirm-group">
          <button class="confirm-btn cancel" data-action="confirm-cancel">Отмена</button>
        </div>
      </div>
    </div>
  `;
}
