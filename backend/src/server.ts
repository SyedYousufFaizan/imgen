import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import path from 'path'
import mainRouter from './routes/mainRoutes.js'
import jobRouter from './routes/jobRoutes.js'
import { initDb } from './db.js'

dotenv.config()

const app = express()
const PORT = process.env.PORT ?? 4000

app.use(cors())
app.use(express.json())

// Serve generated output images statically
app.use('/outputs', express.static(path.join(process.cwd(), 'outputs')))

// API Routes
app.use('/api/', mainRouter)
app.use('/api/job/', jobRouter)

// Health check for the Node server itself
app.get('/api/health', (_, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// Initialize DB schema and start server
initDb().then(() => {
    app.listen(PORT, () => {
        console.log(`Image gen server running on http://localhost:${PORT}`)
    })
})