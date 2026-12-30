import {
  contractGetPath,
  contractPostPath,
  contractPutPath,
  contractPatchPath,
  contractDeletePath,
} from '@/shared/lib/contract-api';
import { UPLOAD_LIMITS } from '@/config/limits';
import {
  ConversationsData,
  ConversationItem,
  ChatMessage,
  FriendItem,
  FriendRequestsData,
  SearchedUser,
  MessageType,
  ChatAttachment,
} from '../types/chat.types';

export const CHAT_UPLOAD_LIMITS = {
  MAX_IMAGE_BYTES: UPLOAD_LIMITS.CHAT_IMAGE_BYTES,
  MAX_FILE_BYTES: UPLOAD_LIMITS.CHAT_FILE_BYTES,
} as const;

export const chatService = {
  // ─── Conversations & Channels ───────────────────────────────────────────────
  async getConversations(spaceId?: string | null): Promise<ConversationsData> {
    return contractGetPath('/api/v1/chat/conversations', {}, {
      params: spaceId ? { spaceId } : undefined,
    });
  },

  async createDirectConversation(targetUserId: string): Promise<ConversationItem> {
    return contractPostPath('/api/v1/chat/conversations/direct', {}, { targetUserId } as never);
  },

  async createGroupConversation(dto: {
    name: string;
    avatar?: string;
    memberIds?: string[];
  }): Promise<ConversationItem> {
    return contractPostPath('/api/v1/chat/conversations/group', {}, dto as never);
  },

  // ─── Messages & Reactions ───────────────────────────────────────────────────
  async getMessages(
    conversationId: string,
    cursor?: string,
    limit = 25,
  ): Promise<{ messages: ChatMessage[]; nextCursor: string | null }> {
    const params = new URLSearchParams();
    if (cursor) params.append('cursor', cursor);
    if (limit) params.append('limit', limit.toString());

    return contractGetPath('/api/v1/chat/conversations/{id}/messages', { id: conversationId }, {
      params: { cursor, limit },
    });
  },

  async sendMessage(
    conversationId: string,
    dto: {
      content: string;
      type?: MessageType;
      attachments?: unknown[];
      replyToId?: string;
    },
  ): Promise<ChatMessage> {
    return contractPostPath('/api/v1/chat/conversations/{id}/messages', { id: conversationId }, dto);
  },

  async markAsRead(conversationId: string): Promise<{ success: boolean; lastReadAt: string }> {
    return contractPostPath('/api/v1/chat/conversations/{id}/read', { id: conversationId }, undefined);
  },

  async addReaction(messageId: string, emoji: string): Promise<unknown> {
    return contractPostPath('/api/v1/chat/messages/{id}/reactions', { id: messageId } as never, { emoji } as never);
  },

  async removeReaction(messageId: string, emoji: string): Promise<unknown> {
    return contractDeletePath('/api/v1/chat/messages/{id}/reactions/{emoji}', { id: messageId, emoji } as never);
  },

  // ─── Attachments & Media (Cloudflare R2 Direct Upload & Scale) ───────────
  async presignAttachment(
    conversationId: string,
    dto: { filename: string; sizeBytes: number; mimeType?: string },
  ): Promise<{
    uploadUrl: string;
    storageKey: string;
    filename: string;
    sizeBytes: number;
    mimeType: string;
    maxSizeBytes: number;
    expiresIn: number;
    type: 'image' | 'file';
  }> {
    return contractPostPath('/api/v1/chat/conversations/{id}/attachments/presign', { id: conversationId }, dto);
  },

  async uploadToPresignedUrl(
    uploadUrl: string,
    file: File | Blob,
    mimeType: string,
    onProgress?: (pct: number) => void,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', uploadUrl, true);
      xhr.setRequestHeader('Content-Type', mimeType || 'application/octet-stream');

      if (onProgress && xhr.upload) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const pct = Math.round((event.loaded / event.total) * 100);
            onProgress(pct);
          }
        };
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve();
        } else {
          reject(new Error(`R2 direct upload failed with status ${xhr.status}`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error during direct R2 upload'));
      xhr.ontimeout = () => reject(new Error('Timeout during direct R2 upload'));

      xhr.send(file);
    });
  },

  async completeAttachment(
    conversationId: string,
    dto: {
      storageKey: string;
      filename: string;
      sizeBytes: number;
      mimeType?: string;
    },
  ): Promise<ChatAttachment> {
    return contractPostPath('/api/v1/chat/conversations/{id}/attachments/complete', { id: conversationId }, dto);
  },

  async uploadAttachmentDirect(
    conversationId: string,
    formData: FormData,
  ): Promise<ChatAttachment> {
    return contractPostPath('/api/v1/chat/conversations/{id}/attachments/upload', { id: conversationId }, formData as never);
  },

  /**
   * Upload chat file orchestrator:
   * 1. Validates file size limits (20MB for images, 50MB for files).
   * 2. Issues presigned upload URL to Cloudflare R2.
   * 3. Streams binary data directly to R2 for scalable performance.
   * 4. Finalizes attachment and returns typed ChatAttachment.
   */
  async uploadChatFile(
    conversationId: string,
    file: File,
    onProgress?: (pct: number) => void,
  ): Promise<ChatAttachment> {
    const isImage =
      file.type.startsWith('image/') ||
      /\.(png|jpe?g|gif|webp|svg|bmp|ico)$/i.test(file.name);
    if (isImage && file.size > CHAT_UPLOAD_LIMITS.MAX_IMAGE_BYTES) {
      throw new Error(`Ảnh "${file.name}" vượt quá dung lượng tối đa 20MB.`);
    }
    if (!isImage && file.size > CHAT_UPLOAD_LIMITS.MAX_FILE_BYTES) {
      throw new Error(`Tệp "${file.name}" vượt quá dung lượng tối đa 50MB.`);
    }

    let presign: {
      uploadUrl: string;
      storageKey: string;
      filename: string;
      sizeBytes: number;
      mimeType: string;
    };
    try {
      presign = await this.presignAttachment(conversationId, {
        filename: file.name,
        sizeBytes: file.size,
        mimeType: file.type || 'application/octet-stream',
      });

      await this.uploadToPresignedUrl(
        presign.uploadUrl,
        file,
        presign.mimeType,
        onProgress,
      );
    } catch {
      // Fallback: direct multipart upload via backend
      const formData = new FormData();
      formData.append('file', file);
      return this.uploadAttachmentDirect(conversationId, formData);
    }

    // Completion is deliberately outside the fallback boundary.  If the
    // object is already in storage, retrying through multipart can create a
    // second attachment and hide the real finalization error.
    return this.completeAttachment(conversationId, {
      storageKey: presign.storageKey,
      filename: presign.filename,
      sizeBytes: presign.sizeBytes,
      mimeType: presign.mimeType,
    });
  },

  // ─── Project Chat Channels ──────────────────────────────────────────────────
  async enableProjectChat(spaceId: string): Promise<ConversationItem> {
    return contractPostPath('/api/v1/spaces/{spaceId}/chat/enable', { spaceId }, undefined);
  },

  async getProjectChannels(spaceId: string): Promise<ConversationItem[]> {
    return contractGetPath('/api/v1/spaces/{spaceId}/channels', { spaceId });
  },

  async createProjectChannel(
    spaceId: string,
    dto: { name: string; topic?: string },
  ): Promise<ConversationItem> {
    return contractPostPath('/api/v1/spaces/{spaceId}/channels', { spaceId }, dto);
  },

  async updateProjectChannel(
    spaceId: string,
    channelId: string,
    dto: { name?: string; topic?: string },
  ): Promise<ConversationItem> {
    return contractPatchPath('/api/v1/spaces/{spaceId}/channels/{channelId}', { spaceId, channelId }, dto);
  },

  async deleteProjectChannel(spaceId: string, channelId: string): Promise<{ success: boolean }> {
    return contractDeletePath('/api/v1/spaces/{spaceId}/channels/{channelId}', { spaceId, channelId });
  },

  // ─── Friends & Relationships ───────────────────────────────────────────────
  async getFriends(): Promise<FriendItem[]> {
    return contractGetPath('/api/v1/chat/friends', {});
  },

  async getFriendRequests(): Promise<FriendRequestsData> {
    return contractGetPath('/api/v1/chat/friends/requests', {});
  },

  async sendFriendRequest(targetUserId: string): Promise<unknown> {
    return contractPostPath('/api/v1/chat/friends/request/{targetUserId}', { targetUserId }, undefined);
  },

  async acceptFriendRequest(requestId: string): Promise<unknown> {
    return contractPutPath('/api/v1/chat/friends/requests/{requestId}/accept', { requestId }, undefined);
  },

  async declineFriendRequest(requestId: string): Promise<unknown> {
    return contractPutPath('/api/v1/chat/friends/requests/{requestId}/decline', { requestId }, undefined);
  },

  async searchUsers(query: string = ''): Promise<SearchedUser[]> {
    const clean = query?.trim() || '';
    return contractGetPath('/api/v1/chat/friends/search', {}, { params: { q: clean || undefined } });
  },
};
