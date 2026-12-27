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

export const idSchema = z.string().regex(/^\d{1,18}$/)
export const pageSchema = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), nextCursor: z.string().nullable() })

export const categorySchema = z.object({ id: idSchema, name: z.string() })
export type Category = z.infer<typeof categorySchema>

export const LOGO_MAX_BYTES = 5 * 1024 * 1024
const text = (min: number, max: number, empty: string) => z.string().trim().min(min, empty).max(max, `Не больше ${max} символов`)

// Одна схема для формы на сайте и для проверки на сервере.
export const applicationInputSchema = z
  .object({
    shopName: text(2, 60, 'Введите название'),
    categoryId: z.string().regex(/^\d{1,18}$/, 'Выберите категорию'),
    city: text(2, 60, 'Введите город'),
    address: text(3, 200, 'Введите адрес'),
    phone: phoneInputSchema,
    description: text(10, 1000, 'Расскажите о магазине: хотя бы 10 символов'),
    selfDelivery: z.boolean(),
    deliveryPrice: z.string().trim().max(10),
    deliveryAreas: z.string().trim().max(300, 'Не больше 300 символов'),
    pickup: z.boolean(),
    rulesAccepted: z.boolean().refine(Boolean, 'Нужно согласие с правилами'),
  })
  .superRefine((value, ctx) => {
    if (!value.selfDelivery && !value.pickup) ctx.addIssue({ code: 'custom', path: ['pickup'], message: 'Выберите хотя бы один способ' })
    if (!value.selfDelivery) return
    if (!/^\d{1,6}([.,]\d{1,2})?$/.test(value.deliveryPrice))
      ctx.addIssue({ code: 'custom', path: ['deliveryPrice'], message: 'Цена числом, например 20' })
    if (!value.deliveryAreas) ctx.addIssue({ code: 'custom', path: ['deliveryAreas'], message: 'Укажите районы' })
  })
export type ApplicationInput = z.infer<typeof applicationInputSchema>

export const deliverySchema = z.object({
  self: z.object({ price: z.number(), areas: z.string() }).nullable(),
  pickup: z.boolean(),
})
export type Delivery = z.infer<typeof deliverySchema>

export const applicationStatusSchema = z.enum(['pending', 'approved', 'rejected'])
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>

const shopFields = {
  category: z.string(),
  city: z.string(),
  address: z.string(),
  phone: phoneSchema,
  description: z.string(),
  logoUrl: z.string().nullable(),
  delivery: deliverySchema,
}

export const applicationSchema = z.object({
  id: idSchema,
  status: applicationStatusSchema,
  rejectReason: z.string().nullable(),
  shopName: z.string(),
  categoryId: idSchema,
  createdAt: z.string(),
  ...shopFields,
})
export type Application = z.infer<typeof applicationSchema>

export const adminApplicationSchema = applicationSchema.extend({ applicant: z.object({ name: z.string(), phone: phoneSchema }) })
export type AdminApplication = z.infer<typeof adminApplicationSchema>

export const rejectSchema = z.object({ reason: text(3, 500, 'Напишите причину') })

export const shopSchema = z.object({ name: z.string(), slug: z.string(), ...shopFields })
export type Shop = z.infer<typeof shopSchema>

export const notificationSchema = z.object({
  id: idSchema,
  type: z.enum(['application.approved', 'application.rejected']),
  payload: z.object({ shopName: z.string(), reason: z.string().optional() }),
  read: z.boolean(),
  createdAt: z.string(),
})
export type Notification = z.infer<typeof notificationSchema>
