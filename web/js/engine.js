export const STANDARD_WEIGHTS = Object.freeze([1.0, 1.2, 1.3, 1.5, 2.0, 3.0]);
export const COMMON_THRESHOLDS = Object.freeze([0.50, 0.55, 0.60, 0.65, 0.70, 0.75]);
export const DEFAULT_THRESHOLD = 0.60;
export const MIN_THRESHOLD = 0.01;
export const MAX_THRESHOLD = 0.99;
export const EPSILON = 1e-9;

export const GRADE_COLORS = Object.freeze({
  5: '#24AB5C',
  4: '#267AEB',
  3: '#EB851A',
  2: '#DE383D',
});

export const SUBJECT_COLORS = Object.freeze([
  { id: 'blue', hex: '#297AF5', name: 'Синий' },
  { id: 'indigo', hex: '#5957D6', name: 'Индиго' },
  { id: 'purple', hex: '#A152DE', name: 'Фиолетовый' },
  { id: 'pink', hex: '#E64585', name: 'Розовый' },
  { id: 'red', hex: '#E03D3D', name: 'Красный' },
  { id: 'orange', hex: '#F28724', name: 'Оранжевый' },
  { id: 'teal', hex: '#1AA3B8', name: 'Бирюзовый' },
  { id: 'green', hex: '#29AB63', name: 'Зелёный' },
]);

export const SUBJECT_CATALOG = Object.freeze([
  { name: 'Математика', symbolName: 'function', colorName: 'blue' },
  { name: 'Алгебра', symbolName: 'x.squareroot', colorName: 'indigo' },
  { name: 'Геометрия', symbolName: 'triangle.fill', colorName: 'teal' },
  { name: 'Вероятность и статистика', symbolName: 'chart.bar.fill', colorName: 'purple' },
  { name: 'Русский язык', symbolName: 'textformat.abc', colorName: 'red' },
  { name: 'Литература', symbolName: 'book.fill', colorName: 'purple' },
  { name: 'Комплексная работа с текстом', symbolName: 'doc.text.fill', colorName: 'blue' },
  { name: 'Английский язык', symbolName: 'globe.europe.africa.fill', colorName: 'pink' },
  { name: 'Иностранный язык (английский)', symbolName: 'globe.europe.africa.fill', colorName: 'pink' },
  { name: 'Иностранный язык 2 (немецкий)', symbolName: 'bubble.left.and.bubble.right.fill', colorName: 'indigo' },
  { name: 'Физика', symbolName: 'atom', colorName: 'orange' },
  { name: 'Информатика', symbolName: 'chevron.left.forwardslash.chevron.right', colorName: 'indigo' },
  { name: 'Химия', symbolName: 'flask.fill', colorName: 'green' },
  { name: 'Биология', symbolName: 'leaf.fill', colorName: 'green' },
  { name: 'История', symbolName: 'building.columns.fill', colorName: 'orange' },
  { name: 'География', symbolName: 'map.fill', colorName: 'teal' },
  { name: 'Обществознание', symbolName: 'person.3.fill', colorName: 'blue' },
  { name: 'ОБЗР', symbolName: 'shield.fill', colorName: 'red' },
  { name: 'Труд (технология)', symbolName: 'wrench.and.screwdriver.fill', colorName: 'orange' },
  { name: 'Физкультура', symbolName: 'figure.run', colorName: 'green' },
]);

export const AVAILABLE_SUBJECT_SYMBOLS = Object.freeze([
  'book.closed.fill',
  'function',
  'x.squareroot',
  'triangle.fill',
  'chart.bar.fill',
  'textformat.abc',
  'book.fill',
  'doc.text.fill',
  'globe.europe.africa.fill',
  'bubble.left.and.bubble.right.fill',
  'atom',
  'chevron.left.forwardslash.chevron.right',
  'flask.fill',
  'leaf.fill',
  'building.columns.fill',
  'map.fill',
  'person.3.fill',
  'shield.fill',
  'wrench.and.screwdriver.fill',
  'music.note',
  'paintbrush.fill',
  'figure.run',
  'graduationcap.fill',
]);

export const PRESET_SYMBOLS = Object.freeze([
  'house.fill',
  'pencil.and.list.clipboard',
  'doc.text.magnifyingglass',
  'star.circle.fill',
  'bolt.fill',
  'checkmark.circle.fill',
  'flame.fill',
  'book.fill',
  'testtube.2',
  'graduationcap.fill',
]);

export function gradeColor(grade) {
  return GRADE_COLORS[grade] ?? GRADE_COLORS[2];
}

export function subjectColor(colorName) {
  return SUBJECT_COLORS.find((c) => c.id === colorName)?.hex ?? SUBJECT_COLORS[0].hex;
}

export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function createGradeItem({
  id = generateId(),
  value,
  weight = 1.0,
  label = null,
  createdAt = Date.now(),
}) {
  const numValue = Math.round(Number(value));
  const clampedValue = Math.min(5, Math.max(2, Number.isFinite(numValue) ? numValue : 2));
  const numWeight = Number(weight);
  const clampedWeight = Number.isFinite(numWeight) && numWeight > 0 ? normalizedWeight(numWeight) : 1.0;
  const cleanLabel = typeof label === 'string' && label.trim().length > 0 ? label.trim() : null;
  return {
    id: String(id),
    value: clampedValue,
    weight: clampedWeight,
    label: cleanLabel,
    createdAt: Number.isFinite(Number(createdAt)) ? Number(createdAt) : Date.now(),
  };
}

export function defaultPresets() {
  return [
    {
      id: generateId(),
      title: 'ДЗ',
      kind: 'weightProfile',
      gradeValue: null,
      weight: 1.0,
      symbolName: 'house.fill',
      sortOrder: 0,
    },
    {
      id: generateId(),
      title: 'Самост.',
      kind: 'weightProfile',
      gradeValue: null,
      weight: 1.5,
      symbolName: 'pencil.and.list.clipboard',
      sortOrder: 1,
    },
    {
      id: generateId(),
      title: 'Контрольная',
      kind: 'weightProfile',
      gradeValue: null,
      weight: 2.0,
      symbolName: 'doc.text.magnifyingglass',
      sortOrder: 2,
    },
    {
      id: generateId(),
      title: 'Итоговая',
      kind: 'weightProfile',
      gradeValue: null,
      weight: 3.0,
      symbolName: 'star.circle.fill',
      sortOrder: 3,
    },
    {
      id: generateId(),
      title: '5 ×2',
      kind: 'quickGrade',
      gradeValue: 5,
      weight: 2.0,
      symbolName: 'bolt.fill',
      sortOrder: 4,
    },
    {
      id: generateId(),
      title: '4 ×1.5',
      kind: 'quickGrade',
      gradeValue: 4,
      weight: 1.5,
      symbolName: 'bolt.fill',
      sortOrder: 5,
    },
  ];
}

export function clampedThreshold(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return DEFAULT_THRESHOLD;
  const clamped = Math.min(MAX_THRESHOLD, Math.max(MIN_THRESHOLD, num));
  return Math.round(clamped * 100) / 100;
}

export function normalizedWeight(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 1.0;
  const clamped = Math.min(20.0, Math.max(0.1, num));
  return Math.round(clamped * 100) / 100;
}

export function weightedAverage(items) {
  if (!Array.isArray(items) || items.length === 0) return null;
  let weightedSum = 0.0;
  let totalWeight = 0.0;
  for (const item of items) {
    if (!item || !(item.weight > 0)) continue;
    weightedSum += Number(item.value) * Number(item.weight);
    totalWeight += Number(item.weight);
  }
  if (!(totalWeight > 0)) return null;
  return weightedSum / totalWeight;
}

export function roundedGrade(average, threshold) {
  const t = clampedThreshold(threshold);
  if (average + EPSILON >= 5.0) return 5;
  if (average <= 2.0) return 2;

  const base = Math.floor(average);
  const fractional = average - base;
  if (fractional + EPSILON >= t) {
    return Math.min(5, Math.max(2, base + 1));
  }
  return Math.min(5, Math.max(2, base));
}

export function requiredAverage(targetGrade, threshold) {
  const clampedGrade = Math.min(5, Math.max(2, Math.round(targetGrade)));
  if (clampedGrade <= 2) return 2.0;
  return clampedGrade - 1 + clampedThreshold(threshold);
}

export function summarize(items, threshold) {
  const avg = weightedAverage(items);
  if (avg === null) return null;
  const t = clampedThreshold(threshold);
  const rounded = roundedGrade(avg, t);
  const totalWeight = items.reduce((acc, item) => acc + Math.max(0, Number(item.weight) || 0), 0);

  const nextGrade = rounded < 5 ? rounded + 1 : null;
  const requiredAverageForNextGrade = nextGrade !== null ? requiredAverage(nextGrade, t) : null;
  const distanceToNextGrade =
    requiredAverageForNextGrade !== null ? Math.max(0.0, requiredAverageForNextGrade - avg) : null;

  const marginAboveCurrentThreshold =
    rounded > 2 ? Math.max(0.0, avg - requiredAverage(rounded, t)) : null;

  return {
    weightedAverage: avg,
    roundedGrade: rounded,
    totalCount: items.length,
    totalWeight,
    threshold: t,
    nextGrade,
    requiredAverageForNextGrade,
    distanceToNextGrade,
    marginAboveCurrentThreshold,
  };
}

export function gradesNeeded({
  currentItems,
  targetGrade,
  addingGrade,
  weight,
  threshold,
  maxCount = 99,
}) {
  if (!Array.isArray(currentItems) || currentItems.length === 0) return null;
  if (targetGrade < 3 || targetGrade > 5 || addingGrade < 2 || addingGrade > 5 || !(weight > 0)) {
    return null;
  }

  const t = clampedThreshold(threshold);
  const currentSum = currentItems.reduce((acc, item) => acc + Number(item.value) * Number(item.weight), 0);
  const currentWeight = currentItems.reduce((acc, item) => acc + Number(item.weight), 0);
  if (!(currentWeight > 0)) return null;

  const currentAverage = currentSum / currentWeight;
  const req = requiredAverage(targetGrade, t);

  if (currentAverage + EPSILON >= req) {
    return null;
  }

  const g = Number(addingGrade);
  if (!(g - req > EPSILON)) {
    return null;
  }

  const numerator = req * currentWeight - currentSum;
  const denominator = weight * (g - req);
  let count = Math.max(1, Math.ceil((numerator - EPSILON) / denominator));

  while (count > 1) {
    const prevAvg = (currentSum + (count - 1) * g * weight) / (currentWeight + (count - 1) * weight);
    if (prevAvg + EPSILON >= req) {
      count -= 1;
    } else {
      break;
    }
  }

  while (count <= maxCount) {
    const candidateAvg = (currentSum + count * g * weight) / (currentWeight + count * weight);
    if (candidateAvg + EPSILON >= req) {
      return {
        id: `${targetGrade}-${addingGrade}-${weight.toFixed(4)}`,
        targetGrade,
        gradeToAdd: addingGrade,
        weight,
        countNeeded: count,
        resultingAverage: candidateAvg,
      };
    }
    count += 1;
  }

  return null;
}

export function recommendations({ currentItems, targetGrade, threshold, activeWeight }) {
  if (!Array.isArray(currentItems) || currentItems.length === 0 || targetGrade < 3 || targetGrade > 5) {
    return [];
  }

  const results = [];
  const candidateGrades = targetGrade <= 4 ? [5, 4] : [5];
  const normalizedActive = normalizedWeight(activeWeight);
  const hasDistinctActiveWeight = Math.abs(normalizedActive - 1.0) > 1e-4;

  for (const grade of candidateGrades) {
    const standardReq = gradesNeeded({
      currentItems,
      targetGrade,
      addingGrade: grade,
      weight: 1.0,
      threshold,
    });
    if (standardReq) {
      results.push(standardReq);
    }

    if (hasDistinctActiveWeight) {
      const weightedReq = gradesNeeded({
        currentItems,
        targetGrade,
        addingGrade: grade,
        weight: normalizedActive,
        threshold,
      });
      if (weightedReq) {
        results.push(weightedReq);
      }
    }
  }

  return results;
}

export function availableTargetGrades(summary) {
  if (!summary || summary.roundedGrade >= 5) return [];
  const targets = [];
  for (let g = summary.roundedGrade + 1; g <= 5; g += 1) {
    targets.push(g);
  }
  return targets;
}

export function overallSummary(subjectGradesList, threshold) {
  const roundedGrades = [];
  const exactAverages = [];
  const gradeDistribution = { 5: 0, 4: 0, 3: 0, 2: 0 };

  for (const items of subjectGradesList) {
    const s = summarize(items, threshold);
    if (s) {
      roundedGrades.push(s.roundedGrade);
      exactAverages.push(s.weightedAverage);
      gradeDistribution[s.roundedGrade] = (gradeDistribution[s.roundedGrade] ?? 0) + 1;
    }
  }

  const averageOfRoundedGrades =
    roundedGrades.length === 0
      ? null
      : roundedGrades.reduce((a, b) => a + b, 0) / roundedGrades.length;
  const averageOfExactAverages =
    exactAverages.length === 0
      ? null
      : exactAverages.reduce((a, b) => a + b, 0) / exactAverages.length;

  return {
    subjectCountWithGrades: roundedGrades.length,
    totalSubjectsCount: subjectGradesList.length,
    averageOfRoundedGrades,
    averageOfExactAverages,
    gradeDistribution,
  };
}

export function formatAverage(value) {
  return Number(value).toFixed(2);
}

export function formatThreshold(value) {
  return clampedThreshold(value).toFixed(2);
}

export function formatWeight(weight) {
  const rounded = Math.round(Number(weight) * 100) / 100;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-6) {
    return String(Math.round(rounded));
  }
  const oneDecimal = Math.round(rounded * 10) / 10;
  if (Math.abs(rounded - oneDecimal) < 1e-6) {
    return rounded.toFixed(1);
  }
  return rounded.toFixed(2);
}

export function parseWeight(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .trim()
    .replace(/,/g, '.')
    .replace(/[×xXхХ]/g, '');
  if (!cleaned) return null;
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0.1 || value > 20.0) {
    return null;
  }
  return normalizedWeight(value);
}

export function pluralizeRussian(count, one, few, many) {
  const absCount = Math.abs(count);
  const mod100 = absCount % 100;
  const mod10 = absCount % 10;
  if (mod100 >= 11 && mod100 <= 14) {
    return many;
  }
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}

export function pluralizedGradeNoun(grade, count) {
  const forms = {
    5: ['пятёрка', 'пятёрки', 'пятёрок'],
    4: ['четвёрка', 'четвёрки', 'четвёрок'],
    3: ['тройка', 'тройки', 'троек'],
    2: ['двойка', 'двойки', 'двоек'],
  }[grade] ?? ['оценка', 'оценки', 'оценок'];
  return pluralizeRussian(count, forms[0], forms[1], forms[2]);
}

export function pluralizedCountLabel(count, one, few, many) {
  return `${count} ${pluralizeRussian(count, one, few, many)}`;
}
