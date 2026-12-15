import 'dotenv/config'   // first import, so .env is loaded before redis.js reads REDIS_URL
import express from 'express'
import connectDB from './db/index.js'
import authRoute from './route/auth.route.js'
import cors from "cors";

const PORT = process.env.PORT

const app = express()
app.use(cors({
    origin:process.env.FRONTEND_URL,
    credentials: true
}))
app.use(express.json())

app.use('/api',authRoute)

app.get('/',(req,res)=>{
    res.json({message: "Auth of Sloth Ai"})
})
app.listen(PORT,()=>{
    console.log(`server started at ${PORT}`);
    connectDB()
})