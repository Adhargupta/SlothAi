import { StateGraph } from "@langchain/langgraph"
import { agentState } from "./state.js"
import { router } from "./router.js"
import { chat } from "../agents/chat.agent.js"
import { search } from "../agents/search.agent.js"
import { coding } from "../agents/coding.agent.js"
import { image } from "../agents/image.agent.js"
import { ppt } from "../agents/ppt.agent.js"
import { pdf } from "../agents/pdf.agent.js"

// "auto" is not a node: the router resolves it to a real agent (chat/search/coding/...) first.
// Every agent node returns a state object (LangGraph throws on undefined).

const workflow = new StateGraph(agentState)
workflow.addNode('router',router)
workflow.addNode('chat',chat)
workflow.addNode('search',search)
workflow.addNode('coding',coding)
workflow.addNode('pdf',pdf)
workflow.addNode('ppt',ppt)
workflow.addNode('image',image)

workflow.addEdge('__start__','router')
workflow.addConditionalEdges('router',(state)=>{
    switch (state.agent){
        case 'search':
            return 'search'
        case 'coding':
            return 'coding'
        case 'pdf':
            return 'pdf'
        case 'ppt':
            return 'ppt'
        case 'image':
            return 'image'
        default:               // 'chat' and anything unknown
            return 'chat'
    }
},{
    chat:'chat',
    search:'search',
    coding:'coding',
    image:'image',
    ppt:'ppt',
    pdf:'pdf',
})

// search has no real implementation yet, so it continues to chat for the answer
workflow.addEdge('search','chat')

workflow.addEdge('chat','__end__')
workflow.addEdge('coding','__end__')
workflow.addEdge('image','__end__')
workflow.addEdge('ppt','__end__')
workflow.addEdge('pdf','__end__')

export const graph = workflow.compile()
