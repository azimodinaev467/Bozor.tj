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

// Их подбирают первыми: лимит попыток от такого пароля не спасает.
const COMMON_PASSWORDS = new Set(
  `12345678 123456789 1234567890 12345678910 87654321 11223344 12341234 123123123 123454321 123456qwerty
   password password1 password123 passw0rd qwerty123 qwertyui qwertyuiop qwerty12 qwerty1234 1q2w3e4r 1q2w3e4r5t
   1qaz2wsx qazwsxedc asdfghjk asdfghjkl zxcvbnm1 123qweasd abc12345 abcd1234 aa123456 a1234567 admin123
   iloveyou sunshine football princess baseball superman trustno1 welcome1 samsung1 internet
   йцукенгш пароль123 пароль12 bozor123 bozortj1 bozor.tj tajikistan dushanbe dushanbe1`.split(/\s+/),
)
const WEAK = 'Этот пароль слишком простой. Придумайте другой'

export const passwordSchema = z
  .string()
  .min(8, 'Не меньше 8 символов')
  .max(128, 'Не больше 128 символов')
  // Частый пароль или один и тот же знак подряд.
  .refine((value) => !COMMON_PASSWORDS.has(value.toLowerCase()) && new Set(value).size > 1, WEAK)

// Свой номер в пароле тоже угадывается сразу.
const withoutPhone = (value: { phone: string; password: string }) => !value.password.includes(value.phone.slice(-9))
const phoneInPassword = { path: ['password'], message: WEAK }
export const nameSchema = z.string().trim().min(1, 'Введите имя').max(100, 'Слишком длинное имя')
export const smsCodeSchema = z.string().regex(/^\d{6}$/, 'Код из 6 цифр')

export const botChallengeSchema = z.object({ challenge: z.string(), bits: z.number().int() })
// challenge и nonce — решённая браузером задача против ботов.
export const sendCodeSchema = z.object({
  phone: phoneInputSchema,
  purpose: z.enum(['register', 'reset_password']),
  challenge: z.string().max(200).default(''),
  nonce: z.string().max(20).default(''),
})
export const registerSchema = z
  .object({ name: nameSchema, phone: phoneInputSchema, password: passwordSchema, code: smsCodeSchema })
  .refine(withoutPhone, phoneInPassword)
export const loginSchema = z.object({ phone: phoneInputSchema, password: z.string().min(1, 'Введите пароль').max(128) })
// Второй шаг входа, когда по номеру было слишком много попыток.
export const loginCodeSchema = z.object({ code: smsCodeSchema })
export const loginStepSchema = z.object({ step: z.enum(['code', 'totp']) })
// Шесть цифр из приложения или запасной код вида ABCDE-FGHIJ.
export const loginTotpSchema = z.object({ code: z.string().trim().min(6, 'Введите код').max(12, 'Слишком длинный код') })
// Журнал действий администраторов.
export const auditEntrySchema = z.object({
  id: z.string(),
  action: z.string(),
  entity: z.string(),
  entityId: z.string().nullable(),
  details: z.record(z.string(), z.unknown()),
  createdAt: z.string(),
  actor: z.string().nullable(),
  phone: z.string().nullable(),
})
export type AuditEntry = z.infer<typeof auditEntrySchema>
export const resetPasswordSchema = z
  .object({ phone: phoneInputSchema, password: passwordSchema, code: smsCodeSchema })
  .refine(withoutPhone, phoneInPassword)

export const userSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: phoneSchema,
  avatar: z.string().nullable(),
  roles: z.array(roleSchema),
  // Администратору не хватает второго кода: включить его (setup) или войти с ним заново (login).
  secondFactor: z.enum(['setup', 'login']).optional(),
})
export type User = z.infer<typeof userSchema>

// Запрос, который сайт шлёт сам, без человека: вход администратора он не продлевает.
export const BACKGROUND_HEADER = 'x-background'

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
  type: z.enum([
    'application.approved',
    'application.rejected',
    'order.new',
    'order.confirmed',
    'order.arrived',
    'order.delivered',
    'order.disputed',
    'complaint.decided',
    'complaint.closed',
    'message.new',
    'support.new',
    'support.reply',
    'order.cancelled',
    'order.refunded',
    'admin.alert',
    'admin.login',
  ]),
  payload: z.object({
    shopName: z.string(),
    reason: z.string().optional(),
    orderId: z.string().optional(),
    conversationId: z.string().optional(),
  }),
  read: z.boolean(),
  createdAt: z.string(),
})
export type Notification = z.infer<typeof notificationSchema>

export const PHOTOS_MAX = 5
export const PAGE_SIZE = 24

const money = /^\d{1,7}([.,]\d{1,2})?$/
export const productInputSchema = z.object({
  title: text(2, 120, 'Введите название'),
  description: text(10, 3000, 'Опишите товар: хотя бы 10 символов'),
  categoryId: z.string().regex(/^\d{1,18}$/, 'Выберите категорию'),
  price: z
    .string()
    .trim()
    .refine((value) => money.test(value) && Number(value.replace(',', '.')) >= 1, 'Цена не меньше 1, например 45 или 45,50'),
  discount: z
    .string()
    .trim()
    .refine((value) => value === '' || (/^\d{1,2}$/.test(value) && Number(value) <= 90), 'Скидка от 0 до 90 процентов'),
  // Пусто — остаток не считается.
  stock: z
    .string()
    .trim()
    .regex(/^\d{0,6}$/, 'Целое число или пусто'),
})
export type ProductInput = z.infer<typeof productInputSchema>

export const productTabSchema = z.enum(['hits', 'new', 'sale'])
export type ProductTab = z.infer<typeof productTabSchema>
export const productSortSchema = z.enum(['new', 'cheap', 'expensive'])

// Неверные значения из адресной строки не ломают страницу, а отбрасываются.
const optionalPrice = z.coerce.number().min(0).max(10_000_000).optional().catch(undefined)
export const productQuerySchema = z.object({
  category: z.string().max(60).optional().catch(undefined),
  shop: z.string().max(100).optional().catch(undefined),
  q: z.string().trim().max(100).optional().catch(undefined),
  tab: productTabSchema.optional().catch(undefined),
  min: optionalPrice,
  max: optionalPrice,
  sort: productSortSchema.optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
})
export type ProductQuery = z.infer<typeof productQuerySchema>

export const publicCategorySchema = categorySchema.extend({ slug: z.string(), image: z.string() })
export type PublicCategory = z.infer<typeof publicCategorySchema>

export const productCardSchema = z.object({
  id: idSchema,
  title: z.string(),
  price: z.number(),
  oldPrice: z.number().nullable(),
  image: z.string().nullable(),
  shopName: z.string(),
  inStock: z.boolean(),
})
export type ProductCard = z.infer<typeof productCardSchema>

export const productListSchema = z.object({ items: z.array(productCardSchema), total: z.number(), page: z.number(), pages: z.number() })
export type ProductList = z.infer<typeof productListSchema>

export const productSchema = productCardSchema.extend({
  description: z.string(),
  photos: z.array(z.string()),
  stock: z.number().nullable(),
  categoryName: z.string(),
  categorySlug: z.string(),
  shopSlug: z.string(),
  delivery: deliverySchema,
  rating: z.object({ average: z.number().nullable(), count: z.number().int() }),
})
export type Product = z.infer<typeof productSchema>

export const publicShopSchema = shopSchema.omit({ phone: true })
export type PublicShop = z.infer<typeof publicShopSchema>

export const sellerProductSchema = z.object({
  id: idSchema,
  title: z.string(),
  description: z.string(),
  categoryId: idSchema,
  categoryName: z.string(),
  price: z.number(),
  discount: z.number(),
  finalPrice: z.number(),
  stock: z.number().nullable(),
  photos: z.array(z.string()),
})
export type SellerProduct = z.infer<typeof sellerProductSchema>

export const sellerShopSchema = shopSchema.extend({ subscriptionUntil: z.string().nullable() })
export type SellerShop = z.infer<typeof sellerShopSchema>

export const adminShopSchema = z.object({
  id: idSchema,
  name: z.string(),
  slug: z.string(),
  ownerName: z.string(),
  ownerPhone: phoneSchema,
  products: z.number(),
  subscriptionUntil: z.string().nullable(),
  blocked: z.boolean(),
  complaints: z.number().int(),
})
export type AdminShop = z.infer<typeof adminShopSchema>

const LETTERS: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'h',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'sch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya',
  ғ: 'g',
  ӣ: 'i',
  қ: 'q',
  ӯ: 'u',
  ҳ: 'h',
  ҷ: 'j',
}

export const slugify = (text: string) =>
  [...text.toLowerCase()]
    .map((letter) => LETTERS[letter] ?? letter)
    .join('')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 60)
    .replace(/^-+|-+$/g, '')

// «/product/plov-prazdnichnyi-12»: название для людей, номер в конце — для базы.
export const productPath = (id: string, title: string) => `/product/${[slugify(title), id].filter(Boolean).join('-')}`
export const productIdFromSlug = (slug: string) => /(?:^|-)(\d{1,18})$/.exec(slug)?.[1]

export const sitemapSchema = z.object({
  products: z.array(z.object({ id: idSchema, title: z.string(), updatedAt: z.string() })),
  shops: z.array(z.object({ slug: z.string() })),
})

export const CART_LIMIT = 100
export const FAVORITES_LIMIT = 200
export const QTY_MAX = 999
export const cartItemSchema = productCardSchema.extend({ qty: z.number().int(), stock: z.number().int().nullable() })
export type CartItem = z.infer<typeof cartItemSchema>
export const cartSchema = z.array(cartItemSchema)
export const cartQtySchema = z.object({ qty: z.number().int().min(1).max(QTY_MAX) })
export const favoritesSchema = z.array(productCardSchema)

// ── Заказы ──────────────────────────────────────────────────────
export const RESERVE_MINUTES = 15
// Сколько раз за сутки можно оформить заказ и не оплатить: каждый такой раз держит чужой товар.
export const UNPAID_PER_DAY = 5
export const CONFIRM_HOURS = 24
export const DELIVERY_DAYS = 3
// QR получения действует не дольше минуты, потом нужен новый.
export const QR_SECONDS = 60
// Столько дней после получения можно подать жалобу; потом деньги доступны продавцу к выплате.
// Администратор может изменить срок в настройках.
export const HOLD_DAYS = 3
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024

export const orderStatusSchema = z.enum(['awaiting_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'])
export type OrderStatus = z.infer<typeof orderStatusSchema>
export const deliveryTypeSchema = z.enum(['delivery', 'pickup'])
export type DeliveryType = z.infer<typeof deliveryTypeSchema>

// Настройки доставки задаёт магазин. Пустая цена — бесплатно.
export const deliveryInputSchema = z
  .object({
    selfDelivery: z.boolean(),
    price: z.string().regex(/^$|^\d{1,6}([.,]\d{1,2})?$/, 'Цена числом, например 15'),
    areas: z.string().trim().max(300, 'Не больше 300 символов'),
    pickup: z.boolean(),
  })
  .refine((value) => value.selfDelivery || value.pickup, { path: ['pickup'], message: 'Выберите доставку или самовывоз' })
export type DeliveryInput = z.infer<typeof deliveryInputSchema>

export const contactSchema = z.object({
  name: nameSchema,
  phone: phoneInputSchema,
  address: z.string().trim().max(300, 'Не больше 300 символов'),
})

export const checkoutInputSchema = z.object({
  // Повторная отправка той же формы не создаёт второй заказ.
  key: z.uuid(),
  choices: z
    .array(z.object({ shopId: idSchema, type: deliveryTypeSchema }))
    .min(1)
    .max(CART_LIMIT),
  contact: contactSchema,
  // Сумма, которую видел покупатель: если цены изменились, заказ не создаётся.
  expectedTotal: z.number().nonnegative(),
})
export type CheckoutInput = z.infer<typeof checkoutInputSchema>

const orderItemSchema = z.object({ productId: idSchema, title: z.string(), price: z.number(), qty: z.number().int() })

export const checkoutPreviewSchema = z.object({
  shops: z.array(
    z.object({
      shopId: idSchema,
      shopName: z.string(),
      pickupAddress: z.string(),
      items: z.array(orderItemSchema.extend({ available: z.number().int().nullable() })),
      subtotal: z.number(),
      options: z.array(z.object({ type: deliveryTypeSchema, price: z.number(), areas: z.string() })),
    }),
  ),
})
export type CheckoutPreview = z.infer<typeof checkoutPreviewSchema>

export const paymentSchema = z.object({
  checkoutId: idSchema,
  total: z.number(),
  status: z.enum(['pending', 'paid', 'expired', 'refund_required', 'refunded']),
  expiresAt: z.string(),
  test: z.boolean(),
})
export type Payment = z.infer<typeof paymentSchema>

export const mediaSchema = z.object({ url: z.string(), kind: z.enum(['photo', 'video']) })
export type Media = z.infer<typeof mediaSchema>

export const complaintKindSchema = z.enum(['not_received', 'problem'])
export const complaintStatusSchema = z.enum(['open', 'resolved', 'rejected'])
// Жалоба, как её видят участники заказа.
export const orderComplaintSchema = z.object({
  kind: complaintKindSchema,
  status: complaintStatusSchema,
  reason: z.string(),
  // Название товара, если жалоба на один товар, а не на весь заказ.
  item: z.string().nullable(),
  refundAmount: z.number().nullable(),
  note: z.string().nullable(),
  createdAt: z.string(),
  files: z.array(mediaSchema),
})
export type OrderComplaint = z.infer<typeof orderComplaintSchema>

const orderLineSchema = orderItemSchema.extend({ id: idSchema })
const ownReviewSchema = z.object({ rating: z.number().int(), body: z.string(), hidden: z.boolean(), files: z.array(mediaSchema) })

export const complaintInputSchema = z.object({
  itemId: idSchema.nullable(),
  reason: z.string().trim().min(10, 'Опишите проблему: не меньше 10 символов').max(1000, 'Не больше 1000 символов'),
})
export type ComplaintInput = z.infer<typeof complaintInputSchema>

export const reviewInputSchema = z.object({
  rating: z.number().int('Поставьте оценку').min(1, 'Поставьте оценку').max(5),
  body: z.string().trim().max(2000, 'Не больше 2000 символов'),
})
export type ReviewInput = z.infer<typeof reviewInputSchema>

export const decisionSchema = z
  .object({
    decision: z.enum(['reject', 'full', 'percent']),
    percent: z.number().int('Целое число от 1 до 100').min(1, 'От 1 до 100').max(100, 'От 1 до 100').optional(),
    note: z.string().trim().min(1, 'Напишите пояснение').max(300, 'Не больше 300 символов'),
  })
  .refine((value) => value.decision !== 'percent' || value.percent !== undefined, { path: ['percent'], message: 'Укажите процент' })
export type DecisionInput = z.infer<typeof decisionSchema>

export const reviewSchema = z.object({
  id: idSchema,
  rating: z.number().int(),
  body: z.string(),
  author: z.string(),
  createdAt: z.string(),
  files: z.array(mediaSchema),
})
export type Review = z.infer<typeof reviewSchema>

export const adminReviewSchema = reviewSchema.extend({
  phone: z.string(),
  productId: idSchema,
  productTitle: z.string(),
  shopName: z.string(),
  hidden: z.boolean(),
})
export type AdminReview = z.infer<typeof adminReviewSchema>

const moneySummary = {
  // Ждёт окончания срока жалобы, заморожено жалобой, можно выплатить, уже выплачено.
  waiting: z.number(),
  frozen: z.number(),
  available: z.number(),
  paid: z.number(),
}
export const balanceSchema = z.object({ ...moneySummary, holdDays: z.number().int() })
export type Balance = z.infer<typeof balanceSchema>
export const adminPayoutSchema = z.object({
  ...moneySummary,
  shopId: idSchema,
  shopName: z.string(),
  ownerName: z.string(),
  ownerPhone: z.string(),
})
export type AdminPayout = z.infer<typeof adminPayoutSchema>
export const payoutSchema = z.object({ amount: z.number().positive() })

export const settingsSchema = z.object({
  holdDays: z.number('Целое число от 1 до 30').int('Целое число от 1 до 30').min(1, 'От 1 до 30 дней').max(30, 'От 1 до 30 дней'),
})
export type Settings = z.infer<typeof settingsSchema>

const orderBase = {
  id: idSchema,
  status: orderStatusSchema,
  items: z.array(orderLineSchema),
  subtotal: z.number(),
  deliveryPrice: z.number(),
  total: z.number(),
  deliveryType: deliveryTypeSchema,
  createdAt: z.string(),
  confirmDeadline: z.string().nullable(),
  deliverDeadline: z.string().nullable(),
  arrivedAt: z.string().nullable(),
  cancelReason: z.string().nullable(),
}

export const buyerOrderSchema = z.object({
  ...orderBase,
  shopName: z.string(),
  shopSlug: z.string(),
  shopAddress: z.string(),
  shopPhone: z.string(),
  checkoutId: idSchema,
  refunded: z.boolean(),
  // Есть только пока заказ ждёт получения.
  // Сам QR в заказе не передаётся: его выдаёт отдельный запрос после кнопки «Показать QR».
  qrAvailable: z.boolean(),
  // Открытая жалоба: выплата по заказу заморожена.
  disputed: z.boolean(),
  // Можно ли подать жалобу сейчас и до какого времени.
  canComplain: z.boolean(),
  complainUntil: z.string().nullable(),
  complaint: orderComplaintSchema.nullable(),
  items: z.array(orderLineSchema.extend({ review: ownReviewSchema.nullable() })),
  canReview: z.boolean(),
})
export type BuyerOrder = z.infer<typeof buyerOrderSchema>

export const qrSchema = z.object({ token: z.string(), expiresIn: z.number().int() })
export type Qr = z.infer<typeof qrSchema>

export const complaintSchema = z.object({
  id: idSchema,
  status: complaintStatusSchema,
  kind: complaintKindSchema,
  reason: z.string(),
  item: z.string().nullable(),
  // От этой суммы считается процент: товар из жалобы или все товары заказа.
  base: z.number(),
  files: z.array(mediaSchema),
  refundAmount: z.number().nullable(),
  note: z.string().nullable(),
  createdAt: z.string(),
  orderId: idSchema,
  total: z.number(),
  shopId: idSchema,
  shopName: z.string(),
  shopPhone: z.string(),
  shopBlocked: z.boolean(),
  shopComplaints: z.number().int(),
  // Переписка покупателя с магазином по этому заказу, если она была.
  conversationId: idSchema.nullable(),
  buyerName: z.string(),
  buyerPhone: z.string(),
  // Кто и когда отметил доставку: сканированием QR или администратор без QR.
  delivered: z.object({ name: z.string(), phone: z.string(), at: z.string(), byAdmin: z.boolean() }).nullable(),
  rejectedScans: z.number().int(),
})
export type Complaint = z.infer<typeof complaintSchema>

// Продавец не получает QR: его показывает только покупатель.
export const sellerOrderSchema = z.object({
  ...orderBase,
  contact: z.object({ name: z.string(), phone: z.string(), address: z.string() }),
  disputed: z.boolean(),
  complaint: orderComplaintSchema.nullable(),
})
export type SellerOrder = z.infer<typeof sellerOrderSchema>

export const deliverByQrSchema = z.object({ token: z.string().min(1).max(200) })
export const cancelSchema = z.object({ reason: z.string().trim().min(1, 'Напишите причину').max(300, 'Не больше 300 символов') })

// Заказ, по которому администратор может отметить доставку, если QR отсканировать не получается.
export const adminOrderSchema = z.object({
  ...orderBase,
  shopName: z.string(),
  shopPhone: z.string(),
  contact: z.object({ name: z.string(), phone: z.string(), address: z.string() }),
})
export type AdminOrder = z.infer<typeof adminOrderSchema>

// Сервер сам ходит по этому адресу, поэтому принимаются только известные службы push.
const PUSH_HOSTS = ['fcm.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com']
export const pushSubscriptionSchema = z.object({
  endpoint: z
    .url({ protocol: /^https$/ })
    .max(1000)
    .refine((value) => {
      const host = new URL(value).hostname
      return PUSH_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`))
    }, 'Неизвестная служба уведомлений'),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
})
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>

// Один текст для центра уведомлений, push и SMS.
export function notificationMessage(type: Notification['type'], payload: Notification['payload']): { text: string; url: string } {
  const { shopName, reason, orderId, conversationId } = payload
  const chat = conversationId ? `/chats/${conversationId}` : '/chats'
  const order = orderId ? `/orders/${orderId}` : '/orders'
  const because = reason ? ` Причина: ${reason}` : ''
  switch (type) {
    case 'application.approved':
      return { text: `Магазин «${shopName}» одобрен. Теперь у вас есть кабинет продавца.`, url: '/profile/shop' }
    case 'application.rejected':
      return { text: `Заявка на магазин «${shopName}» отклонена.${because}`, url: '/profile/shop' }
    case 'order.new':
      return { text: `Новый заказ №${orderId}. Подтвердите его в течение ${CONFIRM_HOURS} часов.`, url: '/seller/orders' }
    case 'order.confirmed':
      return { text: `Магазин «${shopName}» подтвердил заказ №${orderId}.`, url: order }
    case 'order.arrived':
      return { text: `Курьер магазина «${shopName}» на месте. Заказ №${orderId}.`, url: order }
    case 'order.delivered':
      return { text: `Заказ №${orderId} отмечен полученным. Не получили? Нажмите «Я не получил».`, url: order }
    case 'order.disputed':
      return { text: `Жалоба покупателя по заказу №${orderId}. Выплата по нему заморожена.`, url: '/seller/orders' }
    case 'complaint.decided':
      return { text: `Решение по вашей жалобе на заказ №${orderId}.${because}`, url: order }
    case 'complaint.closed':
      return { text: `Решение по жалобе на заказ №${orderId}.${because}`, url: '/seller/orders' }
    case 'message.new':
      return { text: `Новое сообщение по заказу №${orderId}.`, url: chat }
    case 'support.new':
      return { text: 'Новое обращение в поддержку.', url: '/admin' }
    case 'support.reply':
      return { text: 'Поддержка ответила на ваше обращение.', url: chat }
    case 'order.cancelled':
      return { text: `Заказ №${orderId} отменён.${because}`, url: '/seller/orders' }
    case 'admin.login':
      return { text: `Вход администратора: ${reason}. Если это не вы, смените пароль.`, url: '/admin' }
    case 'admin.alert':
      return { text: reason ?? 'Проверьте сайт.', url: '/admin' }
    case 'order.refunded':
      return { text: `Заказ №${orderId} отменён, деньги возвращаются.${because}`, url: order }
  }
}

// Чаты. Новые сообщения сервер отмечает событием с номером чата, сами они читаются через API.
export const SOCKET_PATH = '/api/v1/socket'
export const MESSAGE_MAX = 2000

export const ticketTopics = ['order', 'payment', 'refund', 'delivery', 'other'] as const
export const ticketTopicSchema = z.enum(ticketTopics)
export type TicketTopic = z.infer<typeof ticketTopicSchema>
export const topicNames: Record<TicketTopic, string> = {
  order: 'Заказ',
  payment: 'Оплата',
  refund: 'Возврат',
  delivery: 'Доставка',
  other: 'Другое',
}
export const ticketStatusSchema = z.enum(['new', 'in_progress', 'closed'])
export type TicketStatus = z.infer<typeof ticketStatusSchema>
export const ticketStatusNames: Record<TicketStatus, string> = { new: 'Новое', in_progress: 'В работе', closed: 'Закрыто' }

export const conversationSchema = z.object({
  id: idSchema,
  type: z.enum(['shop', 'support']),
  // Кем смотрящий приходится чату. observer — администратор читает переписку с магазином и не пишет в неё.
  role: z.enum(['buyer', 'seller', 'author', 'staff', 'observer']),
  title: z.string(),
  orderId: idSchema.nullable(),
  topic: ticketTopicSchema.nullable(),
  status: ticketStatusSchema.nullable(),
  // Кто обратился — только для поддержки.
  person: z.object({ name: z.string(), phone: z.string() }).nullable(),
  lastText: z.string(),
  updatedAt: z.string(),
  unread: z.number().int(),
})
export type Conversation = z.infer<typeof conversationSchema>

export const messageSchema = z.object({
  id: idSchema,
  body: z.string(),
  files: z.array(mediaSchema),
  mine: z.boolean(),
  author: z.string(),
  createdAt: z.string(),
})
export type Message = z.infer<typeof messageSchema>

// key придумывает браузер: повторная отправка того же черновика не создаёт второе сообщение.
export const messageInputSchema = z.object({ key: z.uuid(), body: z.string().trim().max(MESSAGE_MAX, 'Не больше 2000 символов') })
export type MessageInput = z.infer<typeof messageInputSchema>
export const ticketInputSchema = z.object({
  key: z.uuid(),
  topic: ticketTopicSchema,
  orderId: idSchema.nullable(),
  body: z.string().trim().min(3, 'Опишите вопрос').max(MESSAGE_MAX, 'Не больше 2000 символов'),
})
export type TicketInput = z.infer<typeof ticketInputSchema>
export const ticketStatusInputSchema = z.object({ status: ticketStatusSchema })
export const openChatSchema = z.object({ orderId: idSchema })
export const createdSchema = z.object({ id: idSchema })
export const unreadSchema = z.object({ buyer: z.number().int(), seller: z.number().int(), staff: z.number().int() })
export type Unread = z.infer<typeof unreadSchema>

// Заказы, которые можно приложить к обращению: свои покупки и продажи своего магазина.
export const ticketOrderSchema = z.object({
  id: idSchema,
  side: z.enum(['purchase', 'sale']),
  shopName: z.string(),
  total: z.number(),
  createdAt: z.string(),
})
export type TicketOrder = z.infer<typeof ticketOrderSchema>
