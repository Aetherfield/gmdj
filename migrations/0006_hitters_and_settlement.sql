-- 指定打手(1~2名)、双打手派单与内部 AFF(含文本/图片证明)/分账结算字段
ALTER TABLE orders ADD COLUMN preferred_hitters_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE orders ADD COLUMN preferred_hitters_snap TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN hitter2_member_id INTEGER;
ALTER TABLE orders ADD COLUMN hitter2_name_snap TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN aff_user_id INTEGER;
ALTER TABLE orders ADD COLUMN aff_name TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN aff_proof_text TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN aff_proof_img TEXT NOT NULL DEFAULT '';
