BEGIN;

-- The master's /stats in the bot (owner, 2026-12-18: "nechtasiga bot javob bera oldi, nechtasi
-- javobdan qoniqdi, AI xarajati qancha bo'ldi, foydalanuvchilar telegram kanalga a'zo bo'ldimi").
-- Answered / failed questions and AI cost come from tables that already exist (ai_requests,
-- llm_spend_log); these two hold what was not kept anywhere. No message text, no name:
-- a Telegram id, a message id, a yes / no and times. src/services/bot-insights.js. Down: migrations/down/.

-- 👍 / 👎 under a bot answer: one press per answer message (the buttons leave after it).
CREATE TABLE IF NOT EXISTS public.tg_answer_votes (
    chat_id    bigint      NOT NULL,
    message_id bigint      NOT NULL,
    helpful    boolean     NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (chat_id, message_id)
);
CREATE INDEX IF NOT EXISTS tg_answer_votes_created_idx ON public.tg_answer_votes (created_at);

-- The required channel's membership as the bot last saw it, and when a person the bot had
-- seen outside the channel joined it.
CREATE TABLE IF NOT EXISTS public.tg_channel_membership (
    telegram_user_id bigint      PRIMARY KEY,
    is_member        boolean     NOT NULL,
    first_checked_at timestamptz NOT NULL DEFAULT now(),
    checked_at       timestamptz NOT NULL DEFAULT now(),
    joined_at        timestamptz,
    left_at          timestamptz
);

-- Server-side only, like the bot's other tables.
ALTER TABLE public.tg_answer_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tg_channel_membership ENABLE ROW LEVEL SECURITY;

COMMIT;
