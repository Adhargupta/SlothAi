import axios from "axios"
import { generated } from "../config/llmModels.js"
import { uploadToS3 } from "../utils/uploadToS3.js"
import { getFromS3 } from "../utils/getFromS3.js"

const LINK_LIFETIME = 7 * 24 * 60 * 60          // 7 days = longest S3 link allowed with IAM user keys
const REQUIRED_ENV = ["AWS_BUCKET_NAME", "AWS_REGION", "AWS_ACCESS_KEY", "SECRET_ACCESS_KEY"]

// Our own error type, so the user message does not depend on guessing from text
class ImageError extends Error {
    constructor(code) { super(code); this.code = code }
}

// ---------- 1. turn the user's request into a good image prompt ----------
const buildPrompt = async (request) => {
    try {
        const llm = await generated("image")
        const res = await llm.invoke(`Rewrite the request below as ONE image-generation prompt (max 60 words).
- Keep the subject and any style the user asked for (anime, logo, 3D, sketch, watercolor...).
- If no style is given, use photorealistic with cinematic lighting.
- Add concrete detail: setting, lighting, composition, colors.
- No text inside the image unless asked. Return only the prompt, no quotes, no markdown.

Request: ${request}`)
        const text = String(res.content || "").trim().replace(/^["'`]+|["'`]+$/g, "")
        return text || request
    } catch {
        return request                         // LLM down? still try with the raw request
    }
}

// ---------- 2. download the image (one retry on timeout / busy / server error) ----------
const download = async (prompt) => {
    for (let attempt = 1; attempt <= 2; attempt++) {
        const seed = Math.floor(Math.random() * 1e6)
        // With a free API key (enter.pollinations.ai) the Pollinations logo is not added.
        // Without one we use the anonymous endpoint, which stamps its logo on the image.
        const key = process.env.POLLINATIONS_API_KEY
        const base = key ? "https://gen.pollinations.ai/image/" : "https://image.pollinations.ai/prompt/"
        const url = `${base}${encodeURIComponent(prompt.slice(0, 700))}` +
                    `?width=1024&height=1024&seed=${seed}` + (key ? `&key=${key}` : "&nologo=true")
        try {
            const res = await axios.get(url, { responseType: "arraybuffer", timeout: 90000 })
            const type = String(res.headers["content-type"] || "")
            if (!type.startsWith("image/")) throw new ImageError("NOT_IMAGE")   // provider sent text/html etc.
            return { buffer: Buffer.from(res.data), type }
        } catch (err) {
            const status = err.response?.status
            const retryable = err.code === "ECONNABORTED" || status === 429 || status >= 500
            if (attempt === 2 || !retryable) throw err
            await new Promise((r) => setTimeout(r, 2000))
        }
    }
}


// ---------- Sloth AI watermark (bottom-right corner) ----------
// Uses `sharp`. If it is not installed or fails, the image is returned unchanged.
const addWatermark = async (buffer) => {
    try {
        const sharp = (await import("sharp")).default
        const { width = 1024, height = 1024 } = await sharp(buffer).metadata()

        const size = Math.round(width * 0.036)          // text size scales with the image
        const pad = Math.round(width * 0.025)
        const label = "SlothAi"
        const textWidth = Math.round(size * 4.6)
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
            <g font-family="Helvetica, Arial, sans-serif" font-size="${size}" font-weight="700" text-anchor="end">
              <text x="${width - pad + 1.5}" y="${height - pad + 1.5}" fill="#000" fill-opacity="0.55">${label}</text>
              <text x="${width - pad}" y="${height - pad}" fill="#fff" fill-opacity="0.9">${label}</text>
            </g></svg>`

        const out = await sharp(buffer)
            .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
            .jpeg({ quality: 92 })
            .toBuffer()
        return { buffer: out, type: "image/jpeg" }
    } catch (err) {
        console.error("watermark skipped:", err.message)
        return null
    }
}

// ---------- 3. user-facing messages ----------
const explain = (err) => {
    const status = err.response?.status
    if (err.code === "CONFIG")                        return ["Image storage isn't set up on the server.", "This is a server issue, not your prompt. Please let the admin know."]
    if (err.code === "ECONNABORTED" || err.code === "ETIMEDOUT")
                                                      return ["The image service took too long to respond.", "Try again in a moment, or use a simpler prompt."]
    if (status === 429)                               return ["The image service is busy right now.", "Wait about a minute and try again."]
    if (status === 401 || status === 403)             return ["The image service refused the request.", "This is a server issue. Please let the admin know."]
    if (status === 400 || err.code === "NOT_IMAGE")   return ["The image service couldn't make an image from that prompt.", "Rephrase it and avoid sensitive or unsafe content."]
    if (status >= 500)                                return ["The image service is down at the moment.", "Try again in a few minutes."]
    if (["AccessDenied", "InvalidAccessKeyId", "SignatureDoesNotMatch", "NoSuchBucket", "CredentialsProviderError"].includes(err.name))
                                                      return ["The image was made but couldn't be saved to storage.", "This is a server issue. Please let the admin know."]
    return ["Something unexpected went wrong.", "Try again. If it keeps failing, rephrase the prompt."]
}

const errorReply = (err) => {
    const [reason, tip] = explain(err)
    return `⚠️ **I couldn't generate that image.**\n\n**Why:** ${reason}\n\n**What to do:** ${tip}`
}

// ---------- the graph node ----------
export const image = async (state) => {
    try {
        // fail early with a clear log if the .env names are wrong or missing
        const missing = REQUIRED_ENV.filter((k) => !process.env[k])
        if (missing.length) {
            console.error("image agent: missing env vars:", missing.join(", "))
            throw Object.assign(new Error("config"), { code: "CONFIG" })
        }

        const prompt = await buildPrompt(state.prompt)
        const downloaded = await download(prompt)
        const { buffer, type } = (await addWatermark(downloaded.buffer)) || downloaded

        const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg"
        const filename = `generated/slothai-${Date.now()}.${ext}`

        await uploadToS3(filename, buffer, type)                          // positional args (no `contentType=`)
        const viewUrl = await getFromS3(filename, LINK_LIFETIME)
        const downloadUrl = await getFromS3(filename, LINK_LIFETIME, `slothai-image.${ext}`)

        return {
            ...state,
            // the image itself goes in `images`, so the frontend shows it in the same
            // grid + click-to-open viewer as search images. Text below it stays minimal.
            images: [viewUrl],
            // two trailing spaces + \n = line break inside ONE paragraph (keeps the image on top)
            aiResponse: `**Image Generated Successfully**  \n[Download Image](${downloadUrl})`,
        }
    } catch (error) {
        console.error("image agent error:", error.code || error.name, error.response?.status || "", error.message)
        return { ...state, aiResponse: errorReply(error), failed: true, errorMessage: error?.message }
    }
}
