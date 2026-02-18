import { useEffect, useMemo, useState } from 'react'
import { apiRequest, getApiBaseUrl } from './api'

function App() {
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState({ page: 1, page_size: 20, total: 0, total_pages: 1 })
  const [loading, setLoading] = useState(false)
  const [serverError, setServerError] = useState('')

  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [quickStatus, setQuickStatus] = useState('')
  const [quickSemester, setQuickSemester] = useState('')

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [filters, setFilters] = useState([])
  const [filterLogic, setFilterLogic] = useState('AND')
  const [sorts, setSorts] = useState([{ field: 'academic_year', direction: 'DESC' }])

  const [advancedFilterDraft, setAdvancedFilterDraft] = useState([
    { field: 'student_nim', operator: 'contains', value: '', valueTo: '' },
  ])
  const [advancedSortDraft, setAdvancedSortDraft] = useState([
    { field: 'academic_year', direction: 'DESC' },
    { field: 'semester', direction: 'ASC' },
    { field: 'student_nim', direction: 'ASC' },
  ])

  const [form, setForm] = useState({
    student: { nim: '', name: '', email: '' },
    course: { code: '', name: '', credits: 3 },
    enrollment: { academic_year: '', semester: 'GANJIL', status: 'DRAFT' },
  })
  const [formErrors, setFormErrors] = useState({})
  const [submitLoading, setSubmitLoading] = useState(false)

  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState({ academic_year: '', semester: 'GANJIL', status: 'DRAFT' })

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 400)
    return () => clearTimeout(timer)
  }, [search])

  const queryParams = useMemo(() => {
    return {
      page,
      page_size: pageSize,
      search: debouncedSearch,
      quick_status: quickStatus || undefined,
      quick_semester: quickSemester || undefined,
      filter_logic: filterLogic,
      filters: JSON.stringify(filters),
      sorts: JSON.stringify(sorts),
    }
  }, [page, pageSize, debouncedSearch, quickStatus, quickSemester, filterLogic, filters, sorts])

  async function loadData() {
    setLoading(true)
    setServerError('')
    try {
      const response = await apiRequest('/api/enrollments', { query: queryParams })
      setRows(response.data)
      setMeta(response.meta)
    } catch (error) {
      setServerError(error.message || 'Gagal memuat data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [queryParams])

  function validateCreateForm() {
    const errors = {}
    if (!/^\d{8,12}$/.test(form.student.nim)) errors.student_nim = 'NIM harus 8-12 digit angka'
    if (form.student.name.trim().length < 3 || form.student.name.trim().length > 100) errors.student_name = 'Nama mahasiswa 3-100 karakter'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.student.email)) errors.student_email = 'Email mahasiswa tidak valid'

    if (!/^[A-Z]{2,4}[0-9]{3}$/.test(form.course.code)) errors.course_code = 'Kode MK harus format IF101'
    if (form.course.name.trim().length < 3 || form.course.name.trim().length > 120) errors.course_name = 'Nama MK 3-120 karakter'
    if (!(Number(form.course.credits) >= 1 && Number(form.course.credits) <= 6)) errors.course_credits = 'SKS harus 1-6'

    if (!/^\d{4}\/\d{4}$/.test(form.enrollment.academic_year)) errors.academic_year = 'Tahun ajaran harus format YYYY/YYYY'
    if (!['GANJIL', 'GENAP'].includes(form.enrollment.semester)) errors.semester = 'Semester tidak valid'
    if (!['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'].includes(form.enrollment.status)) errors.status = 'Status tidak valid'

    setFormErrors(errors)
    return Object.keys(errors).length === 0
  }

  async function onCreate(event) {
    event.preventDefault()
    if (!validateCreateForm()) return

    setSubmitLoading(true)
    setServerError('')
    try {
      await apiRequest('/api/enrollments', {
        method: 'POST',
        body: {
          student: {
            nim: form.student.nim.trim(),
            name: form.student.name.trim(),
            email: form.student.email.trim().toLowerCase(),
          },
          course: {
            code: form.course.code.trim(),
            name: form.course.name.trim(),
            credits: Number(form.course.credits),
          },
          enrollment: {
            academic_year: form.enrollment.academic_year.trim(),
            semester: form.enrollment.semester,
            status: form.enrollment.status,
          },
        },
      })

      setForm({
        student: { nim: '', name: '', email: '' },
        course: { code: '', name: '', credits: 3 },
        enrollment: { academic_year: '', semester: 'GANJIL', status: 'DRAFT' },
      })
      setFormErrors({})
      await loadData()
    } catch (error) {
      setServerError(error.message || 'Gagal membuat enrollment')
    } finally {
      setSubmitLoading(false)
    }
  }

  function cycleHeaderSort(field) {
    const current = sorts.find((item) => item.field === field)
    if (!current) {
      setSorts([{ field, direction: 'ASC' }])
      return
    }

    if (current.direction === 'ASC') {
      setSorts([{ field, direction: 'DESC' }])
      return
    }

    setSorts([])
  }

  function sortIndicator(field) {
    const current = sorts.find((item) => item.field === field)
    if (!current) return '⇅'
    return current.direction === 'ASC' ? '↑' : '↓'
  }

  async function onDelete(id) {
    const confirmed = window.confirm('Hapus enrollment ini?')
    if (!confirmed) return

    try {
      await apiRequest(`/api/enrollments/${id}`, { method: 'DELETE' })
      await loadData()
    } catch (error) {
      setServerError(error.message || 'Gagal menghapus enrollment')
    }
  }

  function startEdit(row) {
    setEditingId(row.id)
    setEditForm({
      academic_year: row.academic_year,
      semester: row.semester,
      status: row.status,
    })
  }

  async function saveEdit(id) {
    try {
      await apiRequest(`/api/enrollments/${id}`, {
        method: 'PUT',
        body: { enrollment: editForm },
      })
      setEditingId(null)
      await loadData()
    } catch (error) {
      setServerError(error.message || 'Gagal memperbarui enrollment')
    }
  }

  function applyAdvancedFilter() {
    const cleaned = advancedFilterDraft
      .filter((f) => f.field && f.operator && String(f.value ?? '').trim() !== '')
      .map((f) => ({
        ...f,
        value: f.operator === 'in' ? String(f.value).split(',').map((item) => item.trim()).filter(Boolean) : f.value,
      }))
    setFilters(cleaned)
    setPage(1)
  }

  function applyAdvancedSort() {
    const cleaned = advancedSortDraft.filter((s) => s.field)
    setSorts(cleaned)
    setPage(1)
  }

  function resetFiltersAndSorts() {
    setSearch('')
    setQuickStatus('')
    setQuickSemester('')
    setFilterLogic('AND')
    setFilters([])
    setSorts([{ field: 'academic_year', direction: 'DESC' }])
    setAdvancedFilterDraft([{ field: 'student_nim', operator: 'contains', value: '', valueTo: '' }])
    setAdvancedSortDraft([
      { field: 'academic_year', direction: 'DESC' },
      { field: 'semester', direction: 'ASC' },
      { field: 'student_nim', direction: 'ASC' },
    ])
    setPage(1)
  }

  function exportCsv() {
    const params = new URLSearchParams({
      search: debouncedSearch,
      quick_status: quickStatus,
      quick_semester: quickSemester,
      filter_logic: filterLogic,
      filters: JSON.stringify(filters),
      sorts: JSON.stringify(sorts),
    })
    window.open(`${getApiBaseUrl()}/api/enrollments/export.csv?${params.toString()}`, '_blank')
  }

  return (
    <div className="page">
      <h1>Single Page CRUD Akademik - KRS</h1>

      {serverError && <div className="error-box">{serverError}</div>}

      <form className="section" onSubmit={onCreate}>
        <h2>Buat KRS (Transaksi 3 Tabel)</h2>

        <div className="grid-3">
          <label>
            NIM
            <input value={form.student.nim} onChange={(e) => setForm({ ...form, student: { ...form.student, nim: e.target.value } })} />
            {formErrors.student_nim && <span className="field-error">{formErrors.student_nim}</span>}
          </label>

          <label>
            Nama Mahasiswa
            <input value={form.student.name} onChange={(e) => setForm({ ...form, student: { ...form.student, name: e.target.value } })} />
            {formErrors.student_name && <span className="field-error">{formErrors.student_name}</span>}
          </label>

          <label>
            Email Mahasiswa
            <input value={form.student.email} onChange={(e) => setForm({ ...form, student: { ...form.student, email: e.target.value } })} />
            {formErrors.student_email && <span className="field-error">{formErrors.student_email}</span>}
          </label>
        </div>

        <div className="grid-3">
          <label>
            Kode MK
            <input value={form.course.code} onChange={(e) => setForm({ ...form, course: { ...form.course, code: e.target.value.toUpperCase() } })} />
            {formErrors.course_code && <span className="field-error">{formErrors.course_code}</span>}
          </label>

          <label>
            Nama MK
            <input value={form.course.name} onChange={(e) => setForm({ ...form, course: { ...form.course, name: e.target.value } })} />
            {formErrors.course_name && <span className="field-error">{formErrors.course_name}</span>}
          </label>

          <label>
            SKS
            <input type="number" min="1" max="6" value={form.course.credits} onChange={(e) => setForm({ ...form, course: { ...form.course, credits: e.target.value } })} />
            {formErrors.course_credits && <span className="field-error">{formErrors.course_credits}</span>}
          </label>
        </div>

        <div className="grid-3">
          <label>
            Tahun Ajaran
            <input placeholder="2025/2026" value={form.enrollment.academic_year} onChange={(e) => setForm({ ...form, enrollment: { ...form.enrollment, academic_year: e.target.value } })} />
            {formErrors.academic_year && <span className="field-error">{formErrors.academic_year}</span>}
          </label>

          <label>
            Semester
            <select value={form.enrollment.semester} onChange={(e) => setForm({ ...form, enrollment: { ...form.enrollment, semester: e.target.value } })}>
              <option value="GANJIL">GANJIL</option>
              <option value="GENAP">GENAP</option>
            </select>
            {formErrors.semester && <span className="field-error">{formErrors.semester}</span>}
          </label>

          <label>
            Status
            <select value={form.enrollment.status} onChange={(e) => setForm({ ...form, enrollment: { ...form.enrollment, status: e.target.value } })}>
              <option value="DRAFT">DRAFT</option>
              <option value="SUBMITTED">SUBMITTED</option>
              <option value="APPROVED">APPROVED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
            {formErrors.status && <span className="field-error">{formErrors.status}</span>}
          </label>
        </div>

        <button disabled={submitLoading} type="submit">
          {submitLoading ? 'Menyimpan...' : 'Simpan KRS'}
        </button>
      </form>

      <div className="section">
        <h2>Tabel KRS</h2>

        <div className="toolbar">
          <input
            placeholder="Pencarian NIM / Nama Mahasiswa / Kode MK"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
          <select value={quickStatus} onChange={(e) => { setQuickStatus(e.target.value); setPage(1) }}>
            <option value="">Filter Cepat Status: Semua</option>
            <option value="DRAFT">DRAFT</option>
            <option value="SUBMITTED">SUBMITTED</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>
          <select value={quickSemester} onChange={(e) => { setQuickSemester(e.target.value); setPage(1) }}>
            <option value="">Filter Cepat Semester: Semua</option>
            <option value="GANJIL">GANJIL</option>
            <option value="GENAP">GENAP</option>
          </select>
          <button type="button" onClick={exportCsv}>Ekspor CSV</button>
          <button type="button" onClick={resetFiltersAndSorts}>Atur Ulang Filter</button>
        </div>

        <div className="advanced-panel">
          <h3>Filter Lanjutan (Semua Kolom)</h3>
          <label>
            Logika Filter
            <select value={filterLogic} onChange={(e) => setFilterLogic(e.target.value)}>
              <option value="AND">AND</option>
              <option value="OR">OR</option>
            </select>
          </label>

          {advancedFilterDraft.map((item, index) => (
            <div className="filter-row" key={`f-${index}`}>
              <select value={item.field} onChange={(e) => {
                const clone = [...advancedFilterDraft]
                clone[index].field = e.target.value
                setAdvancedFilterDraft(clone)
              }}>
                <option value="student_nim">student_nim</option>
                <option value="student_name">student_name</option>
                <option value="course_code">course_code</option>
                <option value="course_name">course_name</option>
                <option value="semester">semester</option>
                <option value="academic_year">academic_year</option>
                <option value="status">status</option>
              </select>

              <select value={item.operator} onChange={(e) => {
                const clone = [...advancedFilterDraft]
                clone[index].operator = e.target.value
                setAdvancedFilterDraft(clone)
              }}>
                <option value="contains">contains</option>
                <option value="startsWith">startsWith</option>
                <option value="equal">equal</option>
                <option value="between">between</option>
                <option value="in">in</option>
              </select>

              <input
                placeholder={item.operator === 'in' ? 'a,b,c' : 'value'}
                value={item.value}
                onChange={(e) => {
                  const clone = [...advancedFilterDraft]
                  clone[index].value = e.target.value
                  setAdvancedFilterDraft(clone)
                }}
              />

              {item.operator === 'between' && (
                <input
                  placeholder="valueTo"
                  value={item.valueTo}
                  onChange={(e) => {
                    const clone = [...advancedFilterDraft]
                    clone[index].valueTo = e.target.value
                    setAdvancedFilterDraft(clone)
                  }}
                />
              )}

              <button
                type="button"
                onClick={() => setAdvancedFilterDraft((prev) => prev.filter((_, i) => i !== index))}
                disabled={advancedFilterDraft.length === 1}
              >
                Hapus
              </button>
            </div>
          ))}

          <div className="actions-row">
            <button
              type="button"
              onClick={() => setAdvancedFilterDraft((prev) => [...prev, { field: 'status', operator: 'equal', value: '', valueTo: '' }])}
            >
              Tambah Filter
            </button>
            <button type="button" onClick={applyAdvancedFilter}>Terapkan Filter Lanjutan</button>
          </div>

          <h3>Urutan Lanjutan Multi Kolom</h3>
          {advancedSortDraft.map((item, index) => (
            <div className="filter-row" key={`s-${index}`}>
              <select value={item.field} onChange={(e) => {
                const clone = [...advancedSortDraft]
                clone[index].field = e.target.value
                setAdvancedSortDraft(clone)
              }}>
                <option value="student_nim">student_nim</option>
                <option value="student_name">student_name</option>
                <option value="course_code">course_code</option>
                <option value="course_name">course_name</option>
                <option value="semester">semester</option>
                <option value="academic_year">academic_year</option>
                <option value="status">status</option>
              </select>

              <select value={item.direction} onChange={(e) => {
                const clone = [...advancedSortDraft]
                clone[index].direction = e.target.value
                setAdvancedSortDraft(clone)
              }}>
                <option value="ASC">ASC</option>
                <option value="DESC">DESC</option>
              </select>

              <button
                type="button"
                onClick={() => setAdvancedSortDraft((prev) => prev.filter((_, i) => i !== index))}
                disabled={advancedSortDraft.length === 1}
              >
                Hapus
              </button>
            </div>
          ))}

          <div className="actions-row">
            <button
              type="button"
              onClick={() => setAdvancedSortDraft((prev) => [...prev, { field: 'status', direction: 'ASC' }])}
            >
              Tambah Order
            </button>
            <button type="button" onClick={applyAdvancedSort}>Terapkan Urutan Lanjutan</button>
          </div>
        </div>

        <div className="table-meta">
          <span>Total data: {meta.total}</span>
          <span>Halaman: {meta.page} / {meta.total_pages || 1}</span>
          <label>
            Ukuran halaman
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}>
              <option value="20">20</option>
              <option value="50">50</option>
              <option value="100">100</option>
              <option value="200">200</option>
            </select>
          </label>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th onClick={() => cycleHeaderSort('student_nim')}>NIM {sortIndicator('student_nim')}</th>
                <th onClick={() => cycleHeaderSort('student_name')}>Nama Mahasiswa {sortIndicator('student_name')}</th>
                <th onClick={() => cycleHeaderSort('course_code')}>Kode MK {sortIndicator('course_code')}</th>
                <th onClick={() => cycleHeaderSort('course_name')}>Nama MK {sortIndicator('course_name')}</th>
                <th onClick={() => cycleHeaderSort('semester')}>Semester {sortIndicator('semester')}</th>
                <th onClick={() => cycleHeaderSort('academic_year')}>Tahun Ajaran {sortIndicator('academic_year')}</th>
                <th onClick={() => cycleHeaderSort('status')}>Status {sortIndicator('status')}</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan="8">Memuat data...</td>
                </tr>
              )}

              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan="8">Data tidak ditemukan</td>
                </tr>
              )}

              {!loading && rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.student_nim}</td>
                  <td>{row.student_name}</td>
                  <td>{row.course_code}</td>
                  <td>{row.course_name}</td>
                  <td>
                    {editingId === row.id ? (
                      <select value={editForm.semester} onChange={(e) => setEditForm({ ...editForm, semester: e.target.value })}>
                        <option value="GANJIL">GANJIL</option>
                        <option value="GENAP">GENAP</option>
                      </select>
                    ) : row.semester}
                  </td>
                  <td>
                    {editingId === row.id ? (
                      <input value={editForm.academic_year} onChange={(e) => setEditForm({ ...editForm, academic_year: e.target.value })} />
                    ) : row.academic_year}
                  </td>
                  <td>
                    {editingId === row.id ? (
                      <select value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}>
                        <option value="DRAFT">DRAFT</option>
                        <option value="SUBMITTED">SUBMITTED</option>
                        <option value="APPROVED">APPROVED</option>
                        <option value="REJECTED">REJECTED</option>
                      </select>
                    ) : row.status}
                  </td>
                  <td>
                    {editingId === row.id ? (
                      <>
                        <button type="button" onClick={() => saveEdit(row.id)}>Simpan</button>
                        <button type="button" onClick={() => setEditingId(null)}>Batal</button>
                      </>
                    ) : (
                      <>
                        <button type="button" onClick={() => startEdit(row)}>Ubah</button>
                        <button type="button" onClick={() => onDelete(row.id)}>Hapus</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="pager">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Sebelumnya</button>
          <span>Halaman {page}</span>
          <button type="button" disabled={page >= meta.total_pages} onClick={() => setPage((p) => p + 1)}>Berikutnya</button>
        </div>
      </div>
    </div>
  )
}

export default App
