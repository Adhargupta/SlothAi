import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import { generated } from "../config/llmModels.js"
import { getMemory } from "../config/memory.js";

const MAX_HISTORY = 10        // past messages sent to the AI in a normal chat
const MAX_HISTORY_SEARCH = 4  // fewer when we have web results, so old topics don't leak into the answer

// Some models write narrow/non-breaking spaces (U+202F, U+00A0) and non-breaking hyphens (U+2011),
// which show up as missing spaces in the UI. Replace them with normal characters.
const cleanText = (text) =>
    String(text ?? "")
        .replace(/[   -   　]/g, " ")
        .replace(/[‐‑]/g, "-")

// Turns the web search response into a short text block for the AI.
// Returns "" when there was no search (or it found nothing).
function getSearchText(searchResults) {
    const results = searchResults?.results
    if (!results || results.length === 0) return ""

    let text = "WEB SEARCH RESULTS (just fetched):\n"

    if (searchResults.answer) {
        text += `Summary: ${searchResults.answer}\n`
    }

    // Full text of every result (no size limit). Only title, link and text are sent:
    // scores/images etc. would waste tokens
    results.forEach((r, i) => {
        text += `\n[${i + 1}] ${r.title} (${r.url})\n${r.content || ""}\n`
    })

    text += `
Rules for using these results:
- Answer ONLY the user's latest message. Earlier messages may be about a different place or topic: do not carry that over.
- Base facts on the results. If the question is broad (for example a whole country), summarize what the results say and name the places they cover.
- If the results don't cover the question, say what they do cover. Don't guess and don't talk about other topics.
- If sources disagree, say so.
- After a claim, cite its source as a Markdown link with the source number: [1](url) using that result's exact url. Never invent URLs. Don't mention "search results" or tools.
`
    return text
}

export const chat = async (state) => {
    try {
        const llm = await generated("chat")
        const searchText = getSearchText(state.seachResults)
    
        // 1. Past messages (already includes the user's current question)
        const allHistory = [...(await getMemory(state.conversationId, state.userId))]
    
        // Safety net: the AI must always see the current question as the LAST message.
        // (If it is missing, the AI would answer the previous question again.)
        const lastSaved = allHistory[allHistory.length - 1]
        if (!lastSaved || lastSaved.role !== "user" || lastSaved.content !== state.prompt) {
            allHistory.push({ role: "user", content: state.prompt })
        }
        const history = allHistory.slice(-(searchText ? MAX_HISTORY_SEARCH : MAX_HISTORY))
    
        // 2. System prompt = who the AI is + search text (if any) + formatting rules
        const today = new Date().toDateString()
    
        const systemPrompt = `You are Sloth AI, a concise, accurate assistant. Today is ${today}.
    Start with the answer. No filler intro or closing summary. If unsure, say so; never invent facts, links or sources.
    
    ${searchText}
    FORMAT (highest priority): choose the format that fits the question.
    - Plain prose, no markdown, 1-3 short sentences: greetings, small talk, personal questions, simple facts, opinions, short explanations.
    - Table: comparing several items. Write it as a valid Markdown table: header row, then a |---|---| separator row, and every row starts and ends with |. Numbered list: steps. Bullets: a real list of similar items. ## headings: long, multi-part answers only.
    - Code: fenced block with a language tag, plus a short explanation.
    Never start with a title or repeat the question. Ignore the style of earlier replies; choose fresh each time.
    
    Example:
    User: what is the capital of France
    Assistant: The capital of France is Paris.`
    
        // 3. Build the list of messages for the AI
        const messages = [new SystemMessage(systemPrompt)]
    
        history.forEach((msg, index) => {
            const isLast = index === history.length - 1
    
            if (msg.role === "user") {
                // Repeat the format rule next to the newest question, because old structured
                // replies in the history pull the AI back into headings and bullets.
                // (Only sent to the AI, never saved to the DB or Redis.)
                const reminder = isLast
                    ? "\n\n[Simple or casual question: plain prose, no markdown. Use structure only if needed.]"
                    : ""
                messages.push(new HumanMessage(msg.content + reminder))
            } else {
                messages.push(new AIMessage(msg.content))
            }
        })
    
        // 4. Ask the AI and save its answer in the state.
        // If the main model fails (rate limit, outage, bad key ...) retry once on the fallback model.
        let response
        try {
            response = await llm.invoke(messages)
        } catch (primaryError) {
            console.error("chat agent: main model failed, trying fallback:", primaryError?.status || primaryError?.code || "", primaryError?.message)
            response = await (await generated("fallback")).invoke(messages)
        }
    
        return {
            ...state,
            aiResponse: cleanText(response.content),
        }
    } catch (error) {
        console.error("chat agent failed:", error?.status || error?.code || error?.name, error?.message)
        return {
            ...state,
            aiResponse: 'Something went wrong',
            failed: true,
            errorMessage: error?.message || 'Chat model failed',
        }
    }
}
