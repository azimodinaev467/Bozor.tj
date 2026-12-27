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
