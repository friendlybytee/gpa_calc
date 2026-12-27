import test from 'node:test';
import assert from 'node:assert/strict';
import { AppStore, createDefaultState, sanitizeState } from '../js/store.js';

test('store initializes defaults and handles custom weights', () => {
  const store = new AppStore(createDefaultState());
  assert.equal(store.state.roundingThreshold, 0.60);
  assert.deepEqual(store.getAllAvailableWeights(), [1.0, 1.2, 1.3, 1.5, 2.0, 3.0]);
  assert.equal(store.state.presets.length, 6);
  assert.equal(store.state.profiles.length, 1);
  assert.equal(store.getActiveProfile().name, 'Основной');
  assert.deepEqual(store.state.profileFolders, []);

  store.setRoundingThreshold(0.65);
  assert.equal(store.state.roundingThreshold, 0.65);

  store.addCustomWeight(2.5);
  store.addCustomWeight(1.5); // standard weight, should not duplicate
  assert.deepEqual(store.state.customWeights, [2.5]);
  assert.deepEqual(store.getAllAvailableWeights(), [1.0, 1.2, 1.3, 1.5, 2.0, 2.5, 3.0]);

  store.removeCustomWeight(2.5);
  assert.deepEqual(store.state.customWeights, []);
});

test('store manages quick grades and saves them to subjects in active profile', () => {
  const store = new AppStore(createDefaultState());
  store.addQuickGrade(5, 2.0, 'Контрольная');
  store.addQuickGrade(4, 1.0, null);
  assert.equal(store.state.quickGrades.length, 2);

  const math = store.addSubject({
    name: 'Математика',
    symbolName: 'function',
    colorName: 'blue',
  });
  assert.equal(store.getActiveSubjects().length, 1);

  store.saveGradesToSubject(math.id, store.state.quickGrades, 'append');
  assert.equal(store.getSubject(math.id).grades.length, 2);

  store.saveGradesToSubject(math.id, [store.state.quickGrades[0]], 'replace');
  assert.equal(store.getSubject(math.id).grades.length, 1);
  assert.equal(store.getSubject(math.id).grades[0].value, 5);
});

test('store manages profile folders and profiles with isolated subjects', () => {
  const store = new AppStore(createDefaultState());
  const defaultId = store.getActiveProfile().id;

  const folder9 = store.addProfileFolder('9 класс');
  const folder10 = store.addProfileFolder('10 класс');
  assert.equal(store.state.profileFolders.length, 2);

  // Move folder order
  store.moveProfileFolder(folder10.id, -1);
  assert.equal(store.state.profileFolders[0].id, folder10.id);
  store.moveProfileFolder(folder10.id, 1);
  assert.equal(store.state.profileFolders[0].id, folder9.id);

  // Rename folder
  store.updateProfileFolder(folder9.id, { name: '9А класс' });
  assert.equal(store.getFolder(folder9.id).name, '9А класс');

  // Create profiles inside folder
  const q1 = store.addProfile({ name: '1 четверть', folderId: folder9.id, activate: true });
  assert.equal(store.getActiveProfile().id, q1.id);
  assert.equal(q1.folderId, folder9.id);
  store.addSubject({ name: 'Алгебра' });
  assert.equal(store.getActiveSubjects().length, 1);

  // Switch back to default profile — subjects are isolated, settings are shared
  store.setRoundingThreshold(0.55);
  store.setActiveProfile(defaultId);
  assert.equal(store.getActiveSubjects().length, 0);
  assert.equal(store.state.roundingThreshold, 0.55);

  // Delete folder moves its profiles to unfiled (folderId: null) without deleting them
  store.deleteProfileFolder(folder9.id);
  assert.equal(store.getFolder(folder9.id), null);
  assert.equal(store.getProfile(q1.id).folderId, null);

  // Deleting profile works when >1 profile exists, refuses on the last profile
  assert.equal(store.deleteProfile(q1.id), true);
  assert.equal(store.state.profiles.length, 1);
  assert.equal(store.deleteProfile(defaultId), false);
});

test('store copies profiles (subjects-only vs full copy) with independent IDs', () => {
  const store = new AppStore(createDefaultState());
  const folder = store.addProfileFolder('9 класс');
  const q1 = store.addProfile({ name: '1 четверть', folderId: folder.id, activate: true });
  const phys = store.addSubject({ name: 'Физика', symbolName: 'atom', colorName: 'orange', absences: 4 });
  store.addSubjectGrade(phys.id, 5, 2.0, 'Контрольная');
  store.addSubjectGrade(phys.id, 4, 1.0, null);

  // Subjects-only copy (for next quarter)
  const q2 = store.copyProfile(q1.id, {
    name: '2 четверть',
    folderId: folder.id,
    includeGrades: false,
    activate: true,
  });
  assert.equal(store.getActiveProfile().id, q2.id);
  assert.equal(q2.folderId, folder.id);
  assert.equal(q2.subjects.length, 1);
  assert.equal(q2.subjects[0].name, 'Физика');
  assert.equal(q2.subjects[0].symbolName, 'atom');
  assert.equal(q2.subjects[0].colorName, 'orange');
  assert.notEqual(q2.subjects[0].id, phys.id);
  assert.equal(q2.subjects[0].grades.length, 0);
  assert.equal(q2.subjects[0].absences, 0);

  // Full copy with grades & absences
  const q1Copy = store.copyProfile(q1.id, {
    name: '1 четверть (архив)',
    includeGrades: true,
    activate: false,
  });
  assert.equal(store.getActiveProfile().id, q2.id); // stayed on q2
  assert.equal(q1Copy.subjects.length, 1);
  assert.equal(q1Copy.subjects[0].grades.length, 2);
  assert.equal(q1Copy.subjects[0].absences, 4);
  assert.notEqual(q1Copy.subjects[0].grades[0].id, store.getProfile(q1.id).subjects[0].grades[0].id);
});

test('store clears only grades+absences vs clears entire profile', () => {
  const store = new AppStore(createDefaultState());
  const activeId = store.getActiveProfile().id;
  const s1 = store.addSubject({ name: 'Химия', absences: 3 });
  const s2 = store.addSubject({ name: 'Биология', absences: 1 });
  store.addSubjectGrade(s1.id, 5, 1.0);
  store.addSubjectGrade(s2.id, 4, 2.0);

  // Clear grades only: subjects stay, grades and absences reset to 0
  const clearGradesReport = store.clearProfileGrades(activeId);
  assert.equal(clearGradesReport.clearedSubjectsCount, 2);
  assert.equal(clearGradesReport.clearedGradesCount, 2);
  assert.equal(clearGradesReport.clearedAbsencesCount, 4);
  assert.equal(store.getActiveSubjects().length, 2);
  assert.equal(store.getSubject(s1.id).grades.length, 0);
  assert.equal(store.getSubject(s1.id).absences, 0);
  assert.equal(store.getSubject(s2.id).grades.length, 0);
  assert.equal(store.getSubject(s2.id).absences, 0);

  // Clear entire profile: subjects removed, profile remains
  const clearAllReport = store.clearProfileAll(activeId);
  assert.equal(clearAllReport.removedSubjectsCount, 2);
  assert.equal(store.getActiveSubjects().length, 0);
  assert.equal(store.getActiveProfile().id, activeId);
});

test('store exports and restores v2 full backup and migrates legacy v1 backups', () => {
  const store = new AppStore(createDefaultState());
  store.setRoundingThreshold(0.55);
  store.addCustomWeight(1.75);
  store.addQuickGrade(5, 1.5, 'Самост.');

  const folder = store.addProfileFolder('9 класс');
  store.updateProfile(store.getActiveProfile().id, { name: '1 четверть', folderId: folder.id });
  const phys = store.addSubject({ name: 'Физика', symbolName: 'atom', colorName: 'orange', absences: 2 });
  store.addSubjectGrade(phys.id, 4, 2.0, 'Контрольная');

  const q2 = store.addProfile({ name: '2 четверть', folderId: folder.id, activate: true });
  store.addSubject({ name: 'История' });

  const json = store.exportBackupJson();

  const freshStore = new AppStore(createDefaultState());
  const report = freshStore.importBackupJson(json);
  assert.equal(report.foldersCount, 1);
  assert.equal(report.profilesCount, 2);
  assert.equal(report.subjectsCount, 2);
  assert.equal(report.quickGradesCount, 1);
  assert.equal(freshStore.state.roundingThreshold, 0.55);
  assert.deepEqual(freshStore.state.customWeights, [1.75]);
  assert.equal(freshStore.getActiveProfile().id, q2.id);
  assert.equal(freshStore.getActiveSubjects()[0].name, 'История');
  assert.equal(freshStore.state.profileFolders[0].name, '9 класс');

  // Legacy v1 JSON backup migration
  const v1Backup = JSON.stringify({
    app: 'AvgCalculatorPWA',
    version: 1,
    data: {
      version: 1,
      updatedAt: 1700000000000,
      roundingThreshold: 0.65,
      customWeights: [2.5],
      quickGrades: [{ value: 5, weight: 1 }],
      subjects: [
        {
          id: 's-1',
          name: 'Математика',
          symbolName: 'x.squareroot',
          colorName: 'blue',
          grades: [{ value: 5, weight: 2 }],
          absences: 1,
        },
      ],
    },
  });
  const migratedStore = new AppStore(createDefaultState());
  const v1Report = migratedStore.importBackupJson(v1Backup);
  assert.equal(v1Report.profilesCount, 1);
  assert.equal(v1Report.subjectsCount, 1);
  assert.equal(migratedStore.getActiveProfile().name, 'Основной');
  assert.equal(migratedStore.getActiveSubjects()[0].name, 'Математика');
  assert.equal(migratedStore.getActiveSubjects()[0].absences, 1);
  assert.equal(migratedStore.state.roundingThreshold, 0.65);

  // sanitizeState preserves updatedAt during v1->v2 migration
  const sanitizedV1 = sanitizeState({ updatedAt: 123456, subjects: [{ name: 'Химия', grades: [] }] });
  assert.equal(sanitizedV1.updatedAt, 123456);
  assert.equal(sanitizedV1.profiles[0].subjects[0].name, 'Химия');

  assert.throws(() => freshStore.importBackupJson('not json'));
  assert.throws(() => freshStore.importBackupJson('{"foo":"bar"}'));
});
