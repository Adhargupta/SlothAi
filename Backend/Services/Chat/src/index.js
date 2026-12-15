import dotenv from 'dotenv'
dotenv.config()
import express from 'express'
const app = express()

import cors from 'cors'
import { connectDB } from './db/index.js'
import conversationRouter from './routes/conversation.router.js'
app.use(cors({
    origin: process.env.FRONTEND_URL,
    credentials: true
}))
app.use(express.json())
app.use('/converstion',conversationRouter)
const PORT = process.env.PORT
app.get('/',(req,res)=>{
    res.json({message: 'Message service of SlothAi'})
})
app.listen(PORT,()=>{
    console.log(`server started at ${PORT}`);
    connectDB()
})