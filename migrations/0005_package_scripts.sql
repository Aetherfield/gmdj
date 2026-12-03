-- 动态单子 once / changed 脚本字段
ALTER TABLE packages ADD COLUMN script_once TEXT NOT NULL DEFAULT '';
ALTER TABLE packages ADD COLUMN script_changed TEXT NOT NULL DEFAULT '';
