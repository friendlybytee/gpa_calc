import test from 'node:test';
import assert from 'node:assert/strict';
import { AppStore, createDefaultState } from '../js/store.js';

test('store initializes defaults and handles custom weights', () => {
  const store = new AppStore(createDefaultState());
  assert.equal(store.state.roundingThreshold, 0.60);
  assert.deepEqual(store.getAllAvailableWeights(), [1.0, 1.2, 1.3, 1.5, 2.0, 3.0]);
  assert.equal(store.state.presets.length, 6);

  store.setRoundingThreshold(0.65);
  assert.equal(store.state.roundingThreshold, 0.65);

  store.addCustomWeight(2.5);
  store.addCustomWeight(1.5); // standard weight, should not duplicate
  assert.deepEqual(store.state.customWeights, [2.5]);
  assert.deepEqual(store.getAllAvailableWeights(), [1.0, 1.2, 1.3, 1.5, 2.0, 2.5, 3.0]);

  store.removeCustomWeight(2.5);
  assert.deepEqual(store.state.customWeights, []);
});

test('store manages quick grades and saves them to subjects', () => {
  const store = new AppStore(createDefaultState());
  store.addQuickGrade(5, 2.0, 'Контрольная');
  store.addQuickGrade(4, 1.0, null);
  assert.equal(store.state.quickGrades.length, 2);

  const math = store.addSubject({
    name: 'Математика',
    symbolName: 'function',
    colorName: 'blue',
  });
  assert.equal(store.state.subjects.length, 1);

  store.saveGradesToSubject(math.id, store.state.quickGrades, 'append');
  assert.equal(store.getSubject(math.id).grades.length, 2);

  store.saveGradesToSubject(math.id, [store.state.quickGrades[0]], 'replace');
  assert.equal(store.getSubject(math.id).grades.length, 1);
  assert.equal(store.getSubject(math.id).grades[0].value, 5);
});

test('store exports and restores JSON backup safely', () => {
  const store = new AppStore(createDefaultState());
  store.setRoundingThreshold(0.55);
  store.addCustomWeight(1.75);
  store.addQuickGrade(5, 1.5, 'Самост.');
  const phys = store.addSubject({ name: 'Физика', symbolName: 'atom', colorName: 'orange' });
  store.addSubjectGrade(phys.id, 4, 2.0, 'Контрольная');

  const json = store.exportBackupJson();

  const freshStore = new AppStore(createDefaultState());
  const report = freshStore.importBackupJson(json);
  assert.equal(report.subjectsCount, 1);
  assert.equal(report.quickGradesCount, 1);
  assert.equal(freshStore.state.roundingThreshold, 0.55);
  assert.deepEqual(freshStore.state.customWeights, [1.75]);
  assert.equal(freshStore.state.subjects[0].name, 'Физика');
  assert.equal(freshStore.state.subjects[0].grades.length, 1);

  assert.throws(() => freshStore.importBackupJson('not json'));
  assert.throws(() => freshStore.importBackupJson('{"foo":"bar"}'));
});
