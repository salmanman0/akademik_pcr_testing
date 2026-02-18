# Single Page CRUD Akademik (KRS)

Implementasi full stack sesuai instruksi tes teknis:
- Frontend: React + Vite (`frontend/`)
- Backend: Node.js + Express (`backend/`)
- Database: PostgreSQL

## 1) Struktur Folder

```txt
akademik/
├── backend/
│   ├── scripts/
│   │   ├── migrate.js
│   │   └── seed.js
│   └── src/
│       ├── db.js
│       ├── query.js
│       ├── server.js
│       └── validation.js
├── frontend/
│   └── src/
│       ├── App.jsx
│       ├── api.js
│       └── index.css
└── README.md
```

## 2) Fitur yang Dipenuhi

- CRUD `enrollments` pada single page.
- Create KRS menjalankan transaksi atomic 3 tabel (`students`, `courses`, `enrollments`) dengan upsert untuk `students` dan `courses`.
- Read list dengan server-side:
	- pagination (`page`, `page_size`)
	- sorting tiap header (ASC/DESC)
	- quick filter (`status`, `semester`)
	- live search debounce 400ms (NIM, nama mahasiswa, kode MK)
	- advanced filter semua kolom (multi-filter)
	- advanced query logic AND/OR untuk filter
	- advanced order multi kolom
- Update enrollment (academic_year, semester, status).
- Delete enrollment menggunakan hard delete.
- Export seluruh data sesuai query/filter ke CSV dengan streaming (bukan hanya halaman aktif).
- Validasi ketat frontend + backend.
- Seeder parameterized untuk menghasilkan minimal 5.000.000 data enrollments.

## 3) Persiapan Environment

### 3.1 PostgreSQL

Pastikan PostgreSQL aktif, lalu buat database:

```sql
CREATE DATABASE akademik_db;
```

Jika role `postgres` belum ada pada instalasi lokal macOS, buat role berikut:

```sql
CREATE ROLE postgres WITH LOGIN SUPERUSER CREATEDB CREATEROLE REPLICATION PASSWORD 'postgres';
```

### 3.2 Backend

1. Masuk folder backend:

```bash
cd backend
```

2. Copy env:

```bash
cp .env.example .env
```

3. Sesuaikan nilai pada `.env`:

```env
PORT=4000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=akademik_db
CORS_ORIGIN=http://localhost:5173
```

4. Jalankan migration:

```bash
npm run migrate
```

5. Jalankan backend:

```bash
npm run dev
```

### 3.3 Frontend

1. Masuk folder frontend:

```bash
cd ../frontend
```

2. Copy env:

```bash
cp .env.example .env
```

3. Jalankan frontend:

```bash
npm run dev
```

Frontend default: `http://localhost:5173`, Backend default: `http://localhost:4000`.

## 4) Menjalankan Seeder 5.000.000 Data

Seeder menerima parameter:

```bash
npm run seed -- <jumlah_students> <jumlah_courses> <jumlah_enrollments>
```

Contoh untuk target >= 5 juta enrollments:

```bash
npm run seed -- 100000 1000 5000000
```

Verifikasi jumlah data:

```sql
SELECT COUNT(*) FROM enrollments;
```

## 5) Flow Penggunaan Sistem (UI)

1. Buka halaman utama aplikasi.
2. Isi form Create KRS:
	 - Data mahasiswa: `nim`, `name`, `email`
	 - Data mata kuliah: `code`, `name`, `credits`
	 - Data enrollment: `academic_year`, `semester`, `status`
3. Klik **Simpan KRS**.
4. Data tampil pada tabel enrollments.
5. Gunakan fitur data table:
	 - Klik header kolom untuk sort ASC/DESC
	 - Quick filter status dan semester
	 - Search real-time (debounce) pada NIM/Nama/Kode MK
	 - Advanced filter untuk semua kolom dengan operator `contains`, `startsWith`, `equal`, `between`, `in`
	 - Ubah logika filter `AND` / `OR`
	 - Advanced order multi kolom
6. Klik **Edit** pada baris untuk update enrollment.
7. Klik **Delete** untuk hard delete enrollment.
8. Klik **Export CSV** untuk export seluruh dataset sesuai filter/query aktif.

## 6) API Utama

- `GET /api/health`
- `GET /api/enrollments`
	- Query: `page`, `page_size`, `search`, `quick_status`, `quick_semester`, `filters` (JSON), `sorts` (JSON), `filter_logic`
- `POST /api/enrollments`
	- Atomic transaction 3 tabel.
- `PUT /api/enrollments/:id`
- `DELETE /api/enrollments/:id`
- `GET /api/enrollments/export.csv`
	- Menggunakan query yang sama dengan list endpoint.

## 7) Contoh Query Advanced

### 7.1 Advanced filter dengan AND

`filter_logic=AND`

```json
[
	{ "field": "academic_year", "operator": "equal", "value": "2025/2026" },
	{ "field": "status", "operator": "in", "value": ["APPROVED", "SUBMITTED"] },
	{ "field": "course_code", "operator": "startsWith", "value": "IF" }
]
```

### 7.2 Advanced filter dengan OR

`filter_logic=OR`

```json
[
	{ "field": "student_nim", "operator": "startsWith", "value": "1000" },
	{ "field": "course_code", "operator": "contains", "value": "IF" }
]
```

### 7.3 Advanced order multi kolom

```json
[
	{ "field": "academic_year", "direction": "DESC" },
	{ "field": "semester", "direction": "ASC" },
	{ "field": "student_nim", "direction": "ASC" }
]
```

## 8) Validasi dan Error Handling

### Frontend
- Validasi format field sebelum submit create.
- Menampilkan error per-field untuk data invalid.

### Backend
- Validasi payload dengan `zod`.
- Constraint DB (unique + check) untuk menjaga integritas.
- HTTP status:
	- `201` create sukses
	- `400` request invalid (misal ID)
	- `404` data tidak ditemukan
	- `409` unique conflict
	- `422` validation error
	- `500` server error

## 9) Strategi Performa 5 Juta Data

- Semua list/filter/sort/search dieksekusi server-side.
- Index di kolom yang sering dipakai filter/sort (`status`, `semester`, `academic_year`, `nim`, `code`, dsb).
- Query menggunakan parameterized SQL (`$1`, `$2`, ...), aman dari SQL injection.
- Export CSV menggunakan `pg-query-stream` + `csv-stringify` agar memory tetap stabil.
- Seeder memakai `generate_series` + bulk insert SQL untuk throughput tinggi.

## 10) Catatan Implementasi

- Delete yang dipakai: **hard delete** di `enrollments`.
- Update yang diaktifkan di UI: field `enrollment` (academic_year, semester, status).
- Endpoint update backend juga mendukung update `student`/`course` jika payload dikirimkan.

## 11) Kesesuaian terhadap Skenario Tes

- TS-01: migration + seeder 5 juta + count query tersedia.
- TS-02: create transaction 3 tabel dengan rollback.
- TS-03/TS-04: validasi FE + BE dan error handling.
- TS-05 s/d TS-10: server-side pagination/sort/filter/search/AND-OR/advanced order.
- TS-11: update enrollment.
- TS-12: delete enrollment (hard delete).
- TS-13: export CSV seluruh dataset sesuai query/filter.

## 12) Deploy Gratis Tanpa Kartu (Vercel + Neon)

### 12.1 Arsitektur Deploy

- Frontend React di Vercel (project terpisah dari folder `frontend/`).
- Backend Express di Vercel Functions (project terpisah dari folder `backend/`).
- Database PostgreSQL di Neon.

### 12.2 Deploy Backend ke Vercel (Tanpa Render)

1. Push repository ke GitHub.
2. Di Vercel, klik **Add New -> Project**.
3. Pilih repository ini.
4. Pada **Root Directory**, isi: `backend`.
5. Framework preset: `Other`.
6. Tambahkan Environment Variables backend:
	- `DATABASE_URL` = connection string Neon utuh
	- `CORS_ORIGIN` = URL frontend Vercel Anda
	- `DB_SSL` = `true` (opsional jika pakai `DATABASE_URL`)
7. Deploy.

Backend sudah siap serverless lewat file:
- `backend/api/[...all].js`
- `backend/src/app.js`

Contoh endpoint online backend:
- `https://nama-backend.vercel.app/api/health`

### 12.3 Migration pada Neon

Migration dijalankan dari lokal ke Neon:

1. Set `.env` backend menggunakan `DATABASE_URL` Neon.
2. Jalankan:

```bash
cd backend
npm run migrate
```

### 12.4 Deploy Frontend ke Vercel

1. Tambah project baru lagi di Vercel dari repo yang sama.
2. Set **Root Directory**: `frontend`.
3. Tambahkan env frontend:
	- `VITE_API_BASE_URL` = URL backend Vercel (contoh: `https://nama-backend.vercel.app`)
4. Deploy.

### 12.5 Catatan Batasan Free Serverless

- Fitur list/filter/search/pagination cocok untuk demo online gratis.
- Export CSV sangat besar (jutaan baris) berisiko timeout pada serverless free tier.
- Untuk bukti TS-13 skala penuh, jalankan export dari lokal lalu lampirkan bukti hasil di dokumentasi (durasi dan jumlah baris file).
