"""支出分类 Pydantic 契约：递归树节点与增删放入参。"""

from pydantic import BaseModel, Field  # 官方概念：pydantic 做数据校验；当前实现：BaseModel 定义模型、Field 声明约束


class ExpenseCategoryOut(BaseModel):
    """分类树节点：children 递归嵌套，前端按 level 判断层级。"""

    id: int
    name: str
    level: int
    sort_order: int
    children: list["ExpenseCategoryOut"] = Field(default_factory=list)
    # 官方概念：字符串前向引用让模型在定义时引用自身；Field(default_factory=list) 为每个实例创建新列表，避免共享可变默认值
    # 当前实现：children 为空数组，前端递归渲染时无需判空


class ExpenseCategoryListOut(BaseModel):
    """分类树列表出参：契约要求包一层 categories。"""

    categories: list[ExpenseCategoryOut]
    # 官方概念：外层包装保持接口稳定；当前实现：前端 fetchCategories 会读 data.categories


class CategoryCreate(BaseModel):
    """创建分类：parent_id 省略即一级。"""

    name: str = Field(..., min_length=1, max_length=50)
    parent_id: int | None = Field(None, description="父分类 id")
    sort_order: int = Field(0, description="排序权重")
    # 官方概念：默认值让字段可省；当前实现：服务端按父节点推导 level，并强制最多三级


class CategoryUpdate(BaseModel):
    """修改分类：只允许改名称与排序。"""

    name: str | None = Field(None, min_length=1, max_length=50)
    sort_order: int | None = None
    # 官方概念：字段可选以便局部更新；当前实现：level 与 parent_id 不由客户端改，防止树结构被破坏


ExpenseCategoryOut.model_rebuild()
# 官方概念：model_rebuild 解析前向引用，生成完整校验器；当前实现：自引用模型定义结束后必须调用一次
