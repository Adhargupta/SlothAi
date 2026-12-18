import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema({
    userId:{
        type: String,
        required: true,
    },
    orderId:{
        type: String,
        required: true
    },
    paymentId: String,
    amount:Number,
    currency:{
        type: String,
        default: 'INR'
    },
    credits:{
        type: Number,
        default:50
    },
    plan:{
        type: String,
        enum:['free','go','pro'],
        default: 'free'
    },
    status:{
        type: String,
        enum: ['created','paid','failed'],
        default: 'created'
    }
},{timestamps:true})

export const Payment = mongoose.models.Payment || mongoose.model('Payment',paymentSchema)
