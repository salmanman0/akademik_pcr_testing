require('dotenv').config();
const { pool } = require('../src/db');

const TOTAL_STUDENTS = Number(process.argv[2] || 100000);
const TOTAL_COURSES = Number(process.argv[3] || 1000);
const TOTAL_ENROLLMENTS = Number(process.argv[4] || 5000000);

async function seed() {
  const client = await pool.connect();
  try {
    console.log('Seeding students...');
    await client.query(
      `
      INSERT INTO students (nim, name, email)
      SELECT
        LPAD((10000000 + gs)::text, 8, '0') AS nim,
        'Student ' || gs AS name,
        'student' || gs || '@kampus.test' AS email
      FROM generate_series(1, $1) AS gs
      ON CONFLICT (nim) DO NOTHING
      `,
      [TOTAL_STUDENTS]
    );

    console.log('Seeding courses...');
    await client.query(
      `
      INSERT INTO courses (code, name, credits)
      SELECT
        'IF' || LPAD(gs::text, 3, '0') AS code,
        'Mata Kuliah ' || gs AS name,
        ((gs % 6) + 1)::smallint AS credits
      FROM generate_series(1, $1) AS gs
      ON CONFLICT (code) DO NOTHING
      `,
      [TOTAL_COURSES]
    );

    console.log(`Seeding enrollments (${TOTAL_ENROLLMENTS.toLocaleString('id-ID')} rows)...`);
    await client.query(
      `
      INSERT INTO enrollments (student_id, course_id, academic_year, semester, status)
      SELECT
        ((gs - 1) % $1 + 1)::bigint AS student_id,
        (((gs - 1) / $1)::bigint % $2 + 1)::bigint AS course_id,
        CASE WHEN (gs % 3) = 0 THEN '2024/2025'
             WHEN (gs % 3) = 1 THEN '2025/2026'
             ELSE '2026/2027'
        END AS academic_year,
        CASE WHEN (gs % 2) = 0 THEN 'GENAP'::semester_enum ELSE 'GANJIL'::semester_enum END AS semester,
        (ARRAY['DRAFT','SUBMITTED','APPROVED','REJECTED'])[(gs % 4) + 1]::enrollment_status_enum AS status
      FROM generate_series(1, $3) AS gs
      ON CONFLICT (student_id, course_id, academic_year, semester) DO NOTHING
      `,
      [TOTAL_STUDENTS, TOTAL_COURSES, TOTAL_ENROLLMENTS]
    );

    const count = await client.query('SELECT COUNT(*)::bigint AS total FROM enrollments');
    console.log('Total enrollments saat ini:', count.rows[0].total);
  } catch (error) {
    console.error('Seeder gagal:', error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
