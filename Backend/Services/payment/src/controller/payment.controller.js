import crypto from 'node:crypto'
import { plans } from "../plans/plans.js"
import razorpay from "../utils/razorpay.js"
import redis from '../../../../Sharred/redis/redis.js'
import { Payment } from '../model/payment.model.js'
import { User } from '../model/user.model.js'

const getSessionCookie = (req) => {
    const raw = req.headers.cookie || ''
    for (const part of raw.split(';')) {
        const [name, ...rest] = part.trim().split('=')
        if (name === 'session') return decodeURIComponent(rest.join('='))
    }
    return null
}

const getPlans = async(req,res)=>{
    try {
        return res.status(200).json({plans: Object.values(plans)})
    } catch (error) {
        return res.status(500).json({message:`${error} occured while getting plans`})
    }
}

const createOrder = async(req,res)=>{
    try {
        const {plan} = req.body
        const userId = req.headers['x-user-id']
        const selectedPlan = plans[plan]

        if(!selectedPlan || selectedPlan.amount === 0){
            return res.status(404).json({message:'Plan not found'})
        }

        const order = await razorpay.orders.create({
            amount: selectedPlan.amount*100,
            currency: "INR",
            receipt: `receipt-${Date.now()}`
        })

        await Payment.create({
            userId,
            orderId:order.id,
            amount: selectedPlan.amount,
            credits: selectedPlan.credits,
            plan: selectedPlan.id,
            status: "created"
        })

        return res.status(200).json({order,plan:selectedPlan,key:process.env.RAZORPAY_ID})
    } catch (error) {
        return res.status(500).json({message:`${error?.error?.description || error.message} occured while creating order`})
    }
}


const verifyPayment = async(req,res)=>{
    try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body
        const userId = req.headers['x-user-id']

        const expectedSignature = crypto
            .createHmac("sha256", process.env.RAZORPAY_SECRET)
            .update(`${razorpay_order_id}|${razorpay_payment_id}`)
            .digest("hex")

        if (expectedSignature !== razorpay_signature) {
            return res.status(400).json({message:'Invalid signature'})
        }

        const payment = await Payment.findOneAndUpdate(
            {orderId:razorpay_order_id, userId, status:'created'},
            {status:'paid', paymentId:razorpay_payment_id},
            {new:true}
        )
        if(!payment){
            return res.status(404).json({message:'Payment not found or already verified'})
        }

        const user = await User.findByIdAndUpdate(
            userId,
            {
                $inc:{credits:payment.credits, totalCredits:payment.credits},
                $set:{
                    plan:payment.plan,
                    planExpiresAt:new Date(Date.now() + plans[payment.plan].validity*24*60*60*1000)
                }
            },
            {new:true}
        )
        if(!user){
            return res.status(404).json({message:'User not found'})
        }

        const sessionID = getSessionCookie(req)
        if(sessionID){
            const session = await redis.get(`session:${sessionID}`)
            if(session){
                const data = JSON.parse(session)
                data.credits = user.credits
                data.totalCredits = user.totalCredits
                data.plan = user.plan
                data.planExpiresAt = user.planExpiresAt
                await redis.set(`session:${sessionID}`,JSON.stringify(data),"EX",7*24*60*60)
            }
        }

        return res.status(200).json({message:'Payment successful',credits:user.credits,plan:user.plan,planExpiresAt:user.planExpiresAt})
    } catch (error) {
        return res.status(500).json({message:`${error} occured while verifying payment`})
    }
}

export {
    getPlans,
    createOrder,
    verifyPayment
}
