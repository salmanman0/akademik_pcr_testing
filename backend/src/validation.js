const { z } = require('zod');

const studentSchema = z.object({
  nim: z.string().regex(/^\d{8,12}$/, 'NIM harus 8-12 digit angka tanpa spasi'),
  name: z.string().trim().min(3).max(100),
  email: z.string().trim().email(),
});

const courseSchema = z.object({
  code: z.string().trim().regex(/^[A-Z]{2,4}[0-9]{3}$/, 'Format code harus seperti IF101'),
  name: z.string().trim().min(3).max(120),
  credits: z.coerce.number().int().min(1).max(6),
});

const enrollmentSchema = z.object({
  academic_year: z.string().regex(/^\d{4}\/\d{4}$/, 'Format academic_year harus YYYY/YYYY'),
  semester: z.enum(['GANJIL', 'GENAP']),
  status: z.enum(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED']),
});

const createPayloadSchema = z.object({
  student: studentSchema,
  course: courseSchema,
  enrollment: enrollmentSchema,
});

const updatePayloadSchema = z.object({
  student: studentSchema.partial().optional(),
  course: courseSchema.partial().optional(),
  enrollment: enrollmentSchema.partial().optional(),
});

module.exports = {
  createPayloadSchema,
  updatePayloadSchema,
};
