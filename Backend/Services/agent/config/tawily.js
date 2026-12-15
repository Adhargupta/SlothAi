import { TavilySearch } from "@langchain/tavily";

export const tool = new TavilySearch({
  maxResults: 5,
  topic: "general",
  searchDepth: "advanced",
  includeAnswer: true,
  includeImages: true,
  includeImageDescriptions: true,
});