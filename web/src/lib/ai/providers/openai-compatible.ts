import OpenAI from 'openai';
import type { ChatCompletion, ChatCompletionCreateParamsNonStreaming } from 'openai/resources/chat/completions';
import { AiProviderError, abortError, type LlmProvider, type LlmRequest } from './types';
import { mapOpenAiError, openaiMessage, readOpenAiCompletion } from './openai';

export interface OpenAICompatibleConfig {
  baseUrl: string;
  model: string;
}

export function normalizeOpenAICompatibleUrl(value: string): string {
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new AiProviderError('badRequest'); }
  const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) || url.username || url.password || url.search || url.hash) {
    throw new AiProviderError('badRequest');
  }
  return url.href.replace(/\/+$/, '');
}

export function openAICompatibleParams(req: LlmRequest, config: OpenAICompatibleConfig): ChatCompletionCreateParamsNonStreaming {
  const model = config.model.trim();
  if (!model) throw new AiProviderError('badRequest');
  const params: ChatCompletionCreateParamsNonStreaming = {
    model,
    messages: [{ role: 'system', content: req.system }, ...req.messages.map(openaiMessage)],
    max_tokens: req.maxTokens,
  };
  if (req.tools?.length) {
    params.tools = req.tools.map(tool => ({
      type: 'function' as const,
      function: { name: tool.name, description: tool.description, parameters: tool.input_schema },
    }));
    params.tool_choice = 'auto';
  }
  if (req.json) params.response_format = { type: 'json_object' };
  return params;
}

export function createOpenAICompatibleProvider(config: OpenAICompatibleConfig): LlmProvider {
  const baseURL = normalizeOpenAICompatibleUrl(config.baseUrl);
  return {
    async complete(apiKey, req) {
      if (req.signal?.aborted) throw abortError();
      const client = new OpenAI({ apiKey, baseURL, dangerouslyAllowBrowser: true, maxRetries: 2 });
      const startedAt = performance.now();
      let completion: ChatCompletion;
      try {
        completion = await client.chat.completions.create(openAICompatibleParams(req, config), { signal: req.signal });
      } catch (err) {
        throw mapOpenAiError(err, apiKey);
      }
      return readOpenAiCompletion(completion, startedAt);
    },
  };
}
