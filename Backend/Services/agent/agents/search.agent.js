import { tool } from "../config/tawily.js"

const MAX_IMAGES = 4   // how many images we send back to the UI
const MAX_CANDIDATES = 12   // how many Tavily images we test to find MAX_IMAGES that work
const CHECK_TIMEOUT = 3500  // ms to wait for one image to answer

// Hosts whose image links block or expire for normal browsers (social "crawler" media).
// The UI hides any image that fails to load, so these would just disappear.
const BLOCKED_HOSTS = ["fbsbx.com", "facebook.com", "fbcdn.net", "instagram.com", "cdninstagram.com"]

const isBlockedHost = (url) => {
    try {
        const host = new URL(url).hostname.toLowerCase()
        return BLOCKED_HOSTS.some((h) => host === h || host.endsWith("." + h))
    } catch {
        return true   // not a valid URL
    }
}

// True when the URL answers with an image. Only the headers are read.
const loadsAsImage = async (url) => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), CHECK_TIMEOUT)
    try {
        const res = await fetch(url, {
            method: "GET",
            signal: controller.signal,
            headers: { "User-Agent": "Mozilla/5.0", Range: "bytes=0-0", Accept: "image/*" },
        })
        res.body?.cancel().catch(() => {})
        return res.ok && (res.headers.get("content-type") || "").toLowerCase().startsWith("image/")
    } catch {
        return false
    } finally {
        clearTimeout(timer)
    }
}

// Keeps the first MAX_IMAGES urls that really load (order from Tavily is kept)
const pickWorkingImages = async (urls) => {
    const candidates = [...new Set(urls)].filter((u) => !isBlockedHost(u)).slice(0, MAX_CANDIDATES)
    const results = await Promise.all(candidates.map(loadsAsImage))
    return candidates.filter((_, i) => results[i]).slice(0, MAX_IMAGES)
}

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
        const found = (response.images || [])
            .map((img) => (typeof img === "string" ? img : img?.url))
            .filter(Boolean)
        const images = await pickWorkingImages(found)
        console.log(`Images: ${found.length} found, ${images.length} usable`)

        return { ...state, seachResults: response, images }
    } catch (error) {
        console.error("Search failed:", error.message)
        // Keep the old state (prompt, conversationId, userId), otherwise the chat agent crashes
        return { ...state, seachResults: null, images: [] }
    }
}
