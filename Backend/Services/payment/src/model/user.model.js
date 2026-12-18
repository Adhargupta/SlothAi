import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
    credits:{
        type:Number,
        default:50
    },
    plan:{
        type:String,
        default:'free'
    },
    totalCredits:{
        type:Number,
        default:50
    },
    planExpiresAt:{
        type: Date
    }
},{timestamps:true})

export const User = mongoose.models.User || mongoose.model('User',userSchema)
