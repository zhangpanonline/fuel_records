"""把已签名的 v2 APK 上传到既有 Supabase Storage 公共桶（供 /api/v1/app/apk 回源）。

用法：
    SUPABASE_URL=... SUPABASE_SERVICE_KEY=... \
        uv run python apps/api/scripts/upload_apk.py [apk路径]

默认路径为 frontend/android/app/build/outputs/apk/release/app-release.apk。
脚本只读本机文件、只写旧项目 Storage；敏感值从环境变量读取，不进仓库。
"""

import os  # 官方概念：标准库环境变量接口；当前实现：读取 Supabase 地址与服务密钥
import sys  # 官方概念：标准库系统接口；当前实现：读取可选命令行参数
from pathlib import Path  # 官方概念：标准库路径对象；当前实现：基于脚本位置定位 APK

import httpx  # 官方概念：HTTP 客户端；当前实现：调用 Supabase Storage REST API

DEFAULT_APK = (
    Path(__file__).resolve().parents[3]
    / "frontend"
    / "android"
    / "app"
    / "build"
    / "outputs"
    / "apk"
    / "release"
    / "app-release.apk"
)
# 官方概念：基于 __file__ 定位，避免依赖当前工作目录；当前实现：指向 Gradle 默认产物路径


def main() -> int:
    """上传 APK；任一凭据缺失或上传失败都直接非零退出。"""
    apk_path = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_APK
    supabase_url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    service_key = os.environ.get("SUPABASE_SERVICE_KEY", "")
    if not supabase_url or not service_key:
        print("缺少 SUPABASE_URL 或 SUPABASE_SERVICE_KEY", file=sys.stderr)
        return 1
    if not apk_path.is_file():
        print(f"APK 不存在: {apk_path}", file=sys.stderr)
        return 1

    # 官方概念：x-upsert=true 表示同名对象存在时覆盖，适合发版场景
    # 当前实现：沿用 v1 的公共桶路径 apk/fuel_records.apk，客户端下载路径不变
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/octet-stream",
        "x-upsert": "true",
    }
    response = httpx.post(
        f"{supabase_url}/storage/v1/object/apk/fuel_records.apk",
        headers=headers,
        content=apk_path.read_bytes(),
        timeout=120.0,
    )
    if not response.is_success:
        print(f"上传失败 {response.status_code}: {response.text}", file=sys.stderr)
        return 1
    print(f"APK 已上传: {apk_path} ({apk_path.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
