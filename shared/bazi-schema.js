// Single authoritative schema definition for both Node and the browser.
// This file is intentionally dependency-free and uses only standard JavaScript.

export const CURRENT_BAZI_SCHEMA_VERSION = 1;
export const SUPPORTED_BAZI_SCHEMA_VERSIONS = [1];

export const CORE_BAZI_FIELDS = ['id', 'input', 'pillars', 'dayMaster', 'wuXing', 'wuXingStats'];

export const CURRENT_BAZI_FIELDS = [
  'id',
  'input',
  'lunar',
  'pillars',
  'dayMaster',
  'wuXing',
  'wuXingStats',
  'wuXingWithHiddenStems',
  'daYun',
  'liuNian',
  'liuYue',
  'seasonalStrength',
  'dayMasterStrength',
  'favorableElements',
  'patternAnalysis',
  'overallInterpretation',
  'boundaries',
  'rules',
  'warnings',
  'computedAt',
];

const OPTIONAL_LATER_FIELDS = CURRENT_BAZI_FIELDS.filter(
  (field) => !CORE_BAZI_FIELDS.includes(field),
);

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function has(record, path) {
  return path in record && record[path] !== undefined;
}

function issue(id, severity, field, message, actual, expected) {
  return { id, severity, field, message, actual, expected };
}

function validateCoreTypes(record, issues) {
  const typeErrors = [];
  const bad = (field, message) => {
    typeErrors.push(field);
    issues.push(
      issue(
        'SCHEMA_TYPE_ERROR',
        'error',
        field,
        message,
        record[field],
        '符合八字记录结构的对象/字符串',
      ),
    );
  };
  if (has(record, 'id') && typeof record.id !== 'string') {
    bad('id', 'id 存在但不是字符串。');
  }
  if (has(record, 'input') && !isRecord(record.input)) {
    bad('input', 'input 存在但不是对象。');
  }
  if (has(record, 'dayMaster')) {
    if (!isRecord(record.dayMaster) || typeof record.dayMaster.gan !== 'string') {
      bad('dayMaster', 'dayMaster 结构或 gan 类型无效。');
    }
  }
  if (has(record, 'pillars')) {
    if (!isRecord(record.pillars)) {
      bad('pillars', 'pillars 存在但不是对象。');
    } else {
      const pillars = record.pillars;
      const pillarOk = ['year', 'month', 'day'].every((key) => isRecord(pillars[key]));
      const hourOk = pillars.hour === null || isRecord(pillars.hour) || pillars.hour === undefined;
      if (!pillarOk || !hourOk) bad('pillars', 'pillars 的 year/month/day/hour 结构无效。');
    }
  }
  if (has(record, 'wuXing') && !isRecord(record.wuXing)) {
    bad('wuXing', 'wuXing 存在但不是对象。');
  }
  if (has(record, 'wuXingStats') && !isRecord(record.wuXingStats)) {
    bad('wuXingStats', 'wuXingStats 存在但不是对象。');
  }
  return typeErrors;
}

function validateOptionalTypes(record, issues) {
  const typeErrors = [];
  const objectFields = [
    'lunar',
    'wuXingWithHiddenStems',
    'daYun',
    'liuNian',
    'liuYue',
    'seasonalStrength',
    'dayMasterStrength',
    'favorableElements',
    'patternAnalysis',
    'overallInterpretation',
    'boundaries',
    'rules',
  ];
  for (const field of objectFields) {
    if (has(record, field) && !isRecord(record[field])) {
      typeErrors.push(field);
      issues.push(
        issue(
          'SCHEMA_TYPE_ERROR',
          'error',
          field,
          `${field} 存在但不是对象。`,
          record[field],
          'object',
        ),
      );
    }
  }
  if (has(record, 'warnings') && !Array.isArray(record.warnings)) {
    typeErrors.push('warnings');
    issues.push(
      issue(
        'SCHEMA_TYPE_ERROR',
        'error',
        'warnings',
        'warnings 存在但不是数组。',
        record.warnings,
        'array',
      ),
    );
  }
  if (has(record, 'computedAt') && typeof record.computedAt !== 'string') {
    typeErrors.push('computedAt');
    issues.push(
      issue(
        'SCHEMA_TYPE_ERROR',
        'error',
        'computedAt',
        'computedAt 存在但不是字符串。',
        record.computedAt,
        'string',
      ),
    );
  }
  return typeErrors;
}

export function inspectBaziHistorySchema(record) {
  const checkedFields = [...CURRENT_BAZI_FIELDS];
  const issues = [];
  const missingFields = [];
  const typeErrors = [];
  const currentVersion = CURRENT_BAZI_SCHEMA_VERSION;
  const supportedVersions = [...SUPPORTED_BAZI_SCHEMA_VERSIONS];
  const emptyResult = (classification, declaredVersion, safeToRead, summary) => ({
    classification,
    declaredVersion,
    currentVersion,
    supportedVersions,
    safeToRead,
    issues,
    missingFields,
    typeErrors,
    checkedFields,
    summary,
  });

  if (!isRecord(record)) {
    issues.push(
      issue(
        'SCHEMA_NOT_OBJECT',
        'error',
        '(root)',
        '历史记录不是对象，无法读取。',
        record,
        'object',
      ),
    );
    return emptyResult('malformed', null, false, '记录不是对象，无法安全读取。');
  }

  const rawVersion = record.schemaVersion;
  let declaredVersion = null;
  if (rawVersion !== undefined) {
    if (typeof rawVersion !== 'number' || !Number.isInteger(rawVersion)) {
      issues.push(
        issue(
          'SCHEMA_VERSION_TYPE',
          'error',
          'schemaVersion',
          'schemaVersion 存在但不是整数。',
          rawVersion,
          '整数版本号',
        ),
      );
      typeErrors.push('schemaVersion');
      return emptyResult('malformed', null, false, 'schemaVersion 类型异常，无法安全读取。');
    }
    declaredVersion = rawVersion;
    if (!supportedVersions.includes(rawVersion)) {
      issues.push(
        issue(
          'SCHEMA_VERSION_UNSUPPORTED',
          'error',
          'schemaVersion',
          '记录声明了当前程序未支持的 schemaVersion。',
          rawVersion,
          `支持版本：${supportedVersions.join(', ')}`,
        ),
      );
    }
  }

  const coreMissing = CORE_BAZI_FIELDS.filter((field) => !has(record, field));
  missingFields.push(...coreMissing);
  for (const field of coreMissing) {
    issues.push(
      issue(
        'SCHEMA_CORE_FIELD_MISSING',
        'error',
        field,
        `缺少核心字段 ${field}。`,
        undefined,
        '存在',
      ),
    );
  }
  typeErrors.push(...validateCoreTypes(record, issues));
  typeErrors.push(...validateOptionalTypes(record, issues));

  if (declaredVersion !== null && !supportedVersions.includes(declaredVersion)) {
    return emptyResult(
      'unsupported-version',
      declaredVersion,
      false,
      '记录版本高于当前程序支持范围，禁止按当前结构静默读取或覆盖。',
    );
  }
  if (typeErrors.length) {
    return emptyResult(
      'malformed',
      declaredVersion,
      false,
      '存在字段类型错误，记录不能按完整结构安全读取。',
    );
  }
  if (coreMissing.length) {
    if (declaredVersion !== null) {
      return emptyResult(
        'malformed',
        declaredVersion,
        false,
        '记录声明了当前版本，但缺少核心字段，不能当作完整当前记录。',
      );
    }
    return emptyResult(
      'legacy-incomplete',
      null,
      false,
      '缺少核心字段，属于无法完整展示的旧记录；未自动补算。',
    );
  }

  if (declaredVersion !== null) {
    const currentMissing = CURRENT_BAZI_FIELDS.filter((field) => !has(record, field));
    missingFields.push(...currentMissing);
    for (const field of currentMissing) {
      issues.push(
        issue(
          'SCHEMA_CURRENT_FIELD_MISSING',
          'warning',
          field,
          `记录声明为当前版本，但缺少字段 ${field}。`,
          undefined,
          '存在',
        ),
      );
    }
    if (currentMissing.length) {
      return emptyResult(
        'malformed',
        declaredVersion,
        false,
        '记录声明为当前版本但字段不完整，不能当作完整当前记录。',
      );
    }
    return emptyResult('current', declaredVersion, true, '记录版本与字段结构符合当前 schema。');
  }

  const missingLater = OPTIONAL_LATER_FIELDS.filter((field) => !has(record, field));
  missingFields.push(...missingLater);
  for (const field of missingLater) {
    issues.push(
      issue(
        'SCHEMA_LATER_FIELD_MISSING',
        'warning',
        field,
        `旧记录没有后续版本字段 ${field}；按兼容性缺字段处理。`,
        undefined,
        '可选',
      ),
    );
  }
  if (missingLater.length) {
    return emptyResult(
      'legacy-partial',
      null,
      true,
      '无版本标记的旧记录，核心字段可读但缺少部分后续字段；不自动补算。',
    );
  }
  return emptyResult(
    'legacy-compatible',
    null,
    true,
    '无版本标记，但当前读取流程所需的数据字段齐全；不伪造版本号。',
  );
}

export function checkBaziRecordForRead(record) {
  const schema = inspectBaziHistorySchema(record);
  if (!schema.safeToRead) {
    let reason = schema.summary;
    if (schema.classification === 'unsupported-version') {
      reason = '这条记录的 schemaVersion 不在当前程序支持范围内，不会按旧结构读取或覆盖它。';
    } else if (schema.classification === 'legacy-incomplete') {
      reason = '这条记录缺少核心四柱/日主结构，无法安全展示；不会自动重算。';
    } else if (schema.classification === 'malformed') {
      reason = '这条记录结构损坏或字段类型异常，无法安全展示；不会自动重算。';
    }
    return { safe: false, reason, schema };
  }
  return { safe: true, reason: null, schema };
}

export function isBaziChartSchemaCurrent(chart) {
  return inspectBaziHistorySchema(chart).classification === 'current';
}
