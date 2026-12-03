-- 动态单子联动定价规则与安全公式配置
ALTER TABLE packages ADD COLUMN pricing_rules_json TEXT NOT NULL DEFAULT '{}';
