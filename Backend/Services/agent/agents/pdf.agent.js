import { generated } from "../config/llmModels.js"
import { generatePDF } from "../utils/generatePDF.js"
import { uploadToS3 } from "../utils/uploadToS3.js"
import { getFromS3 } from "../utils/getFromS3.js"

const LINK_LIFETIME = 7 * 24 * 60 * 60          // 7 days = longest S3 link allowed with IAM user keys
const REQUIRED_ENV = ["AWS_BUCKET_NAME", "AWS_REGION", "AWS_ACCESS_KEY", "SECRET_ACCESS_KEY"]

// Our own error type, so the user message does not depend on guessing from text
class PdfError extends Error {
    constructor(code) { super(code); this.code = code }
}

const buildPrompt = (topic) => `
You are an expert document writer.

Return ONLY valid JSON.
Do NOT return markdown or code fences.
Do NOT return explanations.

Structure:

{
  "title": "",
  "subtitle": "",
  "sections": [
    {
      "heading": "",
      "points": []
    }
  ]
}

Generate 4-8 sections.
Each section should have 3-6 concise bullet points.
Plain text only: no emoji, no markdown symbols inside the text.

Topic:

${topic}
`

// The model sometimes wraps the JSON in ```json fences or adds a sentence around it.
// Cut from the first "{" to the last "}" and parse that.
const parseDocument = (text) => {
    const raw = String(text ?? "")
    const start = raw.indexOf("{")
    const end = raw.lastIndexOf("}")
    if (start === -1 || end <= start) throw new PdfError("BAD_JSON")

    let data
    try {
        data = JSON.parse(raw.slice(start, end + 1))
    } catch {
        throw new PdfError("BAD_JSON")
    }
    if (!Array.isArray(data.sections) || data.sections.length === 0) throw new PdfError("BAD_JSON")
    return data
}

// Ask the model for the document. One retry if the JSON comes back broken.
const writeDocument = async (topic) => {
    const llm = await generated("pdf")
    for (let attempt = 1; attempt <= 2; attempt++) {
        try {
            const res = await llm.invoke(buildPrompt(topic))
            return parseDocument(res.content)
        } catch (err) {
            if (attempt === 2 || err.code !== "BAD_JSON") throw err
        }
    }
}

// PDF page objects are "/Type /Page" ("/Type /Pages" is the page tree, so skip it)
const countPages = (buffer) => (buffer.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g) || []).length

// "RAG System Overview!" -> "rag-system-overview"
const toFilename = (title) =>
    (String(title).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "document") + ".pdf"

// ---------- user-facing error messages ----------
const explain = (err) => {
    const status = err.response?.status
    if (err.code === "CONFIG")      return ["File storage isn't set up on the server.", "This is a server issue, not your request. Please let the admin know."]
    if (err.code === "BAD_JSON")    return ["The AI didn't return a usable document.", "Try again, or describe the topic in a bit more detail."]
    if (status === 429)             return ["The AI service is busy right now.", "Wait about a minute and try again."]
    if (status === 401 || status === 403) return ["The AI service refused the request.", "This is a server issue. Please let the admin know."]
    if (status >= 500)              return ["The AI service is down at the moment.", "Try again in a few minutes."]
    if (["AccessDenied", "InvalidAccessKeyId", "SignatureDoesNotMatch", "NoSuchBucket", "CredentialsProviderError"].includes(err.name))
                                    return ["The PDF was made but couldn't be saved to storage.", "This is a server issue. Please let the admin know."]
    return ["Something unexpected went wrong.", "Try again. If it keeps failing, rephrase your request."]
}

const errorReply = (err) => {
    const [reason, tip] = explain(err)
    return `⚠️ **I couldn't create that PDF.**\n\n**Why:** ${reason}\n\n**What to do:** ${tip}`
}

// ---------- the graph node ----------
export const pdf = async (state) => {
    try {
        // fail early with a clear log if the .env names are wrong or missing
        const missing = REQUIRED_ENV.filter((k) => !process.env[k])
        if (missing.length) {
            console.error("pdf agent: missing env vars:", missing.join(", "))
            throw new PdfError("CONFIG")
        }

        // 1. the model writes the content
        const data = await writeDocument(state.prompt)

        // 2. we turn it into a styled PDF (random design every time)
        const buffer = await generatePDF(data)

        // 3. store it and make two temporary links: one to view, one that forces a download
        const title = String(data.title || "Document").replace(/\s+/g, " ").trim().slice(0, 90)
        const filename = toFilename(title)
        const key = `documents/slothai-${Date.now()}-${filename}`

        await uploadToS3(key, buffer, "application/pdf")
        const url = await getFromS3(key, 24*60)
        const downloadUrl = await getFromS3(key, 24*60, filename)

        return {
            ...state,
            // the card under the message is built from `documents`; the text stays short
            aiResponse: `Your PDF **${title}** has been created successfully.`,
            documents: [{
                id: String(Date.now()),
                type: "pdf",
                title,
                filename,
                url,
                downloadUrl,
                pages: countPages(buffer),
                size: buffer.length,
            }],
        }
    } catch (error) {
        console.error("pdf agent error:", error.code || error.name, error.response?.status || "", error.message)
        return { ...state, aiResponse: errorReply(error), failed: true, errorMessage: error?.message }
    }
}
