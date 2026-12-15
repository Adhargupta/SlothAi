import { tool } from "../config/tawily.js"

const MAX_IMAGES = 4   // how many images we send back to the UI

// Runs a web search for the user's prompt and puts the result in the state.
// The graph continues to the chat agent afterwards (see graph.js).
export const search = async (state) => {
    try {
        const response = await tool.invoke({ query: state.prompt })

        // On some failures the Tavily tool returns { error } (or a string) instead of throwing
        if (!response || typeof response !== "object" || !Array.isArray(response.results)) {
            console.error("Search returned no results:", response?.error || response)
            return { ...state, seachResults: null, images: [] }
        }

        // Debug: what Tavily found for this question (remove when you no longer need it)
        console.log(`Search for "${state.prompt}":`)
        response.results.forEach((r) => console.log(` - ${r.title} | ${r.url}`))

        // Tavily gives images as strings, or as { url, description } when descriptions are on.
        // The Message model stores plain URL strings, so keep only the URLs.
        const images = (response.images || [])
            .map((img) => (typeof img === "string" ? img : img?.url))
            .filter(Boolean)
            .slice(0, MAX_IMAGES)

        return { ...state, seachResults: response, images }
    } catch (error) {
        console.error("Search failed:", error.message)
        // Keep the old state (prompt, conversationId, userId), otherwise the chat agent crashes
        return { ...state, seachResults: null, images: [] }
    }
}
