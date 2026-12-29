import { contractGetPath } from '@/shared/lib/contract-api';

export interface SlashCommandInfo {
  name: string;
  usage: string;
  description: string;
}

export async function listCommands(): Promise<SlashCommandInfo[]> {
  const res = await contractGetPath('/api/v1/ai/commands', {}) as { commands?: SlashCommandInfo[] };
  return Array.isArray(res.commands) ? res.commands : [];
}
