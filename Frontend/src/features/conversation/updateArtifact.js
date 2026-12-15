import { api } from "../../../utils/axios.js"

// Saves the edited files of an artifact in the database.
// Returns true on success, false on failure.
export const updateArtifact = async ({ conversationId, artifactId, files }) => {
    try {
        await api.patch("/chat/converstion/updateArtifact", { conversationId, artifactId, files })
        return true
    } catch (error) {
        console.error("Update artifact error:", error.response?.data || error.message)
        return false
    }
}
