/** MSW 边界 — 汇总所有领域 handler，开发时拦截真实 HTTP。 */
import { setupWorker } from 'msw/browser'
import { handlers } from './handlers'

export const worker = setupWorker(...handlers)
