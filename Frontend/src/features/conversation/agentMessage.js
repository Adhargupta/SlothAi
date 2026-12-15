import { api } from "../../../utils/axios.js"

// Sends the prompt to the agent service.
// Returns { answer, images, artifacts, documents }, or null on failure.
// documents = [{ id, type:'pdf', title, filename, url, downloadUrl, pages, size }] (pdf agent)
// artifacts = [{ id, type, title, files: [{ name, content }] }] (coding agent)
// `agent` is the selected mode (auto, chat, coding, ...).
export const agentMessage = async ({ conversationId, prompt, agent }) => {
    try {
        const response = await api.post("/agent/agent/chat", {
            conversationId,
            prompt,
            agent: typeof agent === "string" ? agent.toLowerCase() : undefined,
        })
        const data = response.data
        console.log("AI response:", data)

        // Older/plain replies are just a string
        if (typeof data === "string") return { answer: data, images: [], artifacts: [], documents: [] }

        return { answer: data?.answer || "", images: data?.images || [], artifacts: data?.artifacts || [], documents: data?.documents || [] }
    } catch (error) {
        console.error("Agent error:", error.response?.data || error.message)
        return null
    }
}
