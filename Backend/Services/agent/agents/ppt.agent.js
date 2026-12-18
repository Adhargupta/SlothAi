import { generated } from "../config/llmModels.js"
import { buildPPT } from "../utils/generatePPT.js"
import { uploadToS3 } from "../utils/uploadToS3.js"
import { getFromS3 } from "../utils/getFromS3.js"

const LINK_LIFETIME = 7 * 24 * 60 * 60          // 7 days = longest S3 link allowed with IAM user keys
const REQUIRED_ENV = ["AWS_BUCKET_NAME", "AWS_REGION", "AWS_ACCESS_KEY", "SECRET_ACCESS_KEY"]
const PPTX_TYPE = "application/vnd.openxmlformats-officedocument.presentationml.presentation"

class PptError extends Error {
    constructor(code) { super(code); this.code = code }
}

const buildPrompt = (topic) => `
You are a professional presentation designer and writer.

Return ONLY valid JSON.
Do NOT return markdown, code fences or explanations.

Structure:

{
  "title": "",
  "subtitle": "",
  "slides": [
    {
      "title": "",
      "points": []
    }
  ]
}

Rules:
- Generate 6 to 8 content slides, each covering a different aspect of the topic.
- Slide titles: 2-6 words.
- Each slide has 3-6 points. Each point is one clear sentence of at most 18 words.
- Make points specific (facts, examples, numbers), not filler.
- Plain text only: no emoji, no markdown symbols, no numbering inside the text.

Topic:

${topic}
`

// Models sometimes wrap the JSON in ```json fences or add a sentence around it.
const parseDeck = (text) => {
    const raw = String(text ?? "")
    const start = raw.indexOf("{")
    const end = raw.lastIndexOf("}")
    if (start === -1 || end <= start) throw new PptError("BAD_JSON")

    let data
    try {
        data = JSON.parse(raw.slice(start, end + 1))
    } catch {
        throw new PptError("BAD_JSON")
    }
    const usable = Array.isArray(data.slides) && data.slides.some((s) => Array.isArray(s?.points) && s.points.length)
    if (!usable) throw new PptError("BAD_JSON")
    return data
}

// One retry if the JSON comes back broken
const writeDeck = async (topic) => {
    const llm = await generated("ppt")
    for (let attempt = 1; attempt <= 2; attempt++) {
        try {
            const res = await llm.invoke(buildPrompt(topic))
            return parseDeck(res.content)
        } catch (err) {
            if (attempt === 2 || err.code !== "BAD_JSON") throw err
        }
    }
}

const toFilename = (title) =>
    (String(title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "presentation") + ".pptx"

// ---------- user-facing error messages ----------
const explain = (err) => {
    const status = err.response?.status
    if (err.code === "CONFIG")      return ["File storage isn't set up on the server.", "This is a server issue, not your request. Please let the admin know."]
    if (err.code === "BAD_JSON")    return ["The AI didn't return a usable presentation.", "Try again, or describe the topic in a bit more detail."]
    if (status === 429)             return ["The AI service is busy right now.", "Wait about a minute and try again."]
    if (status === 401 || status === 403) return ["The AI service refused the request.", "This is a server issue. Please let the admin know."]
    if (status >= 500)              return ["The AI service is down at the moment.", "Try again in a few minutes."]
    if (["AccessDenied", "InvalidAccessKeyId", "SignatureDoesNotMatch", "NoSuchBucket", "CredentialsProviderError"].includes(err.name))
                                    return ["The presentation was made but couldn't be saved to storage.", "This is a server issue. Please let the admin know."]
    return ["Something unexpected went wrong.", "Try again. If it keeps failing, rephrase your request."]
}

const errorReply = (err) => {
    const [reason, tip] = explain(err)
    return `⚠️ **I couldn't create that presentation.**\n\n**Why:** ${reason}\n\n**What to do:** ${tip}`
}

// ---------- the graph node ----------
export const ppt = async (state) => {
    try {
        const missing = REQUIRED_ENV.filter((k) => !process.env[k])
        if (missing.length) {
            console.error("ppt agent: missing env vars:", missing.join(", "))
            throw new PptError("CONFIG")
        }

        // 1. the model writes the content
        const raw = await writeDeck(state.prompt)

        // 2. we build the deck (random design every time)
        const { buffer, design, slideCount, title: deckTitle, subtitle, slides } = await buildPPT(raw)
        console.log("ppt design:", design.name, design.cover, `${design.head}/${design.body}`)

        // 3. store it and make a 7-day download link
        const title = deckTitle.slice(0, 90)
        const filename = toFilename(title)
        const key = `documents/slothai-${Date.now()}-${filename}`

        await uploadToS3(key, buffer, PPTX_TYPE)
        const downloadUrl = await getFromS3(key, LINK_LIFETIME, filename)

        return {
            ...state,
            aiResponse: `Your presentation **${title}** has been created successfully.`,
            documents: [{
                id: String(Date.now()),
                type: "ppt",
                title,
                subtitle,
                filename,
                url: downloadUrl,
                downloadUrl,
                pages: slideCount,
                size: buffer.length,
                theme: design,          // colours + fonts, used by the in-app slide preview
                slides,                 // [{ title, points }], used by the in-app slide preview
            }],
        }
    } catch (error) {
        console.error("ppt agent error:", error.code || error.name, error.response?.status || "", error.message)
        return { ...state, aiResponse: errorReply(error), failed: true, errorMessage: error?.message }
    }
}
