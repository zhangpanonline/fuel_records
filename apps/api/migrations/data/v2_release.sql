-- v2 发版记录：由 CI/tag 与 frontend/package.json 版本一致性校验守护。
-- 幂等：同版本名已存在则跳过，不覆盖历史发版。
INSERT INTO app_versions (version_code, version_name, apk_url, release_notes)
SELECT 20000, '2.0.0', '/api/v1/app/apk', 'v2 模块化单体重构首发'
WHERE NOT EXISTS (SELECT 1 FROM app_versions WHERE version_name = '2.0.0');
