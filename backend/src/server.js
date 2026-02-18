const express = require('express');
const cors = require('cors');
const { stringify } = require('csv-stringify');
const QueryStream = require('pg-query-stream');
const { pipeline } = require('stream');
const { pool } = require('./db');
const { createPayloadSchema, updatePayloadSchema } = require('./validation');
const { parseListParams, buildWhereClause, buildOrderClause } = require('./query');

require('dotenv').config();

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', async (_req, res) => {
  const result = await pool.query('SELECT NOW() as now');
  res.json({ ok: true, now: result.rows[0].now });
});

app.get('/api/enrollments', async (req, res, next) => {
  try {
    const { page, pageSize, search, quickStatus, quickSemester, filters, filterLogic, sorts } = parseListParams(req.query);
    const { values, whereSql } = buildWhereClause({ search, quickStatus, quickSemester, filters, filterLogic });
    const orderSql = buildOrderClause(sorts);

    const offset = (page - 1) * pageSize;
    const listValues = [...values, pageSize, offset];

    const baseSelect = `
      FROM enrollments e
      JOIN students s ON s.id = e.student_id
      JOIN courses c ON c.id = e.course_id
      ${whereSql}
    `;

    const listSql = `
      SELECT
        e.id,
        s.nim as student_nim,
        s.name as student_name,
        s.email as student_email,
        c.code as course_code,
        c.name as course_name,
        c.credits as course_credits,
        e.semester,
        e.academic_year,
        e.status,
        e.created_at,
        e.updated_at
      ${baseSelect}
      ${orderSql}
      LIMIT $${values.length + 1}
      OFFSET $${values.length + 2}
    `;

    const countSql = `SELECT COUNT(*)::bigint as total ${baseSelect}`;

    const [listResult, countResult] = await Promise.all([
      pool.query(listSql, listValues),
      pool.query(countSql, values),
    ]);

    const total = Number(countResult.rows[0].total);
    res.json({
      data: listResult.rows,
      meta: {
        page,
        page_size: pageSize,
        total,
        total_pages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/enrollments', async (req, res, next) => {
  const parsed = createPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({ message: 'Payload tidak valid', errors: parsed.error.flatten() });
  }

  const client = await pool.connect();
  try {
    const { student, course, enrollment } = parsed.data;

    await client.query('BEGIN');

    const studentResult = await client.query(
      `
      INSERT INTO students (nim, name, email)
      VALUES ($1, $2, $3)
      ON CONFLICT (nim)
      DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, updated_at = NOW()
      RETURNING id, nim, name, email
      `,
      [student.nim, student.name, student.email]
    );

    const courseResult = await client.query(
      `
      INSERT INTO courses (code, name, credits)
      VALUES ($1, $2, $3)
      ON CONFLICT (code)
      DO UPDATE SET name = EXCLUDED.name, credits = EXCLUDED.credits, updated_at = NOW()
      RETURNING id, code, name, credits
      `,
      [course.code, course.name, course.credits]
    );

    const enrollmentResult = await client.query(
      `
      INSERT INTO enrollments (student_id, course_id, academic_year, semester, status)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
      `,
      [
        studentResult.rows[0].id,
        courseResult.rows[0].id,
        enrollment.academic_year,
        enrollment.semester,
        enrollment.status,
      ]
    );

    await client.query('COMMIT');

    res.status(201).json({
      message: 'KRS berhasil dibuat',
      data: {
        student: studentResult.rows[0],
        course: courseResult.rows[0],
        enrollment: enrollmentResult.rows[0],
      },
    });
  } catch (error) {
    await client.query('ROLLBACK');

    if (error.code === '23505') {
      return res.status(409).json({ message: 'Data duplikat melanggar unique constraint', detail: error.detail });
    }

    next(error);
  } finally {
    client.release();
  }
});

app.put('/api/enrollments/:id', async (req, res, next) => {
  const enrollmentId = Number(req.params.id);
  if (!Number.isInteger(enrollmentId) || enrollmentId <= 0) {
    return res.status(400).json({ message: 'ID enrollment tidak valid' });
  }

  const parsed = updatePayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({ message: 'Payload update tidak valid', errors: parsed.error.flatten() });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query('SELECT * FROM enrollments WHERE id = $1', [enrollmentId]);
    if (!existing.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Enrollment tidak ditemukan' });
    }

    const current = existing.rows[0];

    if (parsed.data.student) {
      const fields = [];
      const values = [];
      let idx = 1;
      for (const key of ['nim', 'name', 'email']) {
        if (typeof parsed.data.student[key] !== 'undefined') {
          fields.push(`${key} = $${idx}`);
          values.push(parsed.data.student[key]);
          idx += 1;
        }
      }
      if (fields.length) {
        values.push(current.student_id);
        await client.query(`UPDATE students SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${idx}`, values);
      }
    }

    if (parsed.data.course) {
      const fields = [];
      const values = [];
      let idx = 1;
      for (const key of ['code', 'name', 'credits']) {
        if (typeof parsed.data.course[key] !== 'undefined') {
          fields.push(`${key} = $${idx}`);
          values.push(parsed.data.course[key]);
          idx += 1;
        }
      }
      if (fields.length) {
        values.push(current.course_id);
        await client.query(`UPDATE courses SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${idx}`, values);
      }
    }

    if (parsed.data.enrollment) {
      const fields = [];
      const values = [];
      let idx = 1;
      for (const key of ['academic_year', 'semester', 'status']) {
        if (typeof parsed.data.enrollment[key] !== 'undefined') {
          fields.push(`${key} = $${idx}`);
          values.push(parsed.data.enrollment[key]);
          idx += 1;
        }
      }
      if (fields.length) {
        values.push(enrollmentId);
        await client.query(`UPDATE enrollments SET ${fields.join(', ')}, updated_at = NOW() WHERE id = $${idx}`, values);
      }
    }

    const refreshed = await client.query(
      `
      SELECT
        e.id,
        s.nim as student_nim,
        s.name as student_name,
        s.email as student_email,
        c.code as course_code,
        c.name as course_name,
        c.credits as course_credits,
        e.semester,
        e.academic_year,
        e.status,
        e.created_at,
        e.updated_at
      FROM enrollments e
      JOIN students s ON s.id = e.student_id
      JOIN courses c ON c.id = e.course_id
      WHERE e.id = $1
      `,
      [enrollmentId]
    );

    await client.query('COMMIT');
    res.json({ message: 'Enrollment berhasil diperbarui', data: refreshed.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');

    if (error.code === '23505') {
      return res.status(409).json({ message: 'Data update duplikat melanggar unique constraint', detail: error.detail });
    }

    next(error);
  } finally {
    client.release();
  }
});

app.delete('/api/enrollments/:id', async (req, res, next) => {
  try {
    const enrollmentId = Number(req.params.id);
    if (!Number.isInteger(enrollmentId) || enrollmentId <= 0) {
      return res.status(400).json({ message: 'ID enrollment tidak valid' });
    }

    const result = await pool.query('DELETE FROM enrollments WHERE id = $1 RETURNING id', [enrollmentId]);
    if (!result.rows.length) {
      return res.status(404).json({ message: 'Enrollment tidak ditemukan' });
    }

    res.json({ message: 'Enrollment berhasil dihapus (hard delete)' });
  } catch (error) {
    next(error);
  }
});

app.get('/api/enrollments/export.csv', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { search, quickStatus, quickSemester, filters, filterLogic, sorts } = parseListParams(req.query);
    const { values, whereSql } = buildWhereClause({ search, quickStatus, quickSemester, filters, filterLogic });
    const orderSql = buildOrderClause(sorts);

    const sql = `
      SELECT
        s.nim as student_nim,
        s.name as student_name,
        c.code as course_code,
        c.name as course_name,
        e.semester,
        e.academic_year,
        e.status
      FROM enrollments e
      JOIN students s ON s.id = e.student_id
      JOIN courses c ON c.id = e.course_id
      ${whereSql}
      ${orderSql}
    `;

    const queryStream = new QueryStream(sql, values, { batchSize: 10000 });
    const dbStream = client.query(queryStream);

    const csvStream = stringify({
      header: true,
      columns: [
        'student_nim',
        'student_name',
        'course_code',
        'course_name',
        'semester',
        'academic_year',
        'status',
      ],
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="enrollments_export_${Date.now()}.csv"`);

    pipeline(dbStream, csvStream, res, (err) => {
      client.release();
      if (err && !res.headersSent) {
        next(err);
      }
    });
  } catch (error) {
    client.release();
    next(error);
  }
});

app.use((error, _req, res, _next) => {
  console.error('[API ERROR]', error);
  res.status(500).json({
    message: 'Terjadi kesalahan pada server',
    detail: process.env.NODE_ENV === 'production' ? undefined : error.message,
  });
});

app.listen(PORT, () => {
  console.log(`Backend running at http://localhost:${PORT}`);
});
