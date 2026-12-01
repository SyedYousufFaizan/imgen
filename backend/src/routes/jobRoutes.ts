import { Router, Request, Response } from 'express'
import { randomUUID } from 'crypto'
import {
    createJob,
    getJob,
    getAllJobs,
    updateJob,
    jobEvents
} from '../services/jobService.js'

// routes for all the job related api calls, and job processes


const router = Router()

// GET /api/job - Lists all jobs
router.get('/', async (req: Request, res: Response) => {
    try {
        const jobs = await getAllJobs()
        res.json(jobs)
    } catch (err) {
        res.status(500).json({ error: (err as Error).message })
    }
})

// GET /api/job/stream/all - global server side events stream for all real-time job updates & logs
router.get('/stream/all', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')

    res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`)

    const onUpdate = (job: any) => {
        res.write(`data: ${JSON.stringify({ type: 'job_update', job })}\n\n`)
    }

    const onLog = (data: { jobId: string; line: string }) => {
        res.write(`data: ${JSON.stringify({ type: 'job_log', jobId: data.jobId, line: data.line })}\n\n`)
    }

    jobEvents.on('update', onUpdate)
    jobEvents.on('log', onLog)

    req.on('close', () => {
        jobEvents.removeListener('update', onUpdate)
        jobEvents.removeListener('log', onLog)
    })
})

// GET /api/job/:id - Get job by ID
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const id = String(req.params.id)
        const job = await getJob(id)
        if (!job) {
            return res.status(404).json({ error: 'Job not found' })
        }
        res.json(job)
    } catch (err) {
        res.status(500).json({ error: (err as Error).message })
    }
})

// POST /api/job - Create a job
router.post('/', async (req: Request, res: Response) => {
    try {
        const { title, id } = req.body
        if (!title) {
            return res.status(400).json({ error: 'title is required' })
        }
        const jobId = id ? String(id) : randomUUID()
        const job = await createJob(jobId, String(title))
        res.status(201).json(job)
    } catch (err) {
        res.status(500).json({ error: (err as Error).message })
    }
})

// PATCH /api/job/:id - Update job status/progress/details
router.patch('/:id', async (req: Request, res: Response) => {
    try {
        const id = String(req.params.id)
        const updated = await updateJob(id, req.body)
        if (!updated) {
            return res.status(404).json({ error: 'Job not found' })
        }
        res.json(updated)
    } catch (err) {
        res.status(500).json({ error: (err as Error).message })
    }
})

// GET /api/job/:id/stream - SSE live updates for job progress and logs for a single job ID
router.get('/:id/stream', async (req: Request, res: Response) => {
    const id = String(req.params.id)
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')

    const initialJob = await getJob(id)
    if (initialJob) {
        res.write(`data: ${JSON.stringify({ type: 'init', job: initialJob })}\n\n`)
    }

    const onUpdate = (job: any) => {
        if (job.id === id) {
            res.write(`data: ${JSON.stringify({ type: 'update', job })}\n\n`)
        }
    }

    const onLog = (data: { jobId: string; line: string }) => {
        if (data.jobId === id) {
            res.write(`data: ${JSON.stringify({ type: 'log', line: data.line })}\n\n`)
        }
    }

    jobEvents.on('update', onUpdate)
    jobEvents.on('log', onLog)

    req.on('close', () => {
        jobEvents.removeListener('update', onUpdate)
        jobEvents.removeListener('log', onLog)
    })
})

export default router
