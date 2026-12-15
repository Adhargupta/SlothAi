import Router from 'express'
import { agent } from '../controller/agent.controller.js'
const agentRouter = Router()
agentRouter.post('/chat',agent)
export default agentRouter