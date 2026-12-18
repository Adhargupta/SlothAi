import axios from 'axios'
import { graph } from '../graph/graph.js'
import { addMessage } from '../config/memory.js'
import { User } from '../model/user.model.js';
// Credits charged per request, by agent. Anything not listed (e.g. "auto") costs 1.
const CREDIT_COST = {
    chat: 3,
    search: 3,
    coding:7,
    image: 5,
    pdf: 5,
    ppt: 5,
}
const getCost = (agent) => CREDIT_COST[agent] ?? 1

// Atomic: only deducts if the user still has enough credits, never goes below 0
const tokenDeduction = async (userId, reduceTokens) => {
    return User.findOneAndUpdate(
        { _id: userId, credits: { $gte: reduceTokens } },
        { $inc: { credits: -reduceTokens } },
        { returnDocument: 'after' }
    )
}

export const agent = async (req, res) => {
    try {
        const { conversationId, prompt, agent } = req.body
        if (!conversationId || !prompt) {
            return res.status(400).json({ message: 'conversationId and prompt are required' })
        }

        // The chat service identifies the user from this header (the gateway adds it)
        const userId = req.headers['x-user-id']

        // Block users who cannot pay for this request before doing any work
        const cost = getCost(agent)
        const user = await User.findById(userId).select('credits')
        if (!user) {
            return res.status(404).json({ message: 'User not found' })
        }
        if (user.credits < cost) {
            return res.status(402).json({ message: 'Not enough credits. Please upgrade your plan.' })
        }

        await axios.post(
            `${process.env.CHAT_SERVICE}/converstion/saveMessage`,
            { conversationId, role: 'user', content: prompt },
            { headers: { 'x-user-id': userId } }
        )
        // Put the user's prompt in memory BEFORE running the graph, so the AI always sees the
        // current question in its history (addMessage skips it if a cold cache already loaded it)
        await addMessage(conversationId, "user", prompt, userId)
        const result = await graph.invoke({ prompt, conversationId, userId, agent })

        // The AI could not answer: charge nothing, and don't save the error text as a chat message
        if (result?.failed) {
            console.error('agent failed (not charged):', result?.errorMessage || 'unknown error')
            return res.status(200).json({
                answer: result?.aiResponse,
                failed: true,
                error: result?.errorMessage,
                credits: user.credits
            })
        }

        // Charge only after the graph succeeded
        const updatedUser = await tokenDeduction(userId, cost)
        const response = result.aiResponse

        // Keep memory in sync with the AI reply for the next turn
        await addMessage(conversationId, "assistant", response, userId)

        // Save the AI reply too, otherwise it is gone after a reload
        try {
            await axios.post(
                `${process.env.CHAT_SERVICE}/converstion/saveMessage`,
                { conversationId, role: 'ai', content: response, images: result.images, artifacts: result?.artifacts, documents: result?.documents },
                { headers: { 'x-user-id': userId } }
            )
        } catch (saveError) {
            console.error('could not save AI reply:', saveError.message)
        }
        return res.status(200).json({
            answer: result?.aiResponse,
            images: result?.images,
            artifacts: result?.artifacts,
            documents: result?.documents,
            // new balance (falls back to the old balance minus cost if the atomic deduction found too few credits)
            credits: updatedUser?.credits ?? Math.max(user.credits - cost, 0)
        })
    } catch (error) {
        console.error('agent error:', error)
        return res.status(500).json({
            message: `${error}`
        })
    }
}