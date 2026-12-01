-- 2026-12-01 イベントの予約（LINEから名前と人数で予約する）
--
-- shop_events        : 予約を受け付けるイベント（タイトル・日時・定員）。管理画面「イベント予約」で登録する
-- event_reservations : お客様の予約（名前・人数）。read_at が空なら未読、cancelled_at があれば取り消し
-- staff_line_targets : 休業日・営業時間外に入った予約を、LINEで知らせるお店の人
--
-- 実行方法: Supabase ダッシュボード → SQL Editor に貼り付けて Run
-- 何度実行しても同じ結果になる
CREATE TABLE IF NOT EXISTS shop_events (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), title TEXT NOT NULL, starts_at TIMESTAMPTZ NOT NULL, capacity INTEGER CHECK (capacity IS NULL OR capacity > 0), is_open BOOLEAN NOT NULL DEFAULT true, created_at TIMESTAMPTZ NOT NULL DEFAULT now()); CREATE TABLE IF NOT EXISTS event_reservations (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), event_id UUID NOT NULL REFERENCES shop_events (id) ON DELETE CASCADE, line_user_id TEXT NOT NULL, name TEXT NOT NULL, party_size INTEGER NOT NULL CHECK (party_size BETWEEN 1 AND 99), created_at TIMESTAMPTZ NOT NULL DEFAULT now(), read_at TIMESTAMPTZ, cancelled_at TIMESTAMPTZ); CREATE INDEX IF NOT EXISTS idx_event_reservations_event_id ON event_reservations (event_id); CREATE INDEX IF NOT EXISTS idx_event_reservations_unread ON event_reservations (created_at) WHERE read_at IS NULL; CREATE TABLE IF NOT EXISTS staff_line_targets (line_user_id TEXT PRIMARY KEY, name TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now()); ALTER TABLE shop_events ENABLE ROW LEVEL SECURITY; ALTER TABLE event_reservations ENABLE ROW LEVEL SECURITY; ALTER TABLE staff_line_targets ENABLE ROW LEVEL SECURITY;
