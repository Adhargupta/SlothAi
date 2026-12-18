import mongoose from "mongoose";


const userSchema = new mongoose.Schema({
    // Not unique: two Google users can share a display name, which made login crash with E11000
    username: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
    },
    avatar: {
        type: String,
        default: null
    },
    email:{
        type:String,
        required:true,
        unique: true,
        trim:true,
    },
    credits:{
        type:Number,
        required:true,
        default:50
    },
    plan:{
        type:String,
        default:'free'
    },
    totalCredits:{
        type:Number,
        default: 50
    },
    planExpiresAt:{
        type: Date
    },
    firebaseUID:{
        type:String,
        unique: true
    }
},{timestamps:true})

export const User = mongoose.models.User || mongoose.model('User',userSchema)
