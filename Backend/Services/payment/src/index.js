import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { connectDB } from './db/index.js'
import paymentRouter from './routes/payment.route.js'

const app = express()
app.use(cors({
    origin: process.env.FRONTEND_URL,
    credentials: true
}))
app.use(express.json())
app.use('/payment',paymentRouter)

const PORT = process.env.PORT
app.get('/',(req,res)=>{
    res.json({message: 'Payment service of SlothAi'})
})
app.listen(PORT,()=>{
    console.log(`server started at ${PORT}`);
    connectDB()
})
