import { z } from 'zod';

/**
 * Zod schema defining a chat message within a group plan or general chat feature.
 */
export const ChatMessageSchema = z.object({
  /** The unique ID of the chat message. */
  id: z.string(),
  /** The ID of the user who sent the message. */
  userId: z.string(),
  /** The name of the user who sent the message. */
  userName: z.string(),
  /** The photo URL of the user who sent the message. */
  userPhotoURL: z.string().nullable(),
  /** The actual text content of the message. */
  text: z.string(),
  /** Timestamp indicating when the message was created. */
  createdAt: z.date(),
});

/**
 * Type definition for a ChatMessage.
 */
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

