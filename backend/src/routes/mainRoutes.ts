import { Router, Request, Response } from "express";
import { randomUUID } from "crypto";
import {
    validateGenerateInput,
    formatPayloadForLLM,
    generateImagePromptWithGemini,
    generateAndDownloadImage,
    upload,
    ImagePayload
} from "../services/mainServices.js";
import { createJob, updateJob, appendLog } from "../services/jobService.js";

const router = Router()

//  Core image generation pipeline logic.
//  Segregated pipeline function that handles request validation, job creation in PostgreSQL,
//  Gemini Vision prompt synthesis, image model generation/download, and job finalization.

//main pipeling which will do the actual image generation
export async function genPipeline(
    body: any,
    uploadedFiles: Express.Multer.File[] = []
) {
    //validate incoming request body and uploaded files
    const validation = validateGenerateInput(body, uploadedFiles)
    if (!validation.valid || !validation.data) {
        console.warn(" Validation failed:", validation.error)
        const err: any = new Error(validation.error)
        err.statusCode = 400
        throw err
    }

    const { title, outputDescription, productImages } = validation.data

    // automatically create a new Job record in supabase or pgsql
    const jobId = randomUUID()
    const initialJob = await createJob(jobId, title)
    await appendLog(jobId, `Job created for request: "${title}" (${productImages.length} image angle(s) provided)`)

    //format multi-image payload for Gemini Vision API
    await updateJob(jobId, { status: 'running', progress: 25 })
    await appendLog(jobId, `Formatting ${productImages.length} image payload(s) for Gemini Vision API...`)
    const llmPayload = formatPayloadForLLM(validation.data)

    const imagePayloads: ImagePayload[] = llmPayload.imageParts
        .filter(p => p.inlineData)
        .map(p => ({
            mimeType: p.inlineData!.mimeType,
            base64Data: p.inlineData!.data
        }))

    let generatedPrompt = ''
    let usedModel = 'gemini-flash-latest'

    // call Gemini Flash API to generate optimal prompt
    if (process.env.GEMINI_API_KEY) {
        await appendLog(jobId, `Sending ${imagePayloads.length} image angle(s) to Gemini API...`)
        // console.log(`[Gemini API] Processing Job ID: ${jobId} with ${imagePayloads.length} product angle(s)...`)

        try {
            //generating the prompt here 
            generatedPrompt = await generateImagePromptWithGemini(
                title,
                outputDescription,
                imagePayloads
            )
            await appendLog(jobId, `Successfully generated AI image prompt using Gemini API.`)
            console.log(`✨ [Gemini Output] Generated Prompt:\n${generatedPrompt}`)
        } catch (apiErr: any) {
            const errorMsg = `Gemini API error: ${apiErr.message}`
            await appendLog(jobId, `Error: ${errorMsg}`)
            await updateJob(jobId, { status: 'failed', error: errorMsg })
            throw new Error(errorMsg)
        }
    } else {
        const errorMsg = 'GEMINI_API_KEY is missing in environment variables.'
        await appendLog(jobId, `Error: ${errorMsg}`)
        await updateJob(jobId, { status: 'failed', error: errorMsg })
        throw new Error(errorMsg)
    }

    // 5. Generate & Download HD output image using image gen engine
    await updateJob(jobId, { status: 'running', progress: 65 })
    await appendLog(jobId, `Generating image via AI image generation model...`)

    let outputImage = { fileUrl: '' }
    try {
        //generating the actual output image and returning the image url being hosted on the supabase bucket
        outputImage = await generateAndDownloadImage(jobId, generatedPrompt, imagePayloads)
        await appendLog(jobId, `Image generated successfully and available at URL: ${outputImage.fileUrl}`)
    } catch (imgErr: any) {
        await appendLog(jobId, `Image generation model error: ${imgErr.message}`)
        console.warn(`Image generation model error:`, imgErr.message)
    }

    //finalizing Job in Database

    const reportData = {
        status: 'success',
        llmModel: usedModel,
        imageGenModel: process.env.IMAGE_GEN_MODEL || 'nano-banana-pro',
        generatedPrompt,
        title,
        outputDescription,
        imageAnglesCount: productImages.length,
        outputImage,
        timestamp: new Date().toISOString()
    }

    const completedJob = await updateJob(jobId, {
        status: 'done',
        progress: 100,
        completedAt: new Date(),
        imageUrl: outputImage.fileUrl,
        reportData
    })

    return {
        jobId,
        job: completedJob || initialJob,
        imageAnglesCount: productImages.length,
        generatedPrompt,
        outputImage
    }
}

router.get("/generate", (req: Request, res: Response) => {
    res.send("Hello World")
})

// POST /generate handles multipart/form-data upload and delegates to genPipeline
router.post("/generate", (req: Request, res: Response, next) => {
    upload.any()(req, res, (err: any) => {
        if (err) {
            console.warn("[POST /generate] Multer error:", err.message)
            return res.status(400).json({ error: err.message || "File upload validation error" })
        }
        next()
    })
}, async (req: Request, res: Response) => {
    try {
        const uploadedFiles = (req.files as Express.Multer.File[]) || []
        const pipelineResult = await genPipeline(req.body, uploadedFiles)

        return res.status(201).json({
            message: "Image generation pipeline completed successfully",
            ...pipelineResult
        })
    } catch (err: any) {
        console.error("🔥 [POST /generate] Error:", err)
        const statusCode = err.statusCode || 500
        return res.status(statusCode).json({ error: err.message || "Internal server error" })
    }
})

export default router