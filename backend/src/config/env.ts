import { z } from 'zod'

const optional = z.preprocess((value) => (value === '' ? undefined : value), z.string().optional())

const envSchema = z
  .object({
    // Забытая настройка не должна открывать тестовые режимы: без неё сервер считается боевым.
    NODE_ENV: z.enum(['development', 'test', 'production']).default('production'),
    // «on» включает тестовую оплату: любой покупатель «оплачивает» заказ без денег.
    TEST_PAYMENTS: optional.pipe(z.literal('on').optional()).transform((value) => value === 'on'),
    PORT: z.coerce.number().int().positive().default(4000),
    // По умолчанию API виден только этому компьютеру: снаружи к нему ходят через сайт или nginx.
    HOST: optional.transform((value) => value ?? '127.0.0.1'),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
    CORS_ORIGIN: z.url(),
    CODE_SECRET: z.string().min(32),
    OSONSMS_LOGIN: optional,
    OSONSMS_TOKEN: optional,
    OSONSMS_SENDER: optional,
    VAPID_PUBLIC_KEY: optional,
    VAPID_PRIVATE_KEY: optional,
    VAPID_SUBJECT: optional,
    // Кому из соседей верить в X-Forwarded-For: сайт и nginx на этом же сервере.
    TRUST_PROXY: optional.transform((value) => value ?? '127.0.0.1, ::1'),
    // Потолок SMS с кодами в сутки на весь сайт: защита баланса OsonSMS.
    SMS_DAILY_LIMIT: optional.transform((value) => Number(value ?? 1000)).pipe(z.number().int().positive()),
    // Сколько нулевых бит должен подобрать браузер перед отправкой SMS.
    SMS_POW_BITS: optional.transform((value) => Number(value ?? 16)).pipe(z.number().int().min(8).max(24)),
    UPLOAD_DIR: optional.transform((value) => value ?? 'uploads'),
    // Когда свободного места меньше, фото и видео не принимаются.
    UPLOAD_MIN_FREE_MB: optional.transform((value) => Number(value ?? 2048)).pipe(z.number().int().nonnegative()),
  })
  .superRefine((env, ctx) => {
    if (env.TEST_PAYMENTS && env.NODE_ENV === 'production') {
      ctx.addIssue({ code: 'custom', path: ['TEST_PAYMENTS'], message: 'только для разработки' })
    }
    const push = [env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT].filter(Boolean).length
    if (push !== 0 && push !== 3) {
      ctx.addIssue({ code: 'custom', path: ['VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT'], message: 'нужны все три' })
    }
    const sms = [env.OSONSMS_LOGIN, env.OSONSMS_TOKEN, env.OSONSMS_SENDER]
    const filled = sms.filter(Boolean).length
    if (filled !== 3 && (filled !== 0 || env.NODE_ENV === 'production')) {
      ctx.addIssue({ code: 'custom', path: ['OSONSMS_LOGIN, OSONSMS_TOKEN, OSONSMS_SENDER'], message: 'нужны все три' })
    }
  })

export type Env = z.infer<typeof envSchema>

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    // Только имена переменных: значения могут быть секретами.
    const names = result.error.issues.map((issue) => issue.path.join('.')).join(', ')
    throw new Error(`Неверные переменные окружения: ${names}`)
  }
  return result.data
}
