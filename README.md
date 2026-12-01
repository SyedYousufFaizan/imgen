# 🎨 Imgen — AI Product Image Generation Studio

An end-to-end AI-powered product image generation platform. **Imgen** allows users to upload multi-angle reference product photos, synthesize highly optimized photorealistic prompts using Google Gemini Vision, generate studio-quality images, and stream real-time generation logs and job states via Server-Sent Events (SSE).

---

## 🌟 Key Features

- **📸 Multi-Angle Product Input**: Upload up to 10MB reference images or provide image URLs for visual context.
- **🧠 Intelligent Gemini Vision Prompt Synthesis**: Leverages `@google/generative-ai` (Gemini Vision) to analyze product reference images and construct rich, detailed photorealistic prompts.
- **⚡ Real-Time SSE Job Streaming**: Server-Sent Events (`/api/job/stream/all` and `/api/job/:id/stream`) provide live progress bars and real-time execution log feeds to the UI.
- **🗄️ Database & Job State Tracking**: Persistent job queuing system stored in PostgreSQL / Supabase (`queued`, `uploading`, `running`, `done`, `failed`).
- **☁️ Supabase CDN Integration**: Automatic upload of generated assets to Supabase Storage for fast public URL delivery.
- **🖥️ Modern Next.js 16 & React 19 Frontend**: Built with Next.js App Router, TypeScript, TailwindCSS v4, and Lucide Icons for a responsive studio interface.

---

## 🏗️ Architecture Overview

```
┌────────────────────────────────┐        ┌────────────────────────────────┐
│   Next.js 16 Frontend App      │        │    Express TypeScript Backend  │
│   (Port 3000)                  │        │    (Port 4000)                  │
│                                │        │                                │
│   • Form Multi-Angle Uploads   ├───────►│ 1. POST /api/generate           │
│   • Real-Time SSE Logs Dashboard│◄───────┤ 2. GET /api/job/stream/all     │
└────────────────────────────────┘        └───────────────┬────────────────┘
                                                          │
                    ┌─────────────────────────────────────┼─────────────────────────────────────┐
                    ▼                                     ▼                                     ▼
        ┌───────────────────────┐             ┌───────────────────────┐             ┌───────────────────────┐
        │ Google Gemini Vision  │             │ Image Generation Model│             │  PostgreSQL / Supabase│
        │ (Prompt Engineering)  │             │ (FLUX / Nano Banana)  │             │  (Jobs DB & Storage)  │
        └───────────────────────┘             └───────────────────────┘             └───────────────────────┘
```

---

## 📁 Repository Structure

```
.
├── backend/                  # Node.js + Express TypeScript Backend
│   ├── src/
│   │   ├── server.ts         # Express entry point & HTTP listener
│   │   ├── db.ts             # PostgreSQL pool & Supabase connection setup
│   │   ├── routes/
│   │   │   ├── mainRoutes.ts # /api/generate pipeline endpoints
│   │   │   └── jobRoutes.ts  # /api/job REST and SSE streaming endpoints
│   │   └── services/
│   │       ├── mainServices.ts # Gemini vision analysis & image gen logic
│   │       └── jobService.ts   # Database CRUD & real-time EventEmitter
│   ├── schema.sql            # PostgreSQL / Supabase table schema
│   ├── .env                  # Backend environment configuration
│   └── package.json
│
├── frontend/                 # Next.js 16 + React 19 + TailwindCSS Frontend
│   ├── src/
│   │   └── app/
│   │       ├── page.tsx      # Main dashboard & job stream interactive UI
│   │       ├── layout.tsx    # Root layout & global metadata
│   │       └── globals.css   # TailwindCSS styling directives
│   ├── .env.local            # Frontend environment variables
│   └── package.json
│
├── .gitignore                # Root Git ignore configuration
└── README.md                 # Project documentation
```

---

## 🛠️ Tech Stack

| Layer | Technologies & Tools |
| :--- | :--- |
| **Frontend** | [Next.js 16](https://nextjs.org/) (App Router), [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/), [TailwindCSS v4](https://tailwindcss.com/), [Lucide React](https://lucide.dev/) |
| **Backend** | [Node.js](https://nodejs.org/), [Express.js](https://expressjs.com/), [TypeScript](https://www.typescriptlang.org/), [tsx](https://github.com/privatenumber/tsx), [Multer](https://github.com/expressjs/multer) |
| **AI / ML** | `@google/generative-ai` (Gemini Vision API), FLUX Realism HD / Nano Banana Pro |
| **Database & Storage** | [PostgreSQL](https://www.postgresql.org/) (`pg`), [Supabase JS](https://supabase.com/) (`@supabase/supabase-js`), Supabase Storage CDN |
| **Real-Time Data** | Server-Sent Events (SSE) via Express `EventEmitter` |

---

## ⚙️ Getting Started

### Prerequisites

Ensure you have the following installed locally:
- **Node.js**: `v18.0.0` or higher
- **npm**, **pnpm**, or **yarn**
- **PostgreSQL** or a **Supabase** account
- **Google Gemini API Key**

---

### Environment Setup

#### 1. Backend Environment Configuration (`backend/.env`)

Create a `.env` file inside the `backend/` directory:

```env
PORT=4000

# PostgreSQL Database Connection
DATABASE_URL=postgresql://postgres:password@localhost:5432/imgen

# Supabase Credentials & CDN Storage
SUPABASE_URL=https://your-supabase-project.supabase.co
SUPABASE_ANON_KEY=your-supabase-anon-key

# AI Model Credentials
GEMINI_API_KEY=your-google-gemini-api-key
IMAGE_GEN_MODEL=nano-banana-pro # or flux-realism-hd
```

#### 2. Frontend Environment Configuration (`frontend/.env.local`)

Create a `.env.local` file inside the `frontend/` directory:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
```

---

### Database Setup (`schema.sql`)

If using Supabase or local PostgreSQL, execute the SQL migration script located at `backend/schema.sql` to initialize the `jobs` table:

```sql
CREATE TABLE IF NOT EXISTS public.jobs (
  id TEXT PRIMARY KEY,
  title TEXT,
  file_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  progress INTEGER DEFAULT 0,
  logs TEXT[] DEFAULT '{}',
  image_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  report_data JSONB,
  error TEXT
);
```

---

### Running the Application Locally

#### Step 1: Start the Backend Server

```bash
cd backend
npm install
npm run dev
```
The backend server will run at [http://localhost:4000](http://localhost:4000).

#### Step 2: Start the Frontend Application

Open a new terminal window:

```bash
cd frontend
npm install
npm run dev
```
The frontend application will run at [http://localhost:3000](http://localhost:3000).

---

## 📡 API Endpoints

### Generation Pipeline

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/generate` | Accepts `multipart/form-data` with images and settings to trigger prompt synthesis & image generation. |
| `GET` | `/api/generate` | Health check endpoint returning simple text confirmation. |

### Job Management & Real-Time Streams

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/job` | Returns JSON list of all recorded generation jobs. |
| `GET` | `/api/job/:id` | Returns status, progress, and metadata for a specific job ID. |
| `POST` | `/api/job` | Manually queue a job record. |
| `PATCH` | `/api/job/:id` | Update progress, status, or logs of an active job. |
| `GET` | `/api/job/stream/all` | SSE connection streaming live update & log events for all jobs. |
| `GET` | `/api/job/:id/stream` | Dedicated SSE stream for a specific job ID. |

### Health Check

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Returns `{ status: "ok", timestamp: ... }`. |

---

## 📜 License

This project is open-source and available under the [ISC License](LICENSE).
