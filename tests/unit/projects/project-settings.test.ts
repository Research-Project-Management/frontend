import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as api from '@/shared/lib/api';
import { projectGeneralSchema } from '@/features/projects/project-id/settings/schemas/general.schema';
import { LabelService } from '@/features/projects/project-id/settings/services/label.service';
import {
  transferOwnershipApi,
  ProjectService,
} from '@/features/projects/shell/services/project.service';

describe('Project Settings, Labels Segmentation & Ownership Transfer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });

  describe('Project General Schema', () => {
    it('validates scientific projects with structured research profile and rejects invalid identifiers', () => {
      const fullParsed = projectGeneralSchema.parse({
        name: 'Benchmark evaluation of LLMs on biomedical NLP',
        identifier: 'LLM-MED',
        description: 'Comprehensive evaluation on Vietnamese medical datasets.',
        researchDomains: ['ai-ml', 'databases'],
        researchSubfields: [
          {
            scheme: 'acm',
            domainId: 'ai-ml',
            code: '10010147.10010257',
            label: 'Machine learning',
          },
        ],
        status: 'active' as const,
        priority: 'high' as const,
        startDate: '2026-09-01',
        targetDate: '2027-08-31',
      });
      expect(fullParsed.identifier).toBe('LLM-MED');
      expect(fullParsed.researchDomains).toEqual(['ai-ml', 'databases']);
      expect(fullParsed.researchSubfields[0].code).toBe('10010147.10010257');
      expect(fullParsed.priority).toBe('high');

      const minimalParsed = projectGeneralSchema.parse({
        name: 'Exploratory Lab Sandbox',
        identifier: 'SANDBOX',
        description: '',
        researchDomains: [],
        researchSubfields: [],
        status: 'planning' as const,
        priority: 'none' as const,
        startDate: null,
        targetDate: null,
      });
      expect(minimalParsed.researchDomains).toEqual([]);
      expect(minimalParsed.researchSubfields).toEqual([]);
      expect(minimalParsed.startDate).toBeNull();

      const invalid = projectGeneralSchema.safeParse({
        name: 'Invalid Project',
        identifier: 'INVALID ID!@#',
        description: '',
        status: 'active' as const,
        priority: 'low' as const,
      });
      expect(invalid.success).toBe(false);
    });
  });

  describe('LabelService Subsystem Segmentation', () => {
    it('queries /api/v1/spaces/:projectId/labels with optional type filter and creates typed labels', async () => {
      const apiFetchSpy = vi.spyOn(api, 'apiFetch').mockResolvedValueOnce({
        labels: [
          { id: '1', name: 'Bug', color: '#ef4444', type: 'work_item' },
          { id: '2', name: 'Survey', color: '#10b981', type: 'library' },
        ],
      });

      const allLabels = await LabelService.getProjectLabels('proj-123');
      expect(apiFetchSpy).toHaveBeenCalledWith('/api/v1/spaces/proj-123/labels', 'GET', undefined, {
        params: { type: undefined },
      });
      expect(allLabels).toHaveLength(2);

      apiFetchSpy.mockResolvedValueOnce({
        labels: [{ id: '1', name: 'Deep Learning', color: '#3b82f6', type: 'work_item' }],
      });
      const filtered = await LabelService.getProjectLabels('proj-123', 'work_item');
      expect(apiFetchSpy).toHaveBeenCalledWith('/api/v1/spaces/proj-123/labels', 'GET', undefined, {
        params: { type: 'work_item' },
      });
      expect(filtered[0].name).toBe('Deep Learning');

      apiFetchSpy.mockResolvedValueOnce({
        label: {
          id: 'new-id',
          name: 'Benchmark Dataset',
          color: '#8b5cf6',
          type: 'library',
        },
      });
      const created = await LabelService.createProjectLabel('proj-123', {
        name: 'Benchmark Dataset',
        color: '#8b5cf6',
        type: 'library',
      });
      expect(apiFetchSpy).toHaveBeenCalledWith('/api/v1/spaces/proj-123/labels', 'POST', {
        name: 'Benchmark Dataset',
        color: '#8b5cf6',
        type: 'library',
      }, undefined);
      expect(created.type).toBe('library');
    });
  });

  describe('Project Ownership Transfer', () => {
    it('posts newOwnerId to the project transfer-ownership API via ProjectService', async () => {
      const mockResponse = {
        message: 'Project ownership transferred successfully',
        previousOwner: { userId: 'user-owner', role: 'coordinator' },
        newOwner: { userId: 'user-collaborator', role: 'owner' },
      };

      const apiFetchSpy = vi
        .spyOn(api, 'apiFetch')
        .mockResolvedValue(mockResponse as never);

      const directRes = await transferOwnershipApi('proj-123', 'user-collaborator');
      expect(apiFetchSpy).toHaveBeenCalledWith(
        '/api/v1/spaces/proj-123/transfer-ownership', 'POST',
        { newOwnerId: 'user-collaborator' },
        undefined,
      );
      expect(directRes.newOwner.role).toBe('owner');
      expect(directRes.previousOwner.role).toBe('coordinator');

      const serviceRes = await ProjectService.transferOwnership('proj-456', 'user-collaborator');
      expect(apiFetchSpy).toHaveBeenCalledWith(
        '/api/v1/spaces/proj-456/transfer-ownership', 'POST',
        { newOwnerId: 'user-collaborator' },
        undefined,
      );
      expect(serviceRes.newOwner.userId).toBe('user-collaborator');
    });
  });
});
