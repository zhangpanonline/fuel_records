/** MSW handlers 汇总 — 各领域 handler 在此注册。 */
import { fuelHandlers } from './handlers/fuel'
import { expenseHandlers } from './handlers/expense'

export const handlers = [...fuelHandlers, ...expenseHandlers]
