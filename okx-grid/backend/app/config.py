"""网格固定参数与运行时配置。

需求固定网格参数：
- 价格区间 1200U–3000U，每 50U 一个挂单点
- 每个挂单点初始投入 100U
- 净盈利达到 10% 触发卖出
- 挂单（maker）手续费 0.08%，吃单（taker）手续费 0.1%

数据库默认本地 SQLite；把 DATABASE_URL 换成 postgresql+asyncpg://... 即可接入 Supabase。
"""

from decimal import Decimal

from pydantic import AliasChoices, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

# ── 网格参数（固定）──────────────────────────────────────────────
GRID_MIN_PRICE = Decimal("1200")
GRID_MAX_PRICE = Decimal("3000")
GRID_STEP = Decimal("50")
INITIAL_INVEST_AMOUNT = Decimal("100")
TAKE_PROFIT_RATE = Decimal("0.10")

# ── 手续费率 ────────────────────────────────────────────────────
MAKER_FEE_RATE = Decimal("0.0008")  # 0.08%：限价挂单成交
TAKER_FEE_RATE = Decimal("0.001")  # 0.10%：市价吃单成交
FEE_RATES: dict[str, Decimal] = {
    "maker": MAKER_FEE_RATE,
    "taker": TAKER_FEE_RATE,
}


def build_grid_points() -> list[Decimal]:
    """生成 1200U–3000U 内每 50U 一个的 37 个挂单点（升序）。"""
    points: list[Decimal] = []
    price = GRID_MIN_PRICE
    while price <= GRID_MAX_PRICE:
        points.append(price)
        price += GRID_STEP
    return points


GRID_POINTS: list[Decimal] = build_grid_points()
GRID_POINT_SET: set[Decimal] = set(GRID_POINTS)


class Settings(BaseSettings):
    """运行时配置：优先读环境变量 / .env，未配置时回退本地 SQLite。"""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = Field(
        default="sqlite+aiosqlite:///./okx_grid.db",
        validation_alias=AliasChoices("DATABASE_URL", "OKX_GRID_DATABASE_URL"),
    )


settings = Settings()


def grid_config_dict() -> dict[str, object]:
    """返回给前端的网格固定参数。"""
    return {
        "min_price": float(GRID_MIN_PRICE),
        "max_price": float(GRID_MAX_PRICE),
        "step": float(GRID_STEP),
        "initial_invest_amount": float(INITIAL_INVEST_AMOUNT),
        "take_profit_rate": float(TAKE_PROFIT_RATE),
        "maker_fee_rate": float(MAKER_FEE_RATE),
        "taker_fee_rate": float(TAKER_FEE_RATE),
        "grid_point_count": len(GRID_POINTS),
    }
