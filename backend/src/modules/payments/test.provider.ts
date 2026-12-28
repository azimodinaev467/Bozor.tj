import { randomUUID } from 'node:crypto'
import type { PaymentProvider } from './payment.provider'

// Тестовая оплата: деньги не списываются. В production не подключается (см. app.ts).
export function createTestProvider(): PaymentProvider {
  return {
    name: 'test',
    test: true,
    async createPayment() {
      return { ref: `test-${randomUUID()}` }
    },
    async refund() {},
  }
}
