import { z } from 'zod'

export const roleSchema = z.enum(['buyer', 'seller', 'support', 'admin'])
export type Role = z.infer<typeof roleSchema>

export const phoneSchema = z.string().regex(/^992\d{9}$/, 'Номер в формате 992XXXXXXXXX')

export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string(), details: z.unknown().optional() }),
})
export type ApiError = z.infer<typeof apiErrorSchema>

export const apiSuccessSchema = <T extends z.ZodType>(data: T) => z.object({ data })

export const healthSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  checks: z.object({ database: z.enum(['up', 'down']), redis: z.enum(['up', 'down']) }),
})
export type Health = z.infer<typeof healthSchema>

// Принимает «+992 90 000-00-00», «900000000» и «992900000000».
export const phoneInputSchema = z
  .string()
  .max(30)
  .transform((value) => {
    const digits = value.replace(/\D/g, '')
    return digits.length === 9 ? `992${digits}` : digits
  })
  .pipe(phoneSchema)

export const passwordSchema = z.string().min(8, 'Не меньше 8 символов').max(128, 'Не больше 128 символов')
export const nameSchema = z.string().trim().min(1, 'Введите имя').max(100, 'Слишком длинное имя')
export const smsCodeSchema = z.string().regex(/^\d{6}$/, 'Код из 6 цифр')

export const sendCodeSchema = z.object({ phone: phoneInputSchema, purpose: z.enum(['register', 'reset_password']) })
export const registerSchema = z.object({ name: nameSchema, phone: phoneInputSchema, password: passwordSchema, code: smsCodeSchema })
export const loginSchema = z.object({ phone: phoneInputSchema, password: z.string().min(1, 'Введите пароль').max(128) })
export const resetPasswordSchema = z.object({ phone: phoneInputSchema, password: passwordSchema, code: smsCodeSchema })

export const userSchema = z.object({ id: z.string(), name: z.string(), phone: phoneSchema, roles: z.array(roleSchema) })
export type User = z.infer<typeof userSchema>
