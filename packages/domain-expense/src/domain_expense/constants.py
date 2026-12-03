"""记账域常量：认证域接入前的临时用户身份。"""

PLACEHOLDER_USER_ID = 1
# 官方概念：模块级常量在 import 时确定一次；当前实现：批 9 前所有新数据归属用户 1，届时被 current_user 替换

MAX_CATEGORY_LEVEL = 3
# 官方概念：业务规则用常量表达，避免魔法数字散落；当前实现：与前端 expenseUtils.MAX_CATEGORY_LEVEL 一致
