"""线上冒烟：检查健康检查、版本接口与鉴权兜底。

运行：uv run python apps/api/scripts/smoke_prod.py [base_url]
默认 base_url 为 v2 部署地址；脚本只读，不写生产数据。
"""

import json  # 官方概念：标准库 JSON 解析；当前实现：读取仓库内 package.json 的权威版本号
import sys  # 官方概念：标准库系统接口；当前实现：读取命令行 base_url
from pathlib import Path  # 官方概念：标准库面向对象路径；当前实现：定位仓库根的版本文件

import httpx  # 官方概念：同步 HTTP 客户端；当前实现：像真实前端一样发请求

DEFAULT_BASE = "https://fuel-records.fly.dev"
# 官方概念：模块级常量；当前实现：与前端 DEFAULT_BASE_URL 一致

HEADERS = {"X-Database": "prod"}
# 官方概念：请求头常量；当前实现：冒烟走 prod 路由，但只发 GET 与错误的登录请求

REPO_ROOT = Path(__file__).resolve().parents[3]
# 官方概念：Path.parents 按层级取父目录；当前实现：从脚本位置回溯到仓库根（scripts→api→apps→root）


def expected_version() -> tuple[str, int]:
    """从仓库版本文件读期望版本，避免冒烟脚本硬编码后随发版变陈旧。"""
    pkg = json.loads((REPO_ROOT / "frontend" / "package.json").read_text(encoding="utf-8"))
    name = pkg["version"]
    code = int(
        (REPO_ROOT / "frontend" / "android" / "version.properties")
        .read_text(encoding="utf-8")
        .split("versionCode=", 1)[1]
        .splitlines()[0]
    )
    return name, code


def main() -> int:
    """按契约跑四个只读/失败路径检查。"""
    base = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_BASE
    with httpx.Client(base_url=base, timeout=20.0) as client:
        health = client.get("/health", headers=HEADERS)
        assert health.status_code == 200, health.text
        assert health.json()["status"] == "ok"
        # 官方概念：/health 非 /api/ 路径，不走信封；当前实现：部署后第一个探针

        # 官方概念：不传 header 模拟 v1 客户端原生 fetch；当前实现：公开版本接口必须默认 prod
        version = client.get("/api/v1/app/version")
        assert version.status_code == 200, version.text
        body = version.json()
        assert body["code"] == "0" and body["message"] == "success"
        want_name, want_code = expected_version()
        assert body["data"]["version_name"] == want_name, body["data"]
        assert body["data"]["version_code"] == want_code, body["data"]
        # 官方概念：成功响应是统一信封；当前实现：版本期望取自仓库版本文件，发版后不再硬编码失效

        apk = client.get("/api/v1/app/apk", headers={"Range": "bytes=0-1023"})
        assert apk.status_code in (200, 206), apk.text[:200]
        assert apk.content[:4] == b"PK\x03\x04", apk.content[:16]
        # 官方概念：APK 是 ZIP 容器，头部固定 PK\x03\x04；当前实现：确认下载来自 v2 库里的真实签名包

        me = client.get("/api/v1/auth/me", headers=HEADERS)
        assert me.status_code == 401, me.text
        assert "detail" in me.json() and "code" not in me.json()
        # 官方概念：错误响应裸 detail；当前实现：批 4/5 的异常与信封规则上线后仍成立

        login = client.post(
            "/api/v1/auth/login",
            headers=HEADERS,
            json={"username": "__smoke__", "password": "__invalid__"},
        )
        assert login.status_code == 401, login.text
        assert "detail" in login.json()
        # 官方概念：错误密码统一 401，避免账号枚举；当前实现：只读失败路径，不污染生产数据

    print(f"SMOKE OK: {base}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
