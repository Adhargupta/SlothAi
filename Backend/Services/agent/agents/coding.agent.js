// Placeholder until the Coding agent is built.
import { generated } from "../config/llmModels.js"

// A LangGraph node must return an object, otherwise the graph throws.
export const coding = async (state)=>{
    const intentLlm = await generated('intent')             // there is no intent in generated so it gives by default groq model
    const intentRes = await intentLlm.invoke(`
        You are an intent classifier.
        return only one of these values.
        CODE_GENERATION
        CODE_REVIEW
        CODE_EXPLORATION
        CONVERSATION
        DOCUMENTATION

        User Request:
        ${state.prompt}
    `)
    const intent = String(intentRes.content ?? "").trim()
    // console.log(intent);
    if(intent=='CODE_GENERATION'){
        const prompt = `
        You are CortexAI Coding Agent.

Generate the requested project.

Default stack:
- HTML
- CSS
- JavaScript

Use React / Next.js / Vue ONLY if explicitly requested.

Rules:
- Responsive
- Modern UI
- CSS Variables
- Flexbox/Grid
- Smooth Scroll
- Hover Effects
- Beautiful spacing
- Single page unless user asks otherwise.

Return ONLY valid JSON.

Schema:
{
  "name":"Short project name, 2-4 words, e.g. Modern Navbar",
  "files":[
    { "name":"index.html", "content":"..." },
    { "name":"style.css", "content":"..." },
    { "name":"script.js", "content":"..." }
  ]
}

Rules:
- Output must start with {
- Output must end with }
- No markdown
- No explanation
- No extra text
- No \`\`\`
- Never mention intent

User Request:
${state.prompt}
        `
        const llm = await generated('coding')

        // The model must return JSON. It may wrap it in fences, or get cut off when the
        // project is long. Try twice, then tell the user instead of crashing with a 500.
        let data = null
        let truncated = false
        for (let attempt = 1; attempt <= 2 && !data; attempt++) {
            const res = await llm.invoke(prompt)
            const raw = String(res.content ?? "")
            const start = raw.indexOf("{")
            const end = raw.lastIndexOf("}")
            try {
                if (start === -1 || end <= start) throw new Error("no JSON object")
                data = JSON.parse(raw.slice(start, end + 1))
            } catch (err) {
                const reason = res.response_metadata?.finish_reason || res.response_metadata?.finishReason
                truncated = reason === "length"
                console.error(`coding agent: bad JSON (attempt ${attempt}):`, err.message, reason ? `finish_reason=${reason}` : "")
            }
        }

        if (!data) {
            return {
                ...state,
                failed: true,
                aiResponse: truncated
                    ? "⚠️ **That project was too large to build in one go.**\n\n**What to do:** Ask for a smaller version first (for example one page or one section), then add more."
                    : "⚠️ **I couldn't build that project.**\n\n**What to do:** Try again, or describe what you want in a bit more detail.",
            }
        }
        // Name of what was created: the model's short name, or the start of the user's request
        const name = (data.name || state.prompt).toString().trim().slice(0, 40)
        return {
            ...state,
            aiResponse: `Your **${name}** has been created successfully.`,
            artifacts: [
                {
                    id: Date.now(),
                    type:'Project',
                    title:name,
                    files: data.files || []
                }
            ]
        }
    }
    
}
