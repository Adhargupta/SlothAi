import { ChatGroq } from "@langchain/groq"
import { ChatGoogleGenerativeAI } from "@langchain/google-genai"
import { ChatOpenRouter } from "@langchain/openrouter";


const groq = new ChatGroq({
    model: "openai/gpt-oss-120b",
    temperature: 0,
    maxTokens: undefined,
    maxRetries: 2,
    // other params...
})

const gemini = new ChatGoogleGenerativeAI({
    model: "gemini-2.5-pro",
    temperature: 0,
    maxRetries: 2,
    
    // other params...
})

const openrouter = new ChatOpenRouter({
  model: "deepseek/deepseek-chat",
  maxTokens: 2500,
  // other params...
});

export const generated = async (agent)=>{

    switch (agent) {
        case 'chat':
            return groq
        case 'search':
            return groq
        case 'coding': // the router returns 'coding'
            return openrouter

        default:
            return groq;
    }

}