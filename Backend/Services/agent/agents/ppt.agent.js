// Placeholder until the PPT agent is built.
// A LangGraph node must return an object, otherwise the graph throws.
export const ppt = async (state)=>{
    console.log("PPT agent");
    return {
        ...state,
        aiResponse: "The PPT agent isn't available yet."
    }
}
