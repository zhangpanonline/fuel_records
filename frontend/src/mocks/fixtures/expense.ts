/** expense 领域 mock 假数据 — 三级分类树 + 记账记录 */
import type { ExpenseCategory, Expense, MultiSummaryResponse } from '@expense/types'

/** 真实后端 prod 库分类树快照（2026-11-18 抓取，9 一级/24 二级/48 三级，id 3~100） */
export const mockCategories: ExpenseCategory[] = [
  {
    id: 3, name: '日常消费', level: 1, sort_order: 0, children: [
      {
        id: 4, name: '一日三餐', level: 2, sort_order: 0, children: [
          { id: 5, name: '早餐', level: 3, sort_order: 0, children: [] },
          { id: 6, name: '午餐', level: 3, sort_order: 0, children: [] },
          { id: 7, name: '晚餐', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 29, name: '零食饮料', level: 2, sort_order: 0, children: [
          { id: 30, name: '线上点单', level: 3, sort_order: 0, children: [] },
          { id: 32, name: '线下购买', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 47, name: '寄取快递', level: 2, sort_order: 0, children: [
          { id: 48, name: '寄快递', level: 3, sort_order: 0, children: [] },
          { id: 86, name: '取快递', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 69, name: '聚餐', level: 2, sort_order: 0, children: [
          { id: 70, name: '家人', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 79, name: '水果', level: 2, sort_order: 0, children: [
          { id: 80, name: '水果', level: 3, sort_order: 0, children: [] },
        ],
      },
    ],
  },
  {
    id: 12, name: '学习资料', level: 1, sort_order: 0, children: [
      {
        id: 14, name: '课程', level: 2, sort_order: 0, children: [
          { id: 15, name: 'AI大全栈', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 93, name: 'VPN', level: 2, sort_order: 0, children: [
          { id: 94, name: 'iGuge', level: 3, sort_order: 0, children: [] },
        ],
      },
    ],
  },
  {
    id: 16, name: '居家生活', level: 1, sort_order: 0, children: [
      {
        id: 25, name: '水电气网', level: 2, sort_order: 0, children: [
          { id: 26, name: '电', level: 3, sort_order: 0, children: [] },
          { id: 27, name: '话费', level: 3, sort_order: 0, children: [] },
          { id: 49, name: '买水', level: 3, sort_order: 0, children: [] },
          { id: 84, name: '网费', level: 3, sort_order: 0, children: [] },
          { id: 97, name: '物业费', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 52, name: '居家维修', level: 2, sort_order: 0, children: [
          { id: 53, name: '水电维修', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 64, name: '生活用品', level: 2, sort_order: 0, children: [
          { id: 65, name: '洗漱用品', level: 3, sort_order: 0, children: [] },
          { id: 95, name: '雨伞', level: 3, sort_order: 0, children: [] },
          { id: 96, name: '保温杯', level: 3, sort_order: 0, children: [] },
          { id: 99, name: '吹风机', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 82, name: '看病买药', level: 2, sort_order: 0, children: [
          { id: 83, name: '买药', level: 3, sort_order: 0, children: [] },
          { id: 100, name: '保健品', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 87, name: '日用消耗', level: 2, sort_order: 0, children: [
          { id: 88, name: '驱蚊杀虫', level: 3, sort_order: 0, children: [] },
          { id: 98, name: '牙线', level: 3, sort_order: 0, children: [] },
        ],
      },
    ],
  },
  {
    id: 17, name: '租房', level: 1, sort_order: 0, children: [
      {
        id: 23, name: '日用品', level: 2, sort_order: 0, children: [
          { id: 24, name: '非一次性耗材', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 54, name: '水', level: 2, sort_order: 0, children: [
          { id: 55, name: '矿泉水', level: 3, sort_order: 0, children: [] },
          { id: 61, name: '水费', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 62, name: '房费', level: 2, sort_order: 0, children: [
          { id: 63, name: '房费', level: 3, sort_order: 0, children: [] },
        ],
      },
    ],
  },
  {
    id: 33, name: '出行/交通工具', level: 1, sort_order: 0, children: [
      {
        id: 34, name: '公共交通', level: 2, sort_order: 0, children: [
          { id: 35, name: '打车', level: 3, sort_order: 0, children: [] },
          { id: 36, name: '公交地铁', level: 3, sort_order: 0, children: [] },
          { id: 45, name: '高铁火车', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 37, name: '汽车', level: 2, sort_order: 0, children: [
          { id: 39, name: '加油', level: 3, sort_order: 0, children: [] },
          { id: 40, name: '保养', level: 3, sort_order: 0, children: [] },
          { id: 41, name: '保险', level: 3, sort_order: 0, children: [] },
          { id: 46, name: '停车费', level: 3, sort_order: 0, children: [] },
          { id: 92, name: '消耗品', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 38, name: '摩托车', level: 2, sort_order: 0, children: [
          { id: 42, name: '加油', level: 3, sort_order: 0, children: [] },
          { id: 43, name: '保养', level: 3, sort_order: 0, children: [] },
          { id: 44, name: '保险', level: 3, sort_order: 0, children: [] },
          { id: 81, name: '配件/消耗品', level: 3, sort_order: 0, children: [] },
          { id: 85, name: '人身装备', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 74, name: '电动车', level: 2, sort_order: 0, children: [
          { id: 75, name: '充电', level: 3, sort_order: 0, children: [] },
        ],
      },
    ],
  },
  {
    id: 56, name: '电子产品', level: 1, sort_order: 0, children: [
      {
        id: 57, name: 'Mac', level: 2, sort_order: 0, children: [
          { id: 58, name: '保养', level: 3, sort_order: 0, children: [] },
        ],
      },
    ],
  },
  {
    id: 66, name: '个人打扮', level: 1, sort_order: 0, children: [
      {
        id: 67, name: '个人收拾', level: 2, sort_order: 0, children: [
          { id: 68, name: '理发', level: 3, sort_order: 0, children: [] },
        ],
      },
      {
        id: 71, name: '穿着类', level: 2, sort_order: 0, children: [
          { id: 72, name: '袜子', level: 3, sort_order: 0, children: [] },
        ],
      },
    ],
  },
  {
    id: 76, name: '宠物', level: 1, sort_order: 0, children: [
      {
        id: 77, name: '毛绒绒', level: 2, sort_order: 0, children: [
          { id: 78, name: '洗澡', level: 3, sort_order: 0, children: [] },
        ],
      },
    ],
  },
  {
    id: 89, name: '节假日', level: 1, sort_order: 0, children: [
      {
        id: 90, name: '国庆节', level: 2, sort_order: 0, children: [
          { id: 91, name: '家人游玩', level: 3, sort_order: 0, children: [] },
        ],
      },
    ],
  },
]

function makeExpense(id: number, day: number, amount: number, l1: string, l2: string, l3: string, note = ''): Expense {
  const date = `2026-11-${String(day).padStart(2, '0')}T12:00:00`
  return {
    id, amount, category_l1: l1, category_l2: l2, category_l3: l3,
    note, expense_date: date, created_at: `${date}Z`, updated_at: null,
  }
}

/** 假账记录：金额/日期/备注保持原样，分类路径映射到真实树的对应项 */
export const mockExpenses: Expense[] = [
  makeExpense(1, 2, 15, '日常消费', '一日三餐', '早餐', '楼下'),
  makeExpense(2, 3, 45, '日常消费', '一日三餐', '午餐', ''),
  makeExpense(3, 5, 300, '出行/交通工具', '汽车', '加油', '加油'),
  makeExpense(4, 8, 6, '出行/交通工具', '公共交通', '公交地铁', ''),
  makeExpense(5, 10, 128, '居家生活', '生活用品', '洗漱用品', '周末采购'),
  makeExpense(6, 12, 38, '日常消费', '一日三餐', '晚餐', ''),
  makeExpense(7, 15, 268, '个人打扮', '穿着类', '袜子', '外套'),
  makeExpense(8, 17, 22, '日常消费', '一日三餐', '早餐', ''),
]

export const mockMultiSummary: MultiSummaryResponse = {
  current_year: 822,
  current_month: 822,
  current_week: 60,
  recent_year: 822,
  recent_month: 822,
  recent_week: 60,
}
