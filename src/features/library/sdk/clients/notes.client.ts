import type {
  Note,
  CreateNoteDTO,
  UpdateNoteDTO,
  ExtractNotesOptions,
} from '@/features/library/types/core.types';
import { getNumberField, getStringField } from '@/features/library/domain/type-guards';
import { libraryClient, resolveLibraryUrl, getBasePath, isProjectSpace } from './http.client';

export type { ExtractNotesOptions, CreateNoteDTO, UpdateNoteDTO };

function getNotesUrl(spaceId?: string, suffix = ''): string {
  return resolveLibraryUrl('catalog', '/notes', spaceId, suffix);
}

type NoteEnvelope =
  | Note
  | { success?: boolean; data: Note; totalExtracted?: number; message?: string }
  | { success?: boolean; note: Note; totalExtracted?: number; message?: string }
  | { success?: boolean; literatureNote: Note; totalExtracted?: number; message?: string };

function unwrapNoteResponse(raw: NoteEnvelope): Note {
  if (raw && typeof raw === 'object') {
    if ('data' in raw && raw.data) return raw.data;
    if ('note' in raw && raw.note) return raw.note;
    if ('literatureNote' in raw && raw.literatureNote) return raw.literatureNote;
    if ('id' in raw && typeof raw.id === 'string') return raw;
  }
  return { id: '' };
}


export const NotesService = {
  list: async (spaceId?: string, itemId?: string): Promise<Note[]> => {
    const params = new URLSearchParams();
    if (itemId) params.set('itemId', itemId);
    if (isProjectSpace(spaceId)) params.set('spaceId', spaceId);
    const queryString = params.toString() ? `?${params.toString()}` : '';
    const raw = await libraryClient.get<Note[] | { success?: boolean; data?: Note[]; notes?: Note[] }>(
      `${getNotesUrl(spaceId)}${queryString}`,
    );

    if (Array.isArray(raw)) {
      return raw;
    }
    return (raw && typeof raw === 'object' ? (raw.data || raw.notes) : []) || [];
  },

  get: async (spaceId: string | undefined, id: string): Promise<Note> => {
    const raw = await libraryClient.get<NoteEnvelope>(
      getNotesUrl(spaceId, encodeURIComponent(id)),
    );
    return unwrapNoteResponse(raw);
  },

  create: async (spaceId: string | undefined, dto: CreateNoteDTO): Promise<Note> => {
    const raw = await libraryClient.post<NoteEnvelope>(
      getNotesUrl(spaceId),
      {
        ...dto,
        ...(isProjectSpace(spaceId) ? { spaceId: spaceId } : {}),
      },
    );
    return unwrapNoteResponse(raw);
  },

  update: async (
    spaceId: string | undefined,
    id: string,
    expectedVersion: number | undefined,
    dto: UpdateNoteDTO,
  ): Promise<Note> => {
    const raw = await libraryClient.patch<NoteEnvelope>(
      getNotesUrl(spaceId, encodeURIComponent(id)),
      {
        ...dto,
        expectedVersion,
      },
    );
    return unwrapNoteResponse(raw);
  },

  delete: async (
    spaceId: string | undefined,
    id: string,
    expectedVersion?: number,
  ): Promise<{ deleted: boolean }> => {
    const versionQuery = expectedVersion !== undefined
      ? `?expectedVersion=${encodeURIComponent(String(expectedVersion))}`
      : '';
    const raw = await libraryClient.delete<
      boolean | { deleted?: boolean; data?: { deleted: boolean } }
    >(
      `${getNotesUrl(spaceId, encodeURIComponent(id))}${versionQuery}`,
    );

    if (typeof raw === 'boolean') {
      return { deleted: raw };
    }
    if (raw && typeof raw === 'object' && 'deleted' in raw) {
      return { deleted: Boolean(raw.deleted) };
    }
    return raw?.data || { deleted: false };
  },

  extractFromAnnotations: async (
    spaceId: string | undefined,
    itemId: string,
    options?: ExtractNotesOptions,
  ): Promise<Partial<Note> & { totalExtracted: number; note?: Note; message?: string }> => {
    const endpoint = `${getBasePath(spaceId)}/notes/items/${encodeURIComponent(itemId)}/from-annotations`;
    const raw = await libraryClient.post<NoteEnvelope>(endpoint, options || {});
    const note = unwrapNoteResponse(raw);
    const totalExtracted = getNumberField(raw, 'totalExtracted') ?? (note.id ? 1 : 0);
    const message = getStringField(raw, 'message');
    return {
      ...note,
      totalExtracted,
      note: note.id ? note : undefined,
      message,
    };
  },
};
