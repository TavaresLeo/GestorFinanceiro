import { api } from './api';
import type {
  CopilotChatResponse,
  CopilotHistoryResponse,
} from '../types/api';

export const copilotService = {
  getHistory(signal?: AbortSignal): Promise<CopilotHistoryResponse> {
    return api.get<CopilotHistoryResponse>('/copilot/history', signal);
  },

  sendMessage(message: string): Promise<CopilotChatResponse> {
    return api.post<CopilotChatResponse>('/copilot/chat', { message }, 35000);
  },

  clearHistory(): Promise<void> {
    return api.delete<void>('/copilot/history');
  },
};
