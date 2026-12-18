import mongoose from "mongoose";

const filesSchema = new mongoose.Schema({
    name: String,
    content: String
},{
    timestamps:true,
    _id:false
})

const artifactsSchema = new mongoose.Schema({
    id:Number,
    type:String,
    title:String,
    files: [filesSchema]
},{timestamps:true,_id:false})

// Slide data kept for the in-app PPT preview
const slideSchema = new mongoose.Schema({
    title: String,
    points: [String]
},{_id:false})

// Generated files (PDF / PPT) shown as a download/preview card under the AI message
const documentsSchema = new mongoose.Schema({
    id: String,
    type: String,          // 'pdf' | 'ppt'
    title: String,
    subtitle: String,      // ppt
    filename: String,
    url: String,           // inline link (preview)
    downloadUrl: String,   // link that forces a download
    pages: Number,         // pages (pdf) or slides (ppt)
    size: Number,          // bytes
    theme: mongoose.Schema.Types.Mixed,   // ppt: colours + fonts of the generated deck
    slides: [slideSchema]                 // ppt: slide titles + points
},{_id:false})

const messageSchema = new mongoose.Schema({
    conversationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Conversation'
    },
    role: {
        type: String,
        enum: ['user','ai']
    },
    content: String,
    images: [String],
    artifacts: [artifactsSchema],
    documents: [documentsSchema]
},{timestamps:true})

export const Message = mongoose.models.Message || mongoose.model('Message',messageSchema)