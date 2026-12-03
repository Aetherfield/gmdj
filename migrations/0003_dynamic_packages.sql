-- 动态单子配置与订单已选配置字段
ALTER TABLE packages ADD COLUMN options_schema_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE orders ADD COLUMN options_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE orders ADD COLUMN options_summary TEXT NOT NULL DEFAULT '';
