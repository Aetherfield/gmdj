-- 细粒度 RBAC 权限系统：自定义角色组 + 单用户权限覆写（授予/收回）
CREATE TABLE IF NOT EXISTS roles (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_system INTEGER NOT NULL DEFAULT 0,
  perms_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

ALTER TABLE users ADD COLUMN perms_grant_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE users ADD COLUMN perms_deny_json TEXT NOT NULL DEFAULT '[]';
