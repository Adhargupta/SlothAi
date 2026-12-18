import { api } from "../../../utils/axios.js"

// Sends the prompt to the agent service.
// Returns { answer, images, artifacts, documents }, { cancelled: true } if aborted, or null on failure.
// documents = [{ id, type:'pdf', title, filename, url, downloadUrl, pages, size }] (pdf agent)
// artifacts = [{ id, type, title, files: [{ name, content }] }] (coding agent)
// `agent` is the selected mode (auto, chat, coding, ...).
export const agentMessage = async ({conversationId, prompt, agent, signal }) => {
    try {
        const response = await api.post("/agent/agent/chat", {
            conversationId,
            prompt,
            agent: typeof agent === "string" ? agent.toLowerCase() : undefined,
        }, { signal })
        const data = response.data
        console.log("AI response:", data)

        // Older/plain replies are just a string
        if (typeof data === "string") return { answer: data, images: [], artifacts: [], documents: [] }

        return {
            answer: data?.answer || "",
            images: data?.images || [],
            artifacts: data?.artifacts || [],
            documents: data?.documents || [],
            credits: typeof data?.credits === "number" ? data.credits : undefined,
            failed: !!data?.failed,
        }
    } catch (error) {
        // The user pressed Stop
        if (error?.code === "ERR_CANCELED") return { cancelled: true }
        // Out of credits (the agent service answers 402)
        if (error?.response?.status === 402) return { noCredits: true }
        console.error("Agent error:", error.response?.data || error.message)
        return null
    }
}
