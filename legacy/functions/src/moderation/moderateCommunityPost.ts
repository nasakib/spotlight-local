import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { logger } from 'firebase-functions';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { defineSecret } from 'firebase-functions/params';

import { evaluateTribePostModeration, parseAiModerationResponse } from './shared';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

/**
 * Day 33: Automated Tribe Governance.
 *
 * Fires on every new tribe post stored in `social_posts`.
 * Captures AI confidence on the post, then lets the moderation evaluator
 * combine AI and report signals into a reversible action.
 */
export const moderateTribePost = onDocumentCreated(
  {
    document: 'social_posts/{postId}',
    region: 'us-central1',
    secrets: [GEMINI_API_KEY],
    memory: '256MiB',
    timeoutSeconds: 30,
    retry: false,
  },
  async (event) => {
    const snap = event.data;
    if (!snap) return;

    const db = getFirestore();
    const data = snap.data();
    const tribeId = typeof data.tribeId === 'string' ? data.tribeId : '';
    const content = data.content || data.text || '';
    const postId = event.params.postId;

    if (!tribeId || !content || content.length < 5) return;

    const tribeSnap = await db.collection('tribes').doc(tribeId).get();
    if (!tribeSnap.exists || tribeSnap.data()?.isAiEnabled === false) {
      return;
    }

    try {
      const geminiKey = GEMINI_API_KEY.value();
      const openrouterKey = process.env.OPENROUTER_API_KEY || (geminiKey.startsWith("sk-or-") ? geminiKey : "");
      const isOpenRouter = !!openrouterKey;
      let responseText = "";

      const promptText = `You are a content moderation system for a local tribe discussion board.

Evaluate the following post for safety violations. Return a JSON object with:
- "safe": boolean (true if the post is acceptable)
- "reason": string (brief explanation if flagged)
- "category": string (one of: "spam", "hate_speech", "harassment", "inappropriate", "off_topic", "safe")
- "confidence": number (0 to 1 indicating confidence that the label is correct)

The post should be flagged if it contains:
- Hate speech, slurs, or discriminatory language
- Personal attacks or harassment
- Spam or promotional content
- Explicit or violent content
- Doxxing or sharing private information

POST CONTENT:
"${content.substring(0, 500)}"

Return only the JSON object, no markdown wrapping.`;

      if (isOpenRouter) {
        const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${openrouterKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://github.com/google-gemini/antigravity",
          },
          body: JSON.stringify({
            model: "google/gemini-2.5-pro",
            messages: [{ role: "user", content: promptText }]
          })
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`OpenRouter Moderation API Error: ${response.statusText} - ${errorText}`);
        }

        const resData = await response.json();
        if (resData?.choices?.[0]?.message?.content) {
          responseText = resData.choices[0].message.content;
        } else {
          throw new Error(`Invalid OpenRouter response: ${JSON.stringify(resData)}`);
        }
      } else {
        const genAI = new GoogleGenerativeAI(geminiKey);
        const model = genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });

        const result = await model.generateContent({
          contents: [{
            role: 'user',
            parts: [{ text: promptText }],
          }],
        });

        responseText = result.response.text();
      }

      const moderation = parseAiModerationResponse(responseText);
      if (!moderation) {
        logger.warn('[Moderation] Failed to parse AI response', { responseText });
        return;
      }

      await db.collection('social_posts').doc(postId).set({
        aiModeration: {
          safe: moderation.safe,
          category: moderation.category,
          reason: moderation.reason,
          confidence: moderation.confidence,
          moderatedAt: FieldValue.serverTimestamp(),
        },
      }, { merge: true });

      await evaluateTribePostModeration({
        db,
        tribeId,
        postId,
        postData: {
          ...data,
          aiModeration: {
            safe: moderation.safe,
            category: moderation.category,
            reason: moderation.reason,
            confidence: moderation.confidence,
          },
        },
        triggerSource: 'ai',
        aiSignal: moderation,
      });

      logger.info('[Moderation] Post evaluated', {
        tribeId,
        postId,
        category: moderation.category,
        confidence: moderation.confidence,
      });
    } catch (error) {
      logger.error('[Moderation] Error evaluating post', { error, tribeId, postId });
      // Don't hide posts on error — fail open
    }
  }
);
