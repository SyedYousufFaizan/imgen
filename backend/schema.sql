-- Supabase SQL Schema Migration for Imgen
-- Copy and run this SQL query in your Supabase SQL Editor (https://supabase.com/dashboard/project/gnqougbcvmiptevybbek/sql/new)

CREATE TABLE IF NOT EXISTS public.jobs (
    id TEXT PRIMARY KEY,
    title TEXT,
    file_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued',
    progress INTEGER NOT NULL DEFAULT 0,
    logs TEXT[] NOT NULL DEFAULT '{}',
    image_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    report_data JSONB,
    error TEXT
);

-- Ensure image_url column exists if table was already created
ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS image_url TEXT;

-- Enable Row Level Security (RLS) or add permissive public policy for client access
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public full access to jobs"
ON public.jobs
FOR ALL
USING (true)
WITH CHECK (true);
