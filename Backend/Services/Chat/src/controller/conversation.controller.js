import { Conversation } from "../model/conversation.model.js";
import { Message } from "../model/message.model.js";

const createConversation = async(req,res)=>{
    try {
        const userId = req.headers['x-user-id']
        console.log(userId);
        const converation = await Conversation.create({
            userId
        })
        return res.status(200).json({converation})
    } catch (error) {
        return res.status(500).json({message: 'Something went wrong while creating conversation'})
    }
}
const getConversations = async(req,res)=>{
    try {
        const userId = req.headers['x-user-id']
        console.log(userId);
        const converation = await Conversation.find({
            userId
        }).sort({updatedAt: -1})
        return res.status(200).json({converation})
    } catch (error) {
        return res.status(500).json({message: 'Something went wrong while getting conversation'})
    }
}
const saveMessage = async(req,res)=>{
    try {
        const {conversationId, role, content, images, artifacts, documents} = req.body
        const userId = req.headers['x-user-id']
        const conversation = await Conversation.findOne({
            _id: conversationId,
            userId
        });
        if (!conversation){
            throw new Error('Conversation not found')
        }

        const message = await Message.create({
            conversationId: conversation._id,
            role,
            content,
            images,
            artifacts,
            documents
        })
        conversation.updatedAt = new Date();
        await conversation.save();

        return res.status(200).json({message})

    } catch (error) {
        return res.status(500).json({message:'something went wrong while creating message'})
    }
}
// Saves the edited files of an artifact (Edit -> Save in the artifact panel)
const updateArtifact = async (req, res) => {
    try {
        const { conversationId, artifactId, files } = req.body
        const userId = req.headers['x-user-id']

        if (!conversationId || artifactId === undefined || !Array.isArray(files)) {
            return res.status(400).json({ message: 'conversationId, artifactId and files are required' })
        }

        // The conversation must belong to the logged-in user
        const conversation = await Conversation.findOne({ _id: conversationId, userId })
        if (!conversation) {
            return res.status(404).json({ message: 'Conversation not found' })
        }

        // Keep only name + content, so nothing else can be written
        const cleanFiles = files.map(({ name, content }) => ({ name: String(name), content: String(content ?? '') }))

        // "$" = the artifact that matched "artifacts.id" in the filter
        const message = await Message.findOneAndUpdate(
            { conversationId: conversation._id, 'artifacts.id': Number(artifactId) },
            { $set: { 'artifacts.$.files': cleanFiles } },
            { new: true }
        )
        if (!message) {
            return res.status(404).json({ message: 'Artifact not found' })
        }

        return res.status(200).json({ message: 'Artifact updated' })
    } catch (error) {
        return res.status(500).json({ message: 'something went wrong while updating artifact' })
    }
}

const getMessages = async (req, res) => {
  try {
    // Get conversation ID from URL
    const { conversationId } = req.params;

    // Get logged-in user ID from Gateway
    const userId = req.headers["x-user-id"];

    // Verify conversation ownership
    const conversation = await Conversation.findOne({
      _id: conversationId,
      userId
    });

    if (!conversation) {
      return res.status(404).json({
        message: "Conversation not found"
      });
    }

    // Fetch messages of this conversation
    const messages = await Message.find({
      conversationId
    }).sort({ createdAt: 1 });

    return res.status(200).json({ messages });

  } catch (error) {
    return res.status(500).json({
      message: "Something went wrong while getting messages"
    });
  }
};

const updateTitle = async(req,res)=>{
    try {
        const {conversationId} = req.body
        const title = String(req.body.title || '').replace(/\s+/g, ' ').trim().slice(0, 60)
        const userId = req.headers['x-user-id'];
        if (!title){
            return res.status(400).json({message:'Title is required'})
        }
        const conversation = await Conversation.findOneAndUpdate(
        {
            _id: conversationId,
            userId
        },
        {
            $set: { title }
        },
        {
            new: true
        }
        );
        if (!conversation){
            throw new Error('Conversation not found')
        }
        return res.status(200).json({conversation})
    } catch (error) {
        return res.status(500).json({message:'Something went wrong'})
    }
}
export {
    createConversation,
    getConversations,
    saveMessage,
    getMessages,
    updateTitle,
    updateArtifact
}