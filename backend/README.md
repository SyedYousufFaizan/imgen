# Backend Overview & Function Documentation

This document provides a complete guide to the `/backend` folder structure, configuration files, database schemas, and every function in the source code.

---

## Table of Contents
1. [Folder & Directory Structure](#folder--directory-structure)
2. [Configuration & Environment Files](#configuration--environment-files)
3. [Database Schema (`schema.sql`)](#database-schema-schemasql)
4. [Source Code & Function Breakdown (`src/`)](#source-code--function-breakdown-src)
   - [1. `src/server.ts` — Express Server Entry Point](#1-srcserver-ts--express-server-entry-point)
   - [2. `src/db.ts` — Database Initialization & Clients](#2-srcdb-ts--database-initialization--clients)
   - [3. `src/routes/mainRoutes.ts` — Main Generation Pipeline & Endpoints](#3-srcroutesmainroutests--main-generation-pipeline--endpoints)
   - [4. `src/routes/jobRoutes.ts` — Job Management & SSE Endpoints](#4-srcroutesjobroutests--job-management--sse-endpoints)
   - [5. `src/services/mainServices.ts` — Image Generation & AI Services](#5-srcservicesmainservicests--image-generation--ai-services)
   - [6. `src/services/jobService.ts` — Job Database Operations & Event Stream](#6-srcservicesjobservicets--job-database-operations--event-stream)
5. [Summary Table of Functions](#summary-table-of-functions)

---

## Folder & Directory Structure

```
/backend
├── .env                  # Environment variables (API keys, DB connection strings)
├── package.json          # Node.js project manifest & npm scripts
├── package-lock.json     # Locked dependency graph
├── tsconfig.json         # TypeScript compiler configuration
├── schema.sql            # SQL schema migration for Supabase / PostgreSQL
├── outputs/              # Local output folder for generated test images
├── dist/                 # Compiled JavaScript code (generated on build)
└── src/                  # Primary TypeScript source code
    ├── server.ts         # Express app setup and HTTP server starter
    ├── db.ts             # PostgreSQL pool & Supabase client initialization
    ├── routes/           # Express router endpoints
    │   ├── mainRoutes.ts # AI image generation pipeline routes
    │   └── jobRoutes.ts  # Job status, retrieval, and SSE streaming routes
    └── services/         # Application business logic & database handlers
        ├── mainServices.ts # Multer upload, Gemini Vision prompt synthesis, image gen
        └── jobService.ts   # CRUD operations for jobs & real-time EventEmitter
```

---

## Configuration & Environment Files

- [package.json](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/package.json): Defines ESM module mode (`"type": "module"`), development scripts (`npm run dev` via `tsx watch`), build script (`tsc`), and key dependencies (`express`, `@google/generative-ai`, `@supabase/supabase-js`, `pg`, `multer`, `cors`, `dotenv`).
- [tsconfig.json](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/tsconfig.json): Configures TypeScript for `NodeNext` / `ESNext` target, module resolution, strict mode, and outputs compiled JS into `./dist`.
- [.env](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/.env): Stores server configuration variables including `PORT`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, and `IMAGE_GEN_MODEL`.

---

## Database Schema (`schema.sql`)

Defined in [schema.sql](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/schema.sql):
- **`public.jobs` Table**: Stores generation job metadata.
  - `id` (`TEXT PRIMARY KEY`): Unique UUID of the job.
  - `title` (`TEXT`): User-provided title for the job.
  - `file_name` (`TEXT NOT NULL`): Product name or file reference.
  - `status` (`TEXT NOT NULL DEFAULT 'queued'`): Job state (`queued`, `uploading`, `running`, `done`, `failed`).
  - `progress` (`INTEGER DEFAULT 0`): Percentage progress (0–100%).
  - `logs` (`TEXT[] DEFAULT '{}'`): Array of execution log strings.
  - `image_url` (`TEXT`): Public CDN URL of the generated image.
  - `created_at` (`TIMESTAMPTZ`): Job creation timestamp.
  - `completed_at` (`TIMESTAMPTZ`): Job completion timestamp.
  - `report_data` (`JSONB`): Detailed metadata report object.
  - `error` (`TEXT`): Error message string if job fails.

---

## Source Code & Function Breakdown (`src/`)

### 1. [src/server.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/server.ts) — Express Server Entry Point

Configures the Express web server, global middleware, static file serving, and initializes database schema.

- **`GET /api/health` Handler**
  - **Type**: Inline Express Route Handler `(req, res)`
  - **Description**: Responds with a simple health check payload `{ status: 'ok', timestamp: ... }` to verify that the server is operational.
- **Server Startup Callback**
  - **Type**: Callback passed to `app.listen(PORT)`
  - **Description**: Logs the server URL (`http://localhost:4000`) to console upon successfully binding to the port after `initDb()` resolves.

---

### 2. [src/db.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/db.ts) — Database Initialization & Clients

Sets up database connections (PostgreSQL Pool via `pg` and Supabase Client via `@supabase/supabase-js`).

- **`initDb()`**
  - **Signature**: `export async function initDb(): Promise<void>`
  - **Description**: Verifies and initializes database connections. Runs a `CREATE TABLE IF NOT EXISTS` SQL query on the local PostgreSQL database to ensure the `public.jobs` table exists. If Supabase credentials are set, tests connectivity against Supabase and logs a helpful warning if schema migration is required.

---

### 3. [src/routes/mainRoutes.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/routes/mainRoutes.ts) — Main Generation Pipeline & Endpoints

Contains the core workflow for receiving product details/images, synthesizing prompts, running image generation models, and responding to HTTP requests.

- **`genPipeline(body, uploadedFiles)`**
  - **Signature**: `export async function genPipeline(body: any, uploadedFiles: Express.Multer.File[] = [])`
  - **Description**: Main image generation pipeline.
    1. Validates inputs (`title`, `outputDescription`, image files/URLs).
    2. Creates a job record in the database (`queued` status).
    3. Formats multi-angle image payloads for Gemini.
    4. Calls Gemini API to generate a detailed photorealistic image prompt.
    5. Triggers image generation via `Nano Banana Pro` or `FLUX Realism HD`.
    6. Uploads output to Supabase Storage CDN and updates job status to `done`.
- **`GET /api/generate` Handler**
  - **Signature**: Inline Express Route Handler `(req, res)`
  - **Description**: Sanity check endpoint returning `"Hello World"`.
- **`POST /api/generate` Handler**
  - **Signature**: Inline Express Route Handler with `upload.any()` Multer middleware
  - **Description**: Accepts `multipart/form-data` uploads (up to 10MB per file), invokes `genPipeline()`, and responds with HTTP status 201 and generation results.

---

### 4. [src/routes/jobRoutes.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/routes/jobRoutes.ts) — Job Management & SSE Endpoints

Provides REST APIs and Server-Sent Events (SSE) streams for background jobs.

- **`GET /api/job` Handler**
  - **Signature**: Inline Express Route Handler `(req, res)`
  - **Description**: Returns a JSON array of all existing jobs fetched from the database.
- **`GET /api/job/stream/all` Handler**
  - **Signature**: Inline Express Route Handler `(req, res)`
  - **Description**: Opens a global SSE stream sending real-time `job_update` and `job_log` events to connected frontend clients.
  - **Internal Callbacks**:
    - `onUpdate(job)`: Writes job update data to SSE response stream.
    - `onLog(data)`: Writes log line data to SSE response stream.
- **`GET /api/job/:id` Handler**
  - **Signature**: Inline Express Route Handler `(req, res)`
  - **Description**: Retrieves a single job by its ID, returning HTTP 404 if not found.
- **`POST /api/job` Handler**
  - **Signature**: Inline Express Route Handler `(req, res)`
  - **Description**: Explicitly creates a job with a title (and optional ID) and inserts it into the database.
- **`PATCH /api/job/:id` Handler**
  - **Signature**: Inline Express Route Handler `(req, res)`
  - **Description**: Updates fields of a specific job (e.g., progress, status, error, reportData).
- **`GET /api/job/:id/stream` Handler**
  - **Signature**: Inline Express Route Handler `(req, res)`
  - **Description**: Opens a dedicated SSE stream sending real-time updates and logs for a specific job ID.
  - **Internal Callbacks**:
    - `onUpdate(job)`: Filters updates by job ID before writing to stream.
    - `onLog(data)`: Filters logs by job ID before writing to stream.

---

### 5. [src/services/mainServices.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/mainServices.ts) — Image Generation & AI Services

Contains utility logic, Multer configuration, Gemini Vision API prompt synthesis, image generation engines, and storage uploads.

- **`fileFilter(_req, file, cb)`** *(Multer Internal Callback)*
  - **Signature**: `(req, file, cb)`
  - **Description**: Validates uploaded files against allowed image MIME types (`image/jpeg`, `image/png`, `image/webp`, etc.).
- **`bufferToBase64(buffer, mimeType)`**
  - **Signature**: `export function bufferToBase64(buffer: Buffer, mimeType: string = 'image/png'): string`
  - **Description**: Converts a Node.js binary Buffer into a base64 Data URI string (`data:<mimeType>;base64,...`).
- **`validateGenerateInput(body, files)`**
  - **Signature**: `export function validateGenerateInput(body: any, files?: ...): ValidationResult`
  - **Description**: Validates input request parameters (`title`, `outputDescription`, uploaded file buffers, base64 strings, or HTTP image URLs) and returns clean `GenerateInput` data or an error string.
- **`formatPayloadForLLM(input)`**
  - **Signature**: `export function formatPayloadForLLM(input: GenerateInput)`
  - **Description**: Formats product text attributes and multi-angle image parts into an object ready for Gemini Vision API consumption.
- **`generateImagePromptWithGemini(title, outputDescription, images)`**
  - **Signature**: `export async function generateImagePromptWithGemini(title: string, outputDescription: string, images: ImagePayload[]): Promise<string>`
  - **Description**: Invokes Google Generative AI (`gemini-flash-latest` with fallback candidate models `gemini-flash-lite-latest`, `gemini-2.0-flash-lite`) to synthesize a photorealistic image generation prompt based on product image views and description.
- **`saveImageToStorage(jobId, buffer, mimeType)`**
  - **Signature**: `export async function saveImageToStorage(jobId: string, buffer: Buffer, mimeType: string = 'image/jpeg'): Promise<{ fileUrl: string }>`
  - **Description**: Uploads a generated image buffer directly to Supabase Storage bucket (`generated-images`) and returns the public CDN URL.
- **`generateAndDownloadImage(jobId, prompt, images)`**
  - **Signature**: `export async function generateAndDownloadImage(jobId: string, prompt: string, images: ImagePayload[] = []): Promise<{ fileUrl: string }>`
  - **Description**: Primary image generator function. Attempts generation using Google's `nano-banana-pro-preview` model. If unavailable, falls back to the `FLUX Realism HD` engine (via Pollinations API) and saves the resulting image to Supabase Storage.

---

### 6. [src/services/jobService.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/jobService.ts) — Job Database Operations & Event Stream

Handles persistence for background jobs in Supabase or local PostgreSQL, and emits real-time event updates.

- **`mapRowToJob(row)`** *(Internal Helper)*
  - **Signature**: `function mapRowToJob(row: any): Job`
  - **Description**: Maps raw database rows into a strictly typed TypeScript `Job` interface, handling JSON parsing and date object conversions.
- **`createJob(id, title)`**
  - **Signature**: `export async function createJob(id: string, title: string): Promise<Job>`
  - **Description**: Creates a new job record with `status: 'queued'` and inserts it into Supabase (or fallback local PostgreSQL).
- **`getJob(id)`**
  - **Signature**: `export async function getJob(id: string): Promise<Job | undefined>`
  - **Description**: Queries Supabase or PostgreSQL to find and return a job by UUID.
- **`getAllJobs()`**
  - **Signature**: `export async function getAllJobs(): Promise<Job[]>`
  - **Description**: Retrieves all jobs ordered by `created_at DESC` from Supabase or PostgreSQL.
- **`updateJob(id, updates)`**
  - **Signature**: `export async function updateJob(id: string, updates: Partial<Job>): Promise<Job | null>`
  - **Description**: Updates specified job attributes (status, progress, image URL, logs, report data) in the database and emits an `'update'` event on `jobEvents`.
- **`appendLog(id, line)`**
  - **Signature**: `export async function appendLog(id: string, line: string): Promise<void>`
  - **Description**: Appends a log string to a job's log array (capping history at 200 lines), saves to the database, and emits a `'log'` event on `jobEvents`.

---

## Summary Table of Functions

| Function Name | Location | Primary Purpose |
| :--- | :--- | :--- |
| `initDb()` | [src/db.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/db.ts) | Verifies DB connection and initializes `public.jobs` SQL table |
| `genPipeline()` | [src/routes/mainRoutes.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/routes/mainRoutes.ts) | Full pipeline: input validation $\rightarrow$ prompt synthesis $\rightarrow$ image gen $\rightarrow$ DB update |
| `bufferToBase64()` | [src/services/mainServices.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/mainServices.ts) | Converts Node.js binary Buffer into Base64 Data URI string |
| `validateGenerateInput()` | [src/services/mainServices.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/mainServices.ts) | Sanitizes and validates request title, description, and uploaded images |
| `formatPayloadForLLM()` | [src/services/mainServices.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/mainServices.ts) | Prepares multi-image and text payloads for Gemini Vision API |
| `generateImagePromptWithGemini()`| [src/services/mainServices.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/mainServices.ts) | Engineers AI image prompt using Gemini Flash Vision API |
| `saveImageToStorage()` | [src/services/mainServices.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/mainServices.ts) | Uploads image buffer to Supabase Storage CDN |
| `generateAndDownloadImage()` | [src/services/mainServices.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/mainServices.ts) | Generates image via Nano Banana Pro / FLUX Realism HD |
| `mapRowToJob()` | [src/services/jobService.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/jobService.ts) | Maps raw DB SQL row to typed TypeScript `Job` object |
| `createJob()` | [src/services/jobService.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/jobService.ts) | Inserts new job record into Supabase/PostgreSQL |
| `getJob()` | [src/services/jobService.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/jobService.ts) | Fetches single job record by UUID |
| `getAllJobs()` | [src/services/jobService.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/jobService.ts) | Fetches all job records sorted by creation date |
| `updateJob()` | [src/services/jobService.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/jobService.ts) | Updates job status/progress/results and emits live update event |
| `appendLog()` | [src/services/jobService.ts](file:///Users/yousuf/Documents/projects/glitterAiTest/imgen/backend/src/services/jobService.ts) | Appends log line to job and emits live SSE log event |
