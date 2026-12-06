-- 2026-12-06 2027年1月〜3月の平日（月〜金）は、10:30開店にする
--
-- 日付ごとの設定（takeout_schedule）に、1/1〜3/31の平日を「10:30開店」で登録する
-- 閉店時刻と営業する・しないは、曜日の設定（business_hours_weekly）のまま
-- すでに日付ごとの設定がある日：休みの日はそのまま。10:30より早く開ける設定だけ10:30に直す
-- 管理画面「営業日」で、1日ずつ変えたり、曜日の設定に戻したりできる
--
-- 実行方法: Supabase ダッシュボード → SQL Editor に貼り付けて Run
-- 何度実行しても同じ結果になる
INSERT INTO takeout_schedule (date, is_open, open_time, close_time, updated_at) SELECT d::date, coalesce(w.is_open, true), '10:30', coalesce(w.close_time, '14:00'), now() FROM generate_series(date '2027-01-01', date '2027-03-31', interval '1 day') AS d LEFT JOIN business_hours_weekly w ON w.weekday = extract(dow from d)::int WHERE extract(isodow from d) BETWEEN 1 AND 5 ON CONFLICT (date) DO UPDATE SET open_time = '10:30', updated_at = now() WHERE takeout_schedule.is_open AND takeout_schedule.open_time < '10:30';
