import { db, supabase } from '../db.js'
import { EventEmitter } from 'events'

export type JobStatus = 'queued' | 'uploading' | 'running' | 'done' | 'failed'

export interface Job {
    id: string
    title: string
    status: JobStatus
    progress: number
    logs: string[]
    imageUrl?: string | null
    createdAt: Date
    completedAt: Date | null
    reportData: Record<string, unknown> | null
    error: string | null
}

// EventEmitter() lets us push SSE updates to connected clients
export const jobEvents = new EventEmitter()

// const memoryJobs = new Map<string, Job>()

//for parsing the data fetched from the db to JSON object and also type conversions 
function mapRowToJob(row: any): Job {
    return {
        id: row.id,
        title: row.title || row.file_name || 'Untitled Job',
        status: (row.status as JobStatus) || 'queued',
        progress: Number(row.progress || 0),
        logs: Array.isArray(row.logs) ? row.logs : [],
        imageUrl: row.image_url || row.report_data?.outputImage?.fileUrl || null,
        createdAt: row.created_at ? new Date(row.created_at) : new Date(),
        completedAt: row.completed_at ? new Date(row.completed_at) : null,
        reportData: typeof row.report_data === 'string' ? JSON.parse(row.report_data) : (row.report_data || null),
        error: row.error || null,
    }
}


// function to create new jobs
export async function createJob(id: string, title: string): Promise<Job> {
    const newJob: Job = {
        id,
        title,
        status: 'queued',
        progress: 0,
        logs: [],
        imageUrl: null,
        createdAt: new Date(),
        completedAt: null,
        reportData: null,
        error: null,
    }
    // memoryJobs.set(id, newJob)

    if (supabase) {
        try {
            const { data, error } = await supabase
                .from('jobs')
                .insert({
                    id,
                    title,
                    file_name: title,
                    status: 'queued',
                    progress: 0,
                    logs: [],
                    created_at: newJob.createdAt.toISOString()
                })
                .select()
                .single()

            if (!error && data) {
                const job = mapRowToJob(data)
                // memoryJobs.set(id, job)
                return job
            } else if (error) {
                console.warn('Supabase insert notice:', error.message)
            }
        } catch (sErr: any) {
            console.warn('Supabase createJob error:', sErr.message)
        }
    }

    //this runs if the SUPABASE_URL i.e supabase is missing or not able to connect or not setup (runs the db locally with postgre)
    try {
        const query = `
            INSERT INTO public.jobs (id, title, file_name, status, progress, logs, created_at)
            VALUES ($1, $2, $2, 'queued', 0, '{}', NOW())
            RETURNING *
        `
        const res = await db.query(query, [id, title])
        if (res.rows[0]) {
            const job = mapRowToJob(res.rows[0])
            // memoryJobs.set(id, job)
            return job
        }
    } catch (err: any) {
        console.warn('PostgreSQL pool insert notice:', err.message)
    }

    return newJob
}

//function for getting specific job by id from db either supabase or postgre(is supabase is not working)
export async function getJob(id: string): Promise<Job | undefined> {
    if (supabase) {
        try {
            const { data, error } = await supabase
                .from('jobs')
                .select('*')
                .eq('id', id)
                .single()

            if (!error && data) {
                const job = mapRowToJob(data)
                // memoryJobs.set(id, job)
                return job
            }
        } catch (sErr) { }
    }

    try {
        const res = await db.query('SELECT * FROM public.jobs WHERE id = $1', [id])
        if (res.rows.length > 0) {
            const job = mapRowToJob(res.rows[0])
            // memoryJobs.set(id, job)
            return job
        }
    } catch (err) { }

    // return memoryJobs.get(id)
    return undefined
}

//function for getting all job (running as well as finished )
// from supabase or again postgre(is supabase is not working)
export async function getAllJobs(): Promise<Job[]> {
    if (supabase) {
        try {
            const { data, error } = await supabase
                .from('jobs')
                .select('*')
                .order('created_at', { ascending: false })

            if (!error && data) {
                const jobs = data.map(mapRowToJob)
                // jobs.forEach(j => memoryJobs.set(j.id, j))
                return jobs
            }
        } catch (sErr) { }
    }

    try {
        const res = await db.query('SELECT * FROM public.jobs ORDER BY created_at DESC')
        const jobs = res.rows.map(mapRowToJob)
        // jobs.forEach(j => memoryJobs.set(j.id, j))
        return jobs
    } catch (err) { }

    // return Array.from(memoryJobs.values()).sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    return []
}

//function to update individual job by ID whilst also doing validation 
//updated to supabase or postgre is supabase not working
export async function updateJob(id: string, updates: Partial<Job>): Promise<Job | null> {
    const existing = await getJob(id)
    const updatedJob: Job = {
        id,
        title: updates.title ?? existing?.title ?? 'Untitled Job',
        status: updates.status ?? existing?.status ?? 'running',
        progress: updates.progress ?? existing?.progress ?? 0,
        logs: updates.logs ?? existing?.logs ?? [],
        imageUrl: updates.imageUrl !== undefined ? updates.imageUrl : (existing?.imageUrl ?? null),
        createdAt: existing?.createdAt ?? new Date(),
        completedAt: updates.completedAt !== undefined ? updates.completedAt : (existing?.completedAt ?? null),
        reportData: updates.reportData !== undefined ? updates.reportData : (existing?.reportData ?? null),
        error: updates.error !== undefined ? updates.error : (existing?.error ?? null),
    }
    // memoryJobs.set(id, updatedJob)

    if (supabase) {
        try {
            const payload: any = {}
            if (updates.title !== undefined) {
                payload.title = updates.title
                payload.file_name = updates.title
            }
            if (updates.status !== undefined) payload.status = updates.status
            if (updates.progress !== undefined) payload.progress = updates.progress
            if (updates.imageUrl !== undefined) payload.image_url = updates.imageUrl
            if (updates.completedAt !== undefined) payload.completed_at = updates.completedAt?.toISOString() || null
            if (updates.reportData !== undefined) payload.report_data = updates.reportData
            if (updates.error !== undefined) payload.error = updates.error

            let res = await supabase
                .from('jobs')
                .update(payload)
                .eq('id', id)
                .select()
                .single()

            if (res.error && res.error.message.includes('image_url')) {
                delete payload.image_url
                res = await supabase
                    .from('jobs')
                    .update(payload)
                    .eq('id', id)
                    .select()
                    .single()
            }

            if (!res.error && res.data) {
                const sJob = mapRowToJob(res.data)
                // memoryJobs.set(id, sJob)
                jobEvents.emit('update', sJob)
                return sJob
            } else if (res.error) {
                console.warn('⚠️ Supabase update notice:', res.error.message)
            }
        } catch (sErr) { }
    }

    try {
        const fields: string[] = []
        const values: any[] = [id]

        if (updates.title !== undefined) {
            values.push(updates.title)
            fields.push(`file_name = $${values.length}`)
            fields.push(`title = $${values.length}`)
        }
        if (updates.status !== undefined) {
            values.push(updates.status)
            fields.push(`status = $${values.length}`)
        }
        if (updates.progress !== undefined) {
            values.push(updates.progress)
            fields.push(`progress = $${values.length}`)
        }
        if (updates.imageUrl !== undefined) {
            values.push(updates.imageUrl)
            fields.push(`image_url = $${values.length}`)
        }
        if (updates.completedAt !== undefined) {
            values.push(updates.completedAt)
            fields.push(`completed_at = $${values.length}`)
        }
        if (updates.reportData !== undefined) {
            values.push(JSON.stringify(updates.reportData))
            fields.push(`report_data = $${values.length}`)
        }
        if (updates.error !== undefined) {
            values.push(updates.error)
            fields.push(`error = $${values.length}`)
        }

        if (fields.length > 0) {
            const query = `
                UPDATE public.jobs
                SET ${fields.join(', ')}
                WHERE id = $1
                RETURNING *
            `
            const res = await db.query(query, values)
            if (res.rows.length > 0) {
                const pgJob = mapRowToJob(res.rows[0])
                // memoryJobs.set(id, pgJob)
                jobEvents.emit('update', pgJob)
                return pgJob
            }
        }
    } catch (err) { }

    //too give live updates to the frontend if anything in the updatedJob ojbect changes
    jobEvents.emit('update', updatedJob)
    return updatedJob
}



//function for appending logs to the job (supabase and also local postgresql if supabase not working)
export async function appendLog(id: string, line: string): Promise<void> {
    const job = await getJob(id)
    const existingLogs = job?.logs || []
    const updatedLogs = [...existingLogs, line].slice(-200)

    // if (job) {
    //     job.logs = updatedLogs
    //     memoryJobs.set(id, job)
    // }

    if (supabase) {
        try {
            await supabase
                .from('jobs')
                .update({ logs: updatedLogs })
                .eq('id', id)
        } catch (sErr) { }
    }

    try {
        const query = `
            UPDATE public.jobs
            SET logs = $2
            WHERE id = $1
        `
        await db.query(query, [id, updatedLogs])
    } catch (err) { }

    //new event for every log line appended
    jobEvents.emit('log', { jobId: id, line })
}
