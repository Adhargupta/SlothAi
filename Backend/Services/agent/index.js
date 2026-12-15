// Must be the first import: ESM evaluates every import before the code below runs,
// so dotenv.config() further down would load .env too late for llmModels.js
import 'dotenv/config'


import express from 'express'
import agentRouter from './routes/agent.route.js'
const app = express()
app.use(express.json())

app.use('/agent',agentRouter)


// import cors from 'cors'
// app.use(cors({
//     origin: process.env.FRONTEND_URL,
//     credentials: true
// }))


const PORT = process.env.PORT
app.get('/',(req,res)=>{
    res.json({message: 'Ai agent service of SlothAi'})
})


import { connectDB } from './db/index.js'
app.listen(PORT,()=>{
    console.log(`server started at ${PORT}`);
    connectDB()
})