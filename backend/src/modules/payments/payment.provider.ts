// Всё общение с платёжной системой идёт через этот интерфейс.
// SmartPay подключается здесь же, строго по его документации.
export interface PaymentEvent {
  eventId: string
  ref: string
  status: 'succeeded' | 'failed'
  // Сумма в дирамах, чтобы сравнивать без ошибок округления.
  cents: number
}

export interface PaymentProvider {
  name: string
  test: boolean
  createPayment(input: { checkoutId: string; cents: number }): Promise<{ ref: string }>
  refund(input: { ref: string; cents: number; refundId: string }): Promise<void>
}
