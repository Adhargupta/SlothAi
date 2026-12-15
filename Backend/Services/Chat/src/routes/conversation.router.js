
import { Router } from "express";

import {
  createConversation,
  getConversations,
  getMessages,
  saveMessage,
  updateTitle,
  updateArtifact
} from "../controller/conversation.controller.js";

const conversationRouter = Router();

// Create a new conversation
conversationRouter.post("/createConversation", createConversation);

// Get all conversations of logged-in user
conversationRouter.get("/getConversations", getConversations);

// Save a message in a conversation
conversationRouter.post("/saveMessage", saveMessage);

// Get all messages of a specific conversation
// GET /chat/converstion/getMessages/:conversationId (via the gateway)
conversationRouter.get("/getMessages/:conversationId", getMessages);

// Update conversation title
conversationRouter.patch("/updateTitle", updateTitle);

// Save edited artifact files
// PATCH /chat/converstion/updateArtifact (via the gateway)
conversationRouter.patch("/updateArtifact", updateArtifact);

export default conversationRouter;
