import {
  SUBJECT_CATALOG,
  createGradeItem,
  parseWeight,
  normalizedWeight,
} from './engine.js';

const ZIP_EOCD_SIG = 0x06054b50;
const ZIP_CD_SIG = 0x02014b50;
const ZIP_LOCAL_SIG = 0x04034b50;

const SUMMARY_HEADER_PATTERNS = [
  /^ср\b/i,
  /^средн/i,
  /^итог/i,
  /^триместр/i,
  /^четверт/i,
  /^годов/i,
  /^прогноз/i,
  /^экзамен/i,
  /^пропуск/i,
];

function decodeXmlEntities(str) {
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

async function inflateRaw(compressedBytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Браузер не поддерживает распаковку .xlsx (DecompressionStream).');
  }
  const stream = new Blob([compressedBytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Minimal ZIP reader using Central Directory (handles data descriptors reliably).
 * Returns a Map<string, () => Promise<Uint8Array>>.
 */
export function readZipEntries(arrayBuffer) {
  const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory (scan backwards up to 65KB + 22 bytes)
  const minPos = Math.max(0, bytes.length - 65557);
  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= minPos; i -= 1) {
    if (view.getUint32(i, true) === ZIP_EOCD_SIG) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Файл не является корректным .xlsx (ZIP-архив не найден).');
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const decoder = new TextDecoder('utf-8');
  const entries = new Map();

  let pos = cdOffset;
  for (let idx = 0; idx < totalEntries; idx += 1) {
    if (pos + 46 > bytes.length || view.getUint32(pos, true) !== ZIP_CD_SIG) {
      break;
    }
    const method = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);

    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    entries.set(name, async () => {
      if (localHeaderOffset + 30 > bytes.length || view.getUint32(localHeaderOffset, true) !== ZIP_LOCAL_SIG) {
        throw new Error(`Повреждённая запись ZIP: ${name}`);
      }
      const localNameLen = view.getUint16(localHeaderOffset + 26, true);
      const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
      const slice = bytes.subarray(dataStart, dataStart + compressedSize);

      if (method === 0) return slice;
      if (method === 8) return inflateRaw(slice);
      throw new Error(`Неподдерживаемый метод сжатия ZIP (${method}).`);
    });
  }

  return entries;
}

function parseSharedStringsXml(xml) {
  const strings = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
  let siMatch;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const inner = siMatch[1];
    let combined = '';
    let tMatch;
    tRegex.lastIndex = 0;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      combined += decodeXmlEntities(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function resolveFirstSheetPath(workbookXml, relsXml) {
  const sheetMatch = workbookXml.match(/<sheet\b[^>]*r:id="([^"]+)"/i);
  if (sheetMatch && relsXml) {
    const rId = sheetMatch[1];
    const relRegex = /<Relationship\b[^>]*>/gi;
    let m;
    while ((m = relRegex.exec(relsXml)) !== null) {
      const tag = m[0];
      const idM = tag.match(/\bId="([^"]+)"/i);
      const targetM = tag.match(/\bTarget="([^"]+)"/i);
      if (idM && targetM && idM[1] === rId) {
        let target = targetM[1].replace(/^\/+/, '');
        if (!target.startsWith('xl/')) {
          target = `xl/${target}`;
        }
        return target;
      }
    }
  }
  return 'xl/worksheets/sheet1.xml';
}

function colRefToIndex(ref) {
  const letters = ref.replace(/\d+$/, '').toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i += 1) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1; // 0-based
}

function parseAttr(tag, attrName) {
  const re = new RegExp(`\\b${attrName}="([^"]*)"`, 'i');
  const m = tag.match(re);
  return m ? decodeXmlEntities(m[1]) : null;
}

function parseWorksheetRows(sheetXml, sharedStrings) {
  const rows = [];
  const rowRegex = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

  let rowMatch;
  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    const rowAttrs = rowMatch[1];
    const rowInner = rowMatch[2];
    const rowNumber = Number(parseAttr(rowAttrs, 'r')) || rows.length + 1;
    const cells = new Map();

    let cellMatch;
    cellRegex.lastIndex = 0;
    let fallbackCol = 0;

    while ((cellMatch = cellRegex.exec(rowInner)) !== null) {
      const cAttrs = cellMatch[1];
      const cInner = cellMatch[2] ?? '';
      const ref = parseAttr(cAttrs, 'r');
      const colIndex = ref ? colRefToIndex(ref) : fallbackCol;
      fallbackCol = colIndex + 1;

      const type = parseAttr(cAttrs, 't');
      let value = '';

      if (type === 's') {
        const vMatch = cInner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        if (vMatch) {
          const idx = Number(vMatch[1].trim());
          value = Number.isInteger(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
        }
      } else if (type === 'inlineStr') {
        const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tM;
        while ((tM = tRegex.exec(cInner)) !== null) {
          value += decodeXmlEntities(tM[1]);
        }
      } else if (type === 'str') {
        const vMatch = cInner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        value = vMatch ? decodeXmlEntities(vMatch[1]) : '';
      } else {
        const vMatch = cInner.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        value = vMatch ? decodeXmlEntities(vMatch[1]) : '';
      }

      const trimmed = value.replace(/\u00a0/g, ' ').trim();
      if (trimmed.length > 0) {
        cells.set(colIndex, trimmed);
      }
    }

    if (cells.size > 0) {
      rows.push({ rowNumber, cells });
    }
  }

  return rows;
}

function isSummaryHeaderText(text) {
  const clean = text.trim();
  return SUMMARY_HEADER_PATTERNS.some((re) => re.test(clean));
}

function parseGradeTokenPart(part) {
  const clean = part.trim().replace(/[.;]+$/, '');
  if (!clean) return { type: 'ignore' };

  // Absence marker: Cyrillic Н/н (or Latin H/h)
  if (/^[НнHh]$/.test(clean)) {
    return { type: 'absence' };
  }

  // Grade with optional weight: e.g. 5, 4×2, 5×1.2, 5×1,3
  const m = clean.match(/^([2-5])(?:×(\d+(?:[.,]\d+)?))?$/);
  if (m) {
    const value = Number(m[1]);
    let weight = null;
    if (m[2] !== undefined) {
      const parsed = parseWeight(m[2]);
      weight = parsed !== null ? parsed : 1.0;
    }
    return { type: 'grade', value, weight };
  }

  return { type: 'ignore' };
}

/**
 * Parses a single journal cell into grades[] and absences count.
 * Supports:
 * - plain numbers: "5", "4"
 * - weighted grades: "5✕1,2", "4✕2", "5×1.3", "4x1.5"
 * - slash grades: "4/5✕1,2" (weight applies to both 4 and 5)
 * - absences: "Н"
 * - combined cells: "4 \n Н"
 */
export function parseJournalCell(rawText) {
  const grades = [];
  let absences = 0;
  if (!rawText || typeof rawText !== 'string') {
    return { grades, absences };
  }

  // Normalize NBSP, multiplication signs between grade and weight, and slashes
  const normalized = rawText
    .replace(/\u00a0/g, ' ')
    .replace(/([2-5])\s*[×✕✖xXхХ*]\s*(\d+(?:[.,]\d+)?)/g, '$1×$2')
    .replace(/\s*\/\s*/g, '/')
    .trim();

  if (!normalized) return { grades, absences };

  const tokens = normalized.split(/\s+/);
  for (const token of tokens) {
    if (!token) continue;

    if (token.includes('/')) {
      const parts = token.split('/').map(parseGradeTokenPart);
      const gradeParts = parts.filter((p) => p.type === 'grade');
      const absenceParts = parts.filter((p) => p.type === 'absence');
      absences += absenceParts.length;

      // Trailing weight in "4/5×1.2" applies to earlier unweighted parts in the same slash group
      const lastExplicitWeight =
        gradeParts.length > 0 && gradeParts[gradeParts.length - 1].weight !== null
          ? gradeParts[gradeParts.length - 1].weight
          : null;

      for (const gp of gradeParts) {
        const w = gp.weight !== null ? gp.weight : lastExplicitWeight ?? 1.0;
        grades.push(createGradeItem({ value: gp.value, weight: normalizedWeight(w) }));
      }
      continue;
    }

    const parsed = parseGradeTokenPart(token);
    if (parsed.type === 'absence') {
      absences += 1;
    } else if (parsed.type === 'grade') {
      grades.push(
        createGradeItem({
          value: parsed.value,
          weight: normalizedWeight(parsed.weight ?? 1.0),
        }),
      );
    }
  }

  return { grades, absences };
}

export function matchSubjectTemplate(subjectName) {
  const lower = subjectName.trim().toLowerCase();
  const exact = SUBJECT_CATALOG.find((t) => t.name.toLowerCase() === lower);
  if (exact) return exact;

  // Helpful fuzzy fallbacks for variations in school journal names
  const keywordRules = [
    { test: /алгебр/, name: 'Алгебра' },
    { test: /геометр/, name: 'Геометрия' },
    { test: /вероятност|статистик/, name: 'Вероятность и статистика' },
    { test: /математ/, name: 'Математика' },
    { test: /русск/, name: 'Русский язык' },
    { test: /литератур/, name: 'Литература' },
    { test: /текст/, name: 'Комплексная работа с текстом' },
    { test: /немецк/, name: 'Иностранный язык 2 (немецкий)' },
    { test: /англ|иностран/, name: 'Иностранный язык (английский)' },
    { test: /информат/, name: 'Информатика' },
    { test: /физик/, name: 'Физика' },
    { test: /хими/, name: 'Химия' },
    { test: /биолог/, name: 'Биология' },
    { test: /истор/, name: 'История' },
    { test: /географ/, name: 'География' },
    { test: /обществ/, name: 'Обществознание' },
    { test: /обзр|обж|безопасн/, name: 'ОБЗР' },
    { test: /труд|технолог/, name: 'Труд (технология)' },
    { test: /физкульт|физическая культура/, name: 'Физкультура' },
  ];

  for (const rule of keywordRules) {
    if (rule.test.test(lower)) {
      const found = SUBJECT_CATALOG.find((t) => t.name === rule.name);
      if (found) return found;
    }
  }

  return { name: subjectName, symbolName: 'book.closed.fill', colorName: 'blue' };
}

function isIgnoredRowName(name) {
  const lower = name.trim().toLowerCase();
  return (
    !lower ||
    lower === 'предмет' ||
    lower === 'предметы' ||
    lower === 'итого' ||
    lower === 'всего' ||
    lower.startsWith('средний балл')
  );
}

/**
 * Parses a journal .xlsx file ArrayBuffer into structured subjects with grades & absences.
 */
export async function parseJournalXlsx(arrayBuffer) {
  const entries = readZipEntries(arrayBuffer);
  const decoder = new TextDecoder('utf-8');

  const readText = async (entryName) => {
    const loader = entries.get(entryName);
    if (!loader) return null;
    const bytes = await loader();
    return decoder.decode(bytes);
  };

  const [sharedStringsXml, workbookXml, relsXml] = await Promise.all([
    readText('xl/sharedStrings.xml'),
    readText('xl/workbook.xml'),
    readText('xl/_rels/workbook.xml.rels'),
  ]);

  const sharedStrings = sharedStringsXml ? parseSharedStringsXml(sharedStringsXml) : [];
  const sheetPath = workbookXml
    ? resolveFirstSheetPath(workbookXml, relsXml)
    : 'xl/worksheets/sheet1.xml';

  const sheetXml = (await readText(sheetPath)) ?? (await readText('xl/worksheets/sheet1.xml'));
  if (!sheetXml) {
    throw new Error('В файле .xlsx не найден лист с оценками.');
  }

  const rows = parseWorksheetRows(sheetXml, sharedStrings);
  if (rows.length === 0) {
    throw new Error('Лист Excel пуст.');
  }

  let title = null;
  let summaryStartCol = Infinity;

  // Inspect header rows (rows without a subject in col 0, or explicit header row)
  for (const row of rows) {
    const col0 = row.cells.get(0);
    if (!col0) {
      // Detect summary columns like "СР (без КР)", "Средняя", etc.
      let foundSummaryHeader = false;
      for (const [colIdx, text] of row.cells.entries()) {
        if (isSummaryHeaderText(text)) {
          summaryStartCol = Math.min(summaryStartCol, colIdx);
          foundSummaryHeader = true;
        }
      }
      if (!foundSummaryHeader && !title) {
        // First non-summary text line (e.g. B1: "Черенков Денис Вячеславович · II четверть")
        const firstVal = [...row.cells.values()][0];
        if (firstVal) title = firstVal;
      }
    } else if (isIgnoredRowName(col0)) {
      for (const [colIdx, text] of row.cells.entries()) {
        if (colIdx > 0 && isSummaryHeaderText(text)) {
          summaryStartCol = Math.min(summaryStartCol, colIdx);
        }
      }
    }
  }

  const subjects = [];
  for (const row of rows) {
    const rawName = row.cells.get(0);
    if (!rawName || isIgnoredRowName(rawName)) continue;

    const sortedCols = [...row.cells.keys()]
      .filter((colIdx) => colIdx > 0 && colIdx < summaryStartCol)
      .sort((a, b) => a - b);

    const grades = [];
    let absences = 0;

    for (const colIdx of sortedCols) {
      const cellText = row.cells.get(colIdx);
      const parsed = parseJournalCell(cellText);
      grades.push(...parsed.grades);
      absences += parsed.absences;
    }

    const template = matchSubjectTemplate(rawName);
    subjects.push({
      name: rawName,
      symbolName: template.symbolName,
      colorName: template.colorName,
      grades,
      absences,
    });
  }

  if (subjects.length === 0) {
    throw new Error('Не удалось найти предметы в файле .xlsx.');
  }

  const totalGrades = subjects.reduce((acc, s) => acc + s.grades.length, 0);
  const totalAbsences = subjects.reduce((acc, s) => acc + s.absences, 0);

  return {
    title,
    subjects,
    totalGrades,
    totalAbsences,
  };
}
