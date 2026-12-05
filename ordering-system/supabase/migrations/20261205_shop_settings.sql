-- 2026-12-05 お店の設定（いまはテイクアウトの受け取りまでの待ち時間だけ）
--
-- takeout_lead_minutes: 今日のテイクアウトは、注文から何分後から受け取れるか（15・30・45）。
--   管理画面「注文一覧」のボタンで変える。毎日0時に15分へ戻す
--
-- 実行方法: Supabase ダッシュボード → SQL Editor に貼り付けて Run
-- 何度実行しても同じ結果になる
CREATE TABLE IF NOT EXISTS shop_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now()); ALTER TABLE shop_settings ENABLE ROW LEVEL SECURITY; INSERT INTO shop_settings (key, value) VALUES ('takeout_lead_minutes', '15') ON CONFLICT (key) DO NOTHING;
