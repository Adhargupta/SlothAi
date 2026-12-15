import axios from "axios"

// Reads the stored messages straight from the chat service.
// (It used to import the Frontend axios instance, which uses import.meta.env and
// the browser cookie; neither exists in Node, so the agent crashed on startup.)
export const getMessages = async(conversationId, userId)=>{
    try {
        const response = await axios.get(
            `${process.env.CHAT_SERVICE}/converstion/getMessages/${conversationId}`,
            { headers: { 'x-user-id': userId } }
        )
        return (response.data.messages || []).map((message) => ({
            id: message._id,
            // DB stores "ai"; the UI uses "assistant"
            role: message.role === "user" ? "user" : "assistant",
            content: message.content,
        }))
    } catch (error) {
        console.log('getMessages failed:', error.message);
        return null
    }
}
