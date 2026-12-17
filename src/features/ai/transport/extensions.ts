import { apiGet } from '@/shared/lib/api';

export interface SlashCommandInfo {
  name: string;
  usage: string;
  description: string;
}

export async function listCommands(): Promise<SlashCommandInfo[]> {
  const res = await apiGet<{ commands?: SlashCommandInfo[] }>('/api/v1/ai/commands');
  return Array.isArray(res.commands) ? res.commands : [];
}
