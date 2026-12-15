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

// Generated files (e.g. PDFs) shown as a download/preview card under the AI message
const documentsSchema = new mongoose.Schema({
    id: String,
    type: String,          // 'pdf'
    title: String,
    filename: String,
    url: String,           // inline link (preview)
    downloadUrl: String,   // link that forces a download
    pages: Number,
    size: Number           // bytes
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