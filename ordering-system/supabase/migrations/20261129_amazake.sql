-- 2026-11-29 ドリンクに「おにぎり屋の甘酒」（¥400）と、豆乳を加えたもの（¥450 = +50円）を追加する
--
-- 豆乳ありは別の商品「おにぎり屋の甘酒（豆乳）」として登録する（売上の集計がそのまま正しく出る・豆乳だけ売り切れにできる）
-- 注文画面では、甘酒のカードの中に「そのまま」「＋豆乳 +¥50」として並べる（名前の末尾の「（豆乳）」で見分ける）
--
-- 実行方法: Supabase ダッシュボード → SQL Editor に貼り付けて Run
-- 何度実行しても同じ結果になる（同じ名前の商品があれば追加しない）
INSERT INTO products (name, price, description, category, sort_order, is_sold_out, topping_available, image_url) SELECT 'おにぎり屋の甘酒', 400, '米と米麹だけでつくる、お米の自然な甘さを楽しむやさしい一杯', 'ドリンク', (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM products WHERE category = 'ドリンク'), false, false, '/products/amazake.webp' WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'おにぎり屋の甘酒'); INSERT INTO products (name, price, description, category, sort_order, is_sold_out, topping_available) SELECT 'おにぎり屋の甘酒（豆乳）', 450, '甘酒に豆乳を加えたもの', 'ドリンク', (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM products WHERE category = 'ドリンク'), false, false WHERE NOT EXISTS (SELECT 1 FROM products WHERE name = 'おにぎり屋の甘酒（豆乳）');
