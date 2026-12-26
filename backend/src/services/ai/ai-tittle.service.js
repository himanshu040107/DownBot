import { ChatGroq } from '@langchain/groq';
import { env } from '../../config/env.js';
import { HumanMessage, SystemMessage } from 'langchain';
import * as z from 'zod';

const titleSchema = z.object({
  title: z.string().min(1).max(60)
    .describe("The title of the conversation on the basis of the user's message"),
});


/**
 * @function generateTitle
 * @param {string} message - The user's message to generate a title for
 * @returns {Promise<{ title: string }>} The generated title
 */
export async function generateTitle(message) {
    const model = new ChatGroq({
      model: 'qwen/qwen3.8-27b',
      maxTokens: 128,
      apiKey: env.GROQ_API_KEY,
    }).withStructuredOutput(titleSchema);
    const systemMessage = new SystemMessage(`
        You are an AI assistant that generates a concise and relevant title for a conversation based on the user's message.

        ## Follow these guidelines:
        - The title should be concise and relevant to the user's message.
        - The title should be no longer than 60 characters.
        - Avoid using generic titles like "Chat" or "Conversation".
        - Focus on the main topic or intent of the user's message.
        
        `)

    const humanMessage = new HumanMessage(message);
    return model.invoke([ systemMessage, humanMessage ]);
}