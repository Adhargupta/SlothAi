import redis from '../../../Sharred/redis/redis.js'
import { getMessages } from '../utils/getMessages.js'

const TTL = 24*60*60                                            // 24 hours
const MAX_MESSAGES = 20

export const getMemory = async(conversationId, userId)=>{
    // Agar redis me message ho toh get kr kr return krdo (json me) agr na ho toh DB se laao, redis me set krdo (string me) aur return krdo
    const key = `messages-${conversationId}`
    const cached = await redis.get(key)                         // gives string data
    if(cached){
        return JSON.parse(cached)                               // Parsing to json
    }
    const message = await getMessages(conversationId, userId)
    if(!message) return []                                      // DB lookup failed: don't cache a null
    await redis.set(key,JSON.stringify(message.slice(-MAX_MESSAGES)),"EX",TTL)
    return message
}

// Keeps the cache up to date with the newest messages (only the recent 20 are kept)
export const addMessage = async(conversationId,role,content,userId)=>{
    const key = `messages-${conversationId}`
    const message = await getMemory(conversationId, userId)     // loads old history from DB if the cache is cold

    // A cold cache is loaded from the DB, which already has the user's newest message.
    // Don't add the same message again right after itself.
    const lastMessage = message[message.length - 1]
    if (lastMessage && lastMessage.role === role && lastMessage.content === content) {
        return
    }

    message.push({
        role,
        content
    })
    const recent = message.slice(-MAX_MESSAGES)

    await redis.set(key,JSON.stringify(recent),"EX",TTL)
}
