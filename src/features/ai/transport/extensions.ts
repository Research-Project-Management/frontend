import { apiGet } from '@/shared/lib/api';

export interface SlashCommandInfo {
  name: string;
  usage: string;
  description: string;
}

export interface AgentPresetInfo {
  id: string;
  version: number;
  name: string;
  description: string;
  preferredModel?: string | null;
}

export interface SkillInfo {
  name: string;
  description: string;
  userInvocable: boolean;
}

export async function listCommands(): Promise<SlashCommandInfo[]> {
  const res = await apiGet<{ commands?: SlashCommandInfo[] }>('/api/v1/ai/commands');
  return Array.isArray(res.commands) ? res.commands : [];
}

export async function listPresets(): Promise<AgentPresetInfo[]> {
  const res = await apiGet<{
    presets?: Array<{
      id: string;
      version: number;
      name: string;
      description: string;
      preferred_model?: string | null;
    }>;
  }>('/api/v1/ai/presets');
  return (res.presets ?? []).map((p) => ({
    id: p.id,
    version: p.version,
    name: p.name,
    description: p.description,
    preferredModel: p.preferred_model ?? null,
  }));
}

export async function listSkills(): Promise<{
  skills: SkillInfo[];
  digest: string;
}> {
  const res = await apiGet<{
    skills?: Array<{
      name: string;
      description: string;
      user_invocable: boolean;
    }>;
    digest?: string;
  }>('/api/v1/ai/skills');
  return {
    skills: (res.skills ?? []).map((s) => ({
      name: s.name,
      description: s.description,
      userInvocable: s.user_invocable,
    })),
    digest: res.digest ?? '',
  };
}
