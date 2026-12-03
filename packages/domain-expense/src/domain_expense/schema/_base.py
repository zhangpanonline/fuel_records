"""记账域 Pydantic 出参公共工具：Decimal → JSON number。"""

from decimal import Decimal  # 官方概念：Decimal 是精确十进制数；当前实现：asyncpg 把 NUMERIC 读成 Decimal


def as_float(value: Decimal | float | int | None) -> float | None:
    """把 Decimal 转成 float；None 原样返回。"""
    # 官方概念：联合类型允许多个输入；当前实现：Pydantic JSON 模式默认把 Decimal 输出成字符串，前端契约要求 number
    if value is None:
        return None
    return float(value)


def as_required_float(value: Decimal | float | int) -> float:
    """非空数值转 float。"""
    # 官方概念：必填字段不应该收到 None；当前实现：amount 等字段用它避免 Optional 污染出参类型
    return float(value)
