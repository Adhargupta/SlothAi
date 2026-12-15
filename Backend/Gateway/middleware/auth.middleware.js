// For tking data from redis (used when user loads the page)
import redis from "../../Sharred/redis/redis.js"
const protect = async (req,res,next)=>{
    try {
        const sessionID = req.cookies?.session
        if(!sessionID){
            return res.status(401).json({message:'Unauthorized'})
        }
        const session = await redis.get(`session:${sessionID}`)
        if (!session){
            return res.status(401).json({message:'Session expired'})
        }
        req.user = JSON.parse(session)                  // Passing it in request object
        next()
    } catch (error) {
        return res.status(500).json({message:"Unauthorized"})
    }
}
export default protect