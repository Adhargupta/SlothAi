import { api } from "../../../utils/axios.js";

// Returned when the server says this conversation does not exist for the
// logged-in user (deleted, another account, or an old /c/<id> link).
export const CONVERSATION_NOT_FOUND = "conversation-not-found";

// Fetches all saved messages of a conversation (oldest first).
// Returns an array of { role: "user" | "assistant", content, images, artifacts, documents },
// CONVERSATION_NOT_FOUND on a 404, or null on any other failure.
export const getMessages = async (conversationId) => {
    try {
        const response = await api.get(`/chat/converstion/getMessages/${conversationId}`)
        return (response.data.messages || []).map((message) => ({
            id: message._id,
            // DB stores "ai"; the UI uses "assistant"
            role: message.role === "user" ? "user" : "assistant",
            content: message.content,
            images: message.images || [],
            artifacts: message.artifacts || [],
            documents: message.documents || [],
        }))
    } catch (error) {
        if (error.response?.status === 404) return CONVERSATION_NOT_FOUND
        console.error("Fetching messages error:", error);
        return null
    }
}
