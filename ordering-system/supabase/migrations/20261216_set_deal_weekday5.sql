-- 2026-12-16 平日のお持ち帰りのセット割を「おにぎり3個ごとに100円引き」から「5個ごとに100円引き」に変える
--
-- 決まり（何個ごとか）はプログラム（src/lib/set-deals.ts の WEEKDAY_BULK_COUNT）で変えた。
-- ここでは、セット割の商品の名前と説明を合わせる（カート・LINEの確認・管理画面に出る名前）
-- 名前を変える前でも、プログラムは以前の名前で探すので、割引はそのまま動く
--
-- 実行方法: Supabase ダッシュボード → SQL Editor に貼り付けて Run
-- 何度実行しても同じ結果になる
UPDATE products SET name = 'セット割（平日おにぎり5個）', description = '平日のお受け取りのテイクアウトで、おにぎり5個ごとに100円引き（自動）', updated_at = now() WHERE category = '割引' AND name = 'セット割（平日おにぎり3個）' AND NOT EXISTS (SELECT 1 FROM products WHERE name = 'セット割（平日おにぎり5個）');
