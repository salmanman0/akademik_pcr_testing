require('dotenv').config();
const { pool } = require('../src/db');

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(`
      CREATE TABLE IF NOT EXISTS students (
        id BIGSERIAL PRIMARY KEY,
        nim VARCHAR(12) NOT NULL UNIQUE,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT students_nim_format CHECK (nim ~ '^\\d{8,12}$')
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS courses (
        id BIGSERIAL PRIMARY KEY,
        code VARCHAR(10) NOT NULL UNIQUE,
        name VARCHAR(120) NOT NULL,
        credits SMALLINT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT courses_code_format CHECK (code ~ '^[A-Z]{2,4}[0-9]{3}$'),
        CONSTRAINT courses_credits_range CHECK (credits BETWEEN 1 AND 6)
      );
    `);

    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'semester_enum') THEN
          CREATE TYPE semester_enum AS ENUM ('GANJIL', 'GENAP');
        END IF;
      END$$;
    `);

    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'enrollment_status_enum') THEN
          CREATE TYPE enrollment_status_enum AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');
        END IF;
      END$$;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS enrollments (
        id BIGSERIAL PRIMARY KEY,
        student_id BIGINT NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
        course_id BIGINT NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
        academic_year VARCHAR(9) NOT NULL,
        semester semester_enum NOT NULL,
        status enrollment_status_enum NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
        CONSTRAINT enrollments_academic_year_format CHECK (academic_year ~ '^\\d{4}/\\d{4}$'),
        CONSTRAINT enrollments_unique UNIQUE (student_id, course_id, academic_year, semester)
      );
    `);

    await client.query('CREATE INDEX IF NOT EXISTS idx_students_nim ON students(nim);');
    await client.query('CREATE INDEX IF NOT EXISTS idx_students_name ON students(name);');
    await client.query('CREATE INDEX IF NOT EXISTS idx_courses_code ON courses(code);');
    await client.query('CREATE INDEX IF NOT EXISTS idx_courses_name ON courses(name);');
    await client.query('CREATE INDEX IF NOT EXISTS idx_enrollments_semester ON enrollments(semester);');
    await client.query('CREATE INDEX IF NOT EXISTS idx_enrollments_status ON enrollments(status);');
    await client.query('CREATE INDEX IF NOT EXISTS idx_enrollments_academic_year ON enrollments(academic_year);');
    await client.query('CREATE INDEX IF NOT EXISTS idx_enrollments_student_course ON enrollments(student_id, course_id);');
    await client.query('CREATE INDEX IF NOT EXISTS idx_enrollments_order ON enrollments(academic_year, semester, id);');

    await client.query('COMMIT');
    console.log('Migration completed successfully');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

migrate();
