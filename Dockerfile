# 多阶段构建：builder 只按 uv.lock 安装依赖；runtime 只保留 venv 与运行必需文件。
# 官方概念：多阶段构建能让最终镜像不带编译工具与源码缓存，体积更小、攻击面更小。
# 当前实现：本仓库是 uv workspace，根 pyproject 通过 members 声明 apps/* 与 packages/*。

FROM python:3.14-slim AS builder

# 官方概念：pip 是 Python 官方包安装器；这里只装 uv，依赖本身仍由 uv.lock 精确控制。
# 当前实现：固定 uv 版本，避免远端构建因工具版本漂移导致 lock 解析差异。
RUN pip install --no-cache-dir uv==0.12.15

# 官方概念：ENV 在构建阶段写入镜像环境变量，后续 RUN 与最终镜像都会继承。
# 当前实现：UV_COMPILE_BYTECODE 预编译 pyc 加快冷启动；UV_LINK_MODE=copy 避免跨挂载点硬链接失败。
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy

WORKDIR /app

# 官方概念：先只复制依赖清单，依赖未变时这一层可命中 Docker 构建缓存。
# 当前实现：uv.lock 锁定全部版本，--frozen 禁止 Dockerfile 静默改 lock。
COPY pyproject.toml uv.lock ./
COPY apps ./apps
COPY packages ./packages

# 官方概念：uv sync 按 lock 把 workspace 成员装进 /app/.venv；--no-dev 去掉测试依赖；
#          --no-editable 让源码真正复制进 site-packages，runtime 阶段不依赖源码目录。
# 当前实现：--all-packages 是多包仓库的必填项，否则只同步根项目（根项目没有 build-system）。
RUN --mount=type=cache,target=/root/.cache/uv \
    uv sync --frozen --all-packages --no-dev --no-editable

# ── 运行阶段 ─────────────────────────────────────────────────────────────
FROM python:3.14-slim AS runtime

WORKDIR /app

# 官方概念：COPY --from 从上一阶段挑选文件，而不是把 builder 整体带进生产镜像。
# 当前实现：只带 venv、Alembic 配置与迁移目录；app 包已经随 --no-editable 装进 venv。
COPY --from=builder /app/.venv /app/.venv
COPY --from=builder /app/apps/api/alembic.ini /app/apps/api/alembic.ini
COPY --from=builder /app/apps/api/migrations /app/apps/api/migrations

# 官方概念：PATH 前置让容器直接用 venv 里的 uvicorn/alembic，无需 activate。
# 当前实现：PYTHONUNBUFFERED=1 让 loguru 的 stdout 日志实时刷出，便于 Fly 日志采集。
ENV PATH="/app/.venv/bin:$PATH" \
    PYTHONUNBUFFERED=1

EXPOSE 8000

# 官方概念：CMD 的 shell 形式允许展开环境变量；Fly 会把 internal_port 注入 PORT。
# 当前实现：本地直接 docker run 时没有 PORT，回退到 8000。
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
