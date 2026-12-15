import axios from 'axios'
import { graph } from '../graph/graph.js'
import { addMessage } from '../config/memory.js'
export const agent = async(req,res)=>{
    try {
        const {conversationId,prompt,agent} = req.body
        if (!conversationId || !prompt) {
            return res.status(400).json({ message: 'conversationId and prompt are required' })
        }
        
        // The chat service identifies the user from this header (the gateway adds it)
        const userId = req.headers['x-user-id']

        await axios.post(
            `${process.env.CHAT_SERVICE}/converstion/saveMessage`,
            { conversationId, role: 'user', content: prompt },
            { headers: { 'x-user-id': userId } }
        )
        // Put the user's prompt in memory BEFORE running the graph, so the AI always sees the
        // current question in its history (addMessage skips it if a cold cache already loaded it)
        await addMessage(conversationId,"user",prompt,userId)

        const result = await graph.invoke({ prompt, conversationId, userId, agent })
        const response = result.aiResponse

        // Keep memory in sync with the AI reply for the next turn
        await addMessage(conversationId,"assistant",response,userId)

        // Save the AI reply too, otherwise it is gone after a reload
        try {
            await axios.post(
                `${process.env.CHAT_SERVICE}/converstion/saveMessage`,
                { conversationId, role: 'ai', content: response, images:result.images, artifacts: result?.artifacts, documents: result?.documents },
                { headers: { 'x-user-id': userId } }
            )
        } catch (saveError) {
            console.error('could not save AI reply:', saveError.message)
        }
        return res.status(200).json({
            answer: result?.aiResponse,
            images: result?.images,
            artifacts: result?.artifacts,
            documents: result?.documents
        })
    } catch (error) {
        console.error('agent error:', error)
        return res.status(500).json({
            message:`${error}`
        })
    }
}
