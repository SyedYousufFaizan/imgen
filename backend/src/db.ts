import pg from 'pg'
import dotenv from 'dotenv'
import { createClient, SupabaseClient } from '@supabase/supabase-js'

dotenv.config()

const { Pool } = pg

//checks for the api key
const isSupabaseDb = process.env.DATABASE_URL?.includes('supabase.co') || process.env.DATABASE_URL?.includes('supabase.com')

//postgre sql pool
export const db = new Pool({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/imgen',
    ssl: (isSupabaseDb || process.env.NODE_ENV === 'production') ? { rejectUnauthorized: false } : false,
})

//supabase client object
export const supabase: SupabaseClient | null = (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY)
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY)
    : null

//init db function


export async function initDb(): Promise<void> {

    //sets up the postgresql tables (just in case to use if supabase dosent work)
    const createTableQuery = `
        CREATE TABLE IF NOT EXISTS public.jobs (
            id VARCHAR(255) PRIMARY KEY,
            title TEXT,
            file_name TEXT NOT NULL,
            status VARCHAR(50) NOT NULL DEFAULT 'queued',
            progress INT NOT NULL DEFAULT 0,
            logs TEXT[] NOT NULL DEFAULT '{}',
            image_url TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            completed_at TIMESTAMPTZ,
            report_data JSONB,
            error TEXT
        );
        ALTER TABLE public.jobs ADD COLUMN IF NOT EXISTS image_url TEXT;
    `
    try {
        await db.query(createTableQuery)
        console.log('PostgreSQL jobs table verified/created in database.')
    } catch (err) {
        console.warn('Could not initialize PostgreSQL pool connection:', (err as Error).message)
    }

    //checks if the supabase table is already set up
    if (supabase) {
        try {
            const { error } = await supabase.from('jobs').select('id').limit(1)
            if (error) {
                if (error.code === 'PGRST205' || error.message.includes('Could not find the table')) {
                    //sets up the sql schema in supabase if not already configured
                    console.warn(`
                    [Supabase Setup Required]
                    Table 'public.jobs' was not found in Supabase.
                    Please execute the SQL in 'schema.sql' in your Supabase SQL Editor:
                    https://supabase.com/dashboard/project/gnqougbcvmiptevybbek/sql/new
                    `)
                } else {
                    console.warn('Supabase connection warning:', error.message)
                }
            } else {
                console.log('Supabase database connection verified. Table "jobs" exists!')
            }
        } catch (sErr: any) {
            console.warn('Supabase client init check notice:', sErr.message)
        }
    }
}
