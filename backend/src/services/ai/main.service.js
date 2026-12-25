import { env } from '../../config/env.js';
import { ChatOpenAI } from '@langchain/openai';

export function createChatModel() {
  return new ChatOpenAI({
    model: 'command-a-plus-05-2026',
    apiKey: env.COHERE_API_KEY,
    configuration: {
      baseURL: 'https://api.cohere.ai/compatibility/v1',
    },
  });
}