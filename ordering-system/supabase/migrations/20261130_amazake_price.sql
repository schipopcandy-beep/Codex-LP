-- 2026-11-30 おにぎり屋の甘酒を ¥300 にする（豆乳ありは +50円のまま ¥350）
--
-- 実行方法: Supabase ダッシュボード → SQL Editor に貼り付けて Run
-- 何度実行しても同じ結果になる
UPDATE products SET price = 300, updated_at = now() WHERE name = 'おにぎり屋の甘酒'; UPDATE products SET price = 350, updated_at = now() WHERE name = 'おにぎり屋の甘酒（豆乳）';
