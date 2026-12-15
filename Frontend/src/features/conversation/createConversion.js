import { api } from "../../../utils/axios.js";

// Creates a conversation for the logged-in user (the gateway adds x-user-id)
// and returns the new conversation document, or null on failure.
export const createConversation = async()=>{
    try {
        const response = await api.post("/chat/converstion/createConversation",{})
        return response.data.converation
    } catch (error) {
        console.error("Creating conversation error:", error);
        return null
    }

}