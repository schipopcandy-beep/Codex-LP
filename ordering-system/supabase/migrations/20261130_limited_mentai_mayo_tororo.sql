-- 2026-11-30 期間限定おにぎりを「【期間限定】明太マヨとろろ昆布」（¥500）に入れ替える
--
-- 前の期間限定（麻辣そぼろ卵黄）は、過去の注文の記録が残るので消さずに「販売終了」のカテゴリへ移す（メニューには出なくなる）
-- 新しい期間限定は、前の期間限定と同じ並び順に入れる
--
-- 実行方法: Supabase ダッシュボード → SQL Editor に貼り付けて Run
-- 何度実行しても同じ結果になる
INSERT INTO products (name, price, description, category, sort_order, is_sold_out, topping_available, image_url) SELECT '【期間限定】明太マヨとろろ昆布', 500, '明太マヨを、海苔の代わりにとろろ昆布で包みました', 'おにぎり', COALESCE((SELECT sort_order FROM products WHERE name IN ('【期間限定】麻辣そぼろ卵黄', '麻辣そぼろ卵黄') ORDER BY sort_order LIMIT 1), (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM products WHERE category = 'おにぎり')), false, true, '/products/mentai-mayo-tororo.webp' WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = '【期間限定】明太マヨとろろ昆布'); UPDATE products SET category = '販売終了', is_sold_out = true, updated_at = now() WHERE name IN ('【期間限定】麻辣そぼろ卵黄', '麻辣そぼろ卵黄');
