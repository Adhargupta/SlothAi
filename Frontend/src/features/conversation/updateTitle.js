import { api } from "../../../utils/axios.js";

// Turns a message into a short sidebar title (~35 chars, cut at a word boundary)
export const makeTitle = (text, max = 35) => {
    const clean = text.replace(/\s+/g, " ").trim();
    if (clean.length <= max) return clean;
    const cut = clean.slice(0, max);
    const lastSpace = cut.lastIndexOf(" ");
    return (lastSpace > 15 ? cut.slice(0, lastSpace) : cut).trimEnd() + "…";
}

// Saves the title on the server. Returns the updated conversation, or null on failure.
export const updateTitle = async (conversationId, title) => {
    try {
        const response = await api.patch("/chat/converstion/updateTitle", { conversationId, title })
        return response.data.conversation
    } catch (error) {
        console.error("Updating title error:", error);
        return null
    }
}
