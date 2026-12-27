import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJournalCell, matchSubjectTemplate } from '../js/xlsx.js';
import { AppStore, createDefaultState } from '../js/store.js';

test('parseJournalCell handles plain grades, weighted grades, slash grades, and absences', () => {
  const plain = parseJournalCell('5');
  assert.equal(plain.absences, 0);
  assert.equal(plain.grades.length, 1);
  assert.equal(plain.grades[0].value, 5);
  assert.equal(plain.grades[0].weight, 1.0);

  const weighted = parseJournalCell('5✕1,2');
  assert.equal(weighted.absences, 0);
  assert.equal(weighted.grades.length, 1);
  assert.equal(weighted.grades[0].value, 5);
  assert.equal(weighted.grades[0].weight, 1.2);

  const slash = parseJournalCell('4/5✕1,2');
  assert.equal(slash.absences, 0);
  assert.equal(slash.grades.length, 2);
  assert.deepEqual(
    slash.grades.map((g) => [g.value, g.weight]),
    [
      [4, 1.2],
      [5, 1.2],
    ],
  );

  const distinctSlash = parseJournalCell('4✕1,2/5✕2');
  assert.deepEqual(
    distinctSlash.grades.map((g) => [g.value, g.weight]),
    [
      [4, 1.2],
      [5, 2.0],
    ],
  );

  const absenceOnly = parseJournalCell('Н');
  assert.equal(absenceOnly.absences, 1);
  assert.equal(absenceOnly.grades.length, 0);

  const combined = parseJournalCell('4 \n                                    \n                                    Н');
  assert.equal(combined.absences, 1);
  assert.equal(combined.grades.length, 1);
  assert.equal(combined.grades[0].value, 4);
  assert.equal(combined.grades[0].weight, 1.0);

  const nbsp = parseJournalCell('\u00a0');
  assert.equal(nbsp.absences, 0);
  assert.equal(nbsp.grades.length, 0);
});

test('matchSubjectTemplate resolves exact and fuzzy Russian school subjects', () => {
  assert.equal(matchSubjectTemplate('Вероятность и статистика').symbolName, 'chart.bar.fill');
  assert.equal(matchSubjectTemplate('ОБЗР').symbolName, 'shield.fill');
  assert.equal(matchSubjectTemplate('Труд (технология)').symbolName, 'wrench.and.screwdriver.fill');
  assert.equal(matchSubjectTemplate('Комплексная работа с текстом').symbolName, 'doc.text.fill');
  assert.equal(matchSubjectTemplate('Физкультура').symbolName, 'figure.run');
  assert.equal(matchSubjectTemplate('Неизвестный факультатив').symbolName, 'book.closed.fill');
});

test('store handles subject absences and journal import (replace, append, and new profile) plus backup', () => {
  const store = new AppStore(createDefaultState());
  const imported1 = store.importJournalSubjects(
    [
      {
        name: 'Алгебра',
        symbolName: 'x.squareroot',
        colorName: 'indigo',
        grades: [{ value: 5, weight: 1.0 }, { value: 4, weight: 2.0 }],
        absences: 3,
      },
      {
        name: 'Комплексная работа с текстом',
        symbolName: 'doc.text.fill',
        colorName: 'blue',
        grades: [],
        absences: 1,
      },
    ],
    'replace',
  );

  assert.equal(imported1.createdSubjects, 2);
  assert.equal(imported1.updatedSubjects, 0);
  assert.equal(imported1.totalGrades, 2);
  assert.equal(imported1.totalAbsences, 4);
  assert.equal(store.getActiveSubjects()[0].absences, 3);

  store.adjustSubjectAbsences(store.getActiveSubjects()[0].id, 2);
  assert.equal(store.getActiveSubjects()[0].absences, 5);
  store.adjustSubjectAbsences(store.getActiveSubjects()[0].id, -10);
  assert.equal(store.getActiveSubjects()[0].absences, 0);

  // Append mode adds grades and absences to matching subject (case-insensitive)
  const imported2 = store.importJournalSubjects(
    [
      {
        name: 'алгебра',
        symbolName: 'x.squareroot',
        colorName: 'indigo',
        grades: [{ value: 5, weight: 1.5 }],
        absences: 2,
      },
    ],
    'append',
  );
  assert.equal(imported2.createdSubjects, 0);
  assert.equal(imported2.updatedSubjects, 1);
  assert.equal(store.getActiveSubjects()[0].grades.length, 3);
  assert.equal(store.getActiveSubjects()[0].absences, 2);

  // Import into a brand-new profile inside a folder
  const folder = store.addProfileFolder('9 класс');
  const imported3 = store.importJournalSubjects(
    [
      {
        name: 'Физика',
        symbolName: 'atom',
        colorName: 'orange',
        grades: [{ value: 5, weight: 1.0 }],
        absences: 1,
      },
    ],
    'replace',
    {
      createNewProfile: {
        name: '3 четверть',
        folderId: folder.id,
        activate: true,
      },
    },
  );
  assert.equal(imported3.createdProfile, true);
  assert.equal(imported3.profileName, '3 четверть');
  assert.equal(store.getActiveProfile().name, '3 четверть');
  assert.equal(store.getActiveProfile().folderId, folder.id);
  assert.equal(store.getActiveSubjects().length, 1);
  assert.equal(store.getActiveSubjects()[0].name, 'Физика');

  // Backup preserves all profiles, folders, and absences
  const backup = store.exportBackupJson();
  const restored = new AppStore(createDefaultState());
  restored.importBackupJson(backup);
  assert.equal(restored.state.profiles.length, 2);
  assert.equal(restored.state.profileFolders.length, 1);
  assert.equal(restored.state.profiles[0].subjects[0].absences, 2);
  assert.equal(restored.state.profiles[0].subjects[1].absences, 1);
  assert.equal(restored.getActiveSubjects()[0].name, 'Физика');
  assert.equal(restored.getActiveSubjects()[0].absences, 1);
});
