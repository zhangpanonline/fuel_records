"""Pydantic 出参公共工具：把 PostgreSQL 的 Decimal 归一化为 JSON 数字。"""

from decimal import Decimal  # 官方概念：Decimal 是 Python 标准库的十进制精确数类型；当前实现：asyncpg 把 NUMERIC 列读成 Decimal


def as_float(value: Decimal | float | int | None) -> float | None:
    """Decimal → float；None 原样返回。"""
    # 官方概念：联合类型注解允许多个输入类型；函数集中做一次类型转换，避免散落在各出参模型里
    # 当前实现：Pydantic v2 的 JSON 模式默认把 Decimal 序列化为字符串，而前端契约要求 number，所以显式转 float
    if value is None:
        return None
    return float(value)
