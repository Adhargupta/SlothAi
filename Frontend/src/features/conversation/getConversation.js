import { api } from "../../../utils/axios.js";

export const getConversation = async()=>{
    try {
        const response = await api.get("/chat/converstion/getConversations")
        // console.log(response);
        return response
    } catch (error) {
        console.error("Fetching conversation error:", error);
    }

}