.PHONY: alembic-connect db-migrate db-upgrade db-release test frontend-test frontend-build frontend-guard check-version ci

# 连接数据库并查看当前迁移版本（同时验证配置连通性）
alembic-connect:
	uv run alembic -c apps/api/alembic.ini current

# 创建数据库迁移文件，用法：make db-migrate message="变更说明"
db-migrate:
	uv run alembic -c apps/api/alembic.ini revision --autogenerate -m "${message}"

# 将迁移应用到数据库最新版本
db-upgrade:
	uv run alembic -c apps/api/alembic.ini upgrade head

# 写入 v2 发版记录（幂等，CI tag 校验依赖它）
db-release:
	uv run python apps/api/scripts/apply_release.py

# 后端测试
test:
	uv run pytest -q

# 前端测试与构建（mock 关闭，走真实接口形态）
frontend-test:
	cd frontend && npm test

frontend-build:
	cd frontend && VITE_USE_MOCK=false npm run build

# 发版守护：扫描构建产物，确保真登录链路在、假登录占位代码不在（与 CI 同一脚本）
frontend-guard:
	uv run python scripts/check_no_fake_auth.py

# 校验 tag / package.json / v2_release.sql 版本一致
check-version:
	uv run python apps/api/scripts/check_version.py $(tag)

# 本地跑完整 CI 等价检查（提交前必须跑，绿了才提交）
ci: test frontend-test frontend-build frontend-guard check-version

