const FIELD_MAP = {
  student_nim: 's.nim',
  student_name: 's.name',
  course_code: 'c.code',
  course_name: 'c.name',
  semester: 'e.semester',
  academic_year: 'e.academic_year',
  status: 'e.status',
};

const FILTER_OPERATORS = new Set(['contains', 'startsWith', 'equal', 'between', 'in']);

function parseJsonParam(value, fallback) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function parseListParams(query) {
  const page = Math.max(Number(query.page || 1), 1);
  const pageSize = Math.min(Math.max(Number(query.page_size || query.pageSize || 20), 1), 200);
  const search = (query.search || '').trim();
  const quickStatus = query.quick_status || null;
  const quickSemester = query.quick_semester || null;
  const filters = parseJsonParam(query.filters, []);
  const filterLogic = (query.filter_logic || 'AND').toUpperCase() === 'OR' ? 'OR' : 'AND';
  const sorts = parseJsonParam(query.sorts, []);

  return { page, pageSize, search, quickStatus, quickSemester, filters, filterLogic, sorts };
}

function buildWhereClause({ search, quickStatus, quickSemester, filters, filterLogic }) {
  const values = [];
  const conditions = [];

  if (search) {
    values.push(`%${search}%`);
    const searchParam = `$${values.length}`;
    conditions.push(`(s.nim ILIKE ${searchParam} OR s.name ILIKE ${searchParam} OR c.code ILIKE ${searchParam})`);
  }

  if (quickStatus) {
    values.push(quickStatus);
    conditions.push(`e.status = $${values.length}`);
  }

  if (quickSemester) {
    values.push(quickSemester);
    conditions.push(`e.semester = $${values.length}`);
  }

  const advancedConditions = [];
  for (const filter of filters) {
    if (!filter || !FIELD_MAP[filter.field] || !FILTER_OPERATORS.has(filter.operator)) continue;
    const column = FIELD_MAP[filter.field];

    if (filter.operator === 'contains') {
      values.push(`%${String(filter.value || '').trim()}%`);
      advancedConditions.push(`${column} ILIKE $${values.length}`);
    }

    if (filter.operator === 'startsWith') {
      values.push(`${String(filter.value || '').trim()}%`);
      advancedConditions.push(`${column} ILIKE $${values.length}`);
    }

    if (filter.operator === 'equal') {
      values.push(String(filter.value || '').trim());
      advancedConditions.push(`${column} = $${values.length}`);
    }

    if (filter.operator === 'between') {
      values.push(String(filter.value || '').trim());
      const first = `$${values.length}`;
      values.push(String(filter.valueTo || '').trim());
      const second = `$${values.length}`;
      advancedConditions.push(`${column} BETWEEN ${first} AND ${second}`);
    }

    if (filter.operator === 'in') {
      const rawValues = Array.isArray(filter.value) ? filter.value : String(filter.value || '').split(',');
      const cleaned = rawValues.map((item) => String(item).trim()).filter(Boolean);
      if (!cleaned.length) continue;

      const placeholders = cleaned.map((item) => {
        values.push(item);
        return `$${values.length}`;
      });
      advancedConditions.push(`${column} IN (${placeholders.join(',')})`);
    }
  }

  if (advancedConditions.length) {
    conditions.push(`(${advancedConditions.join(` ${filterLogic} `)})`);
  }

  return {
    values,
    whereSql: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
  };
}

function buildOrderClause(sorts = []) {
  if (!Array.isArray(sorts) || !sorts.length) {
    return 'ORDER BY e.id DESC';
  }

  const orderParts = [];
  for (const sort of sorts) {
    if (!sort || !FIELD_MAP[sort.field]) continue;
    const direction = String(sort.direction || 'ASC').toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    orderParts.push(`${FIELD_MAP[sort.field]} ${direction}`);
  }

  if (!orderParts.length) {
    return 'ORDER BY e.id DESC';
  }

  orderParts.push('e.id DESC');
  return `ORDER BY ${orderParts.join(', ')}`;
}

module.exports = {
  parseListParams,
  buildWhereClause,
  buildOrderClause,
};
