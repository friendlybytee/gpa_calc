import test from 'node:test';
import assert from 'node:assert/strict';
import {
  weightedAverage,
  roundedGrade,
  summarize,
  gradesNeeded,
  recommendations,
  overallSummary,
  parseWeight,
  formatWeight,
  pluralizedGradeNoun,
  createGradeItem,
} from '../js/engine.js';

test('empty grades return null', () => {
  assert.equal(weightedAverage([]), null);
  assert.equal(summarize([], 0.60), null);
});

test('unweighted average', () => {
  const items = [
    createGradeItem({ value: 5, weight: 1.0 }),
    createGradeItem({ value: 4, weight: 1.0 }),
    createGradeItem({ value: 4, weight: 1.0 }),
    createGradeItem({ value: 5, weight: 1.0 }),
  ];
  assert.equal(weightedAverage(items), 4.5);
});

test('weighted average with standard and custom weights', () => {
  const items = [
    createGradeItem({ value: 5, weight: 2.0 }),
    createGradeItem({ value: 4, weight: 1.5 }),
    createGradeItem({ value: 3, weight: 1.2 }),
    createGradeItem({ value: 5, weight: 1.3 }),
    createGradeItem({ value: 4, weight: 3.0 }),
  ];
  const avg = weightedAverage(items);
  assert.ok(Math.abs(avg - 38.1 / 9.0) < 1e-9);
});

test('rounding threshold exact boundary', () => {
  assert.equal(roundedGrade(4.60, 0.60), 5);
  const items = [5, 5, 5, 4, 4].map((value) => createGradeItem({ value }));
  const s = summarize(items, 0.60);
  assert.equal(s.roundedGrade, 5);
  assert.ok(Math.abs(s.weightedAverage - 4.6) < 1e-9);

  assert.equal(roundedGrade(4.60, 0.65), 4);
  assert.equal(roundedGrade(3.50, 0.50), 4);
  assert.equal(roundedGrade(3.49, 0.50), 3);
  assert.equal(roundedGrade(2.0, 0.60), 2);
  assert.equal(roundedGrade(5.0, 0.60), 5);
});

test('grades needed to reach target with standard and weighted', () => {
  const items = [4, 4, 5].map((value) => createGradeItem({ value, weight: 1.0 }));
  const reqStandard = gradesNeeded({
    currentItems: items,
    targetGrade: 5,
    addingGrade: 5,
    weight: 1.0,
    threshold: 0.60,
  });
  assert.equal(reqStandard.countNeeded, 2);
  assert.ok(Math.abs(reqStandard.resultingAverage - 4.6) < 1e-9);

  const reqWeighted = gradesNeeded({
    currentItems: items,
    targetGrade: 5,
    addingGrade: 5,
    weight: 2.0,
    threshold: 0.60,
  });
  assert.equal(reqWeighted.countNeeded, 1);
  assert.ok(Math.abs(reqWeighted.resultingAverage - 4.6) < 1e-9);
});

test('impossible or already reached target returns null', () => {
  const items = [4, 4].map((value) => createGradeItem({ value }));
  assert.equal(
    gradesNeeded({
      currentItems: items,
      targetGrade: 5,
      addingGrade: 4,
      weight: 1.0,
      threshold: 0.60,
    }),
    null,
  );
  assert.equal(
    gradesNeeded({
      currentItems: items,
      targetGrade: 4,
      addingGrade: 5,
      weight: 1.0,
      threshold: 0.60,
    }),
    null,
  );
});

test('recommendations include active weight when distinct from 1.0', () => {
  const items = [4, 4, 5].map((value) => createGradeItem({ value }));
  const recs = recommendations({
    currentItems: items,
    targetGrade: 5,
    threshold: 0.60,
    activeWeight: 2.0,
  });
  assert.equal(recs.length, 2);
  assert.equal(recs[0].weight, 1.0);
  assert.equal(recs[0].countNeeded, 2);
  assert.equal(recs[1].weight, 2.0);
  assert.equal(recs[1].countNeeded, 1);
});

test('overall subjects summary', () => {
  const subjectA = [5, 5, 4].map((value) => createGradeItem({ value }));
  const subjectB = [4, 4, 3].map((value) => createGradeItem({ value }));
  const subjectC = [];

  const overall = overallSummary([subjectA, subjectB, subjectC], 0.60);
  assert.equal(overall.totalSubjectsCount, 3);
  assert.equal(overall.subjectCountWithGrades, 2);
  assert.equal(overall.averageOfRoundedGrades, 4.5);
  assert.equal(overall.gradeDistribution[5], 1);
  assert.equal(overall.gradeDistribution[4], 1);
  assert.equal(overall.gradeDistribution[3], 0);
  assert.equal(overall.gradeDistribution[2], 0);
});

test('formatters and parsing', () => {
  assert.equal(parseWeight('1,5'), 1.5);
  assert.equal(parseWeight('2.25'), 2.25);
  assert.equal(parseWeight('×3'), 3.0);
  assert.equal(parseWeight('0'), null);
  assert.equal(parseWeight('25'), null);
  assert.equal(parseWeight('abc'), null);

  assert.equal(formatWeight(1.0), '1');
  assert.equal(formatWeight(1.5), '1.5');
  assert.equal(formatWeight(1.25), '1.25');

  assert.equal(pluralizedGradeNoun(5, 1), 'пятёрка');
  assert.equal(pluralizedGradeNoun(5, 2), 'пятёрки');
  assert.equal(pluralizedGradeNoun(5, 5), 'пятёрок');
  assert.equal(pluralizedGradeNoun(5, 11), 'пятёрок');
  assert.equal(pluralizedGradeNoun(5, 21), 'пятёрка');
});
