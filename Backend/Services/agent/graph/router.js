import { generated } from "../config/llmModels.js"

export const router = async (state)=>{
    const picked = typeof state.agent === "string" ? state.agent.trim().toLowerCase() : ""
    if(picked && picked!=="auto"){
        return {
            ...state,
            agent: picked
        }
    }

    const llm = await generated('router')
    const prompt = `You are an agent router.

Available agents:
- chat
- search
- coding
- pdf
- ppt
- image

Rules:

chat:
General conversation,
explanations,
learning,
questions.

search:
Current events,
latest information,
news,
recent developments,
internet lookup.

coding:
Generate code,
debug code,
build projects,
architecture,
API design.

pdf:
Questions about generated PDFs
or document context.

ppt:
Questions about generated PPTs
or PPT context.

image:
Image generation requests,
image editing,
visual creation.

Return ONLY one word:
chat
search
coding
pdf
ppt
image

User Query: 
${state.prompt}
`

    const response = await llm.invoke(prompt)
    return {
        ...state,
        agent: response.content.trim().toLowerCase()
    }
}