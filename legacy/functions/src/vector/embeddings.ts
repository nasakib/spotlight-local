import { GoogleGenerativeAI } from "@google/generative-ai";

let genAI: GoogleGenerativeAI | null = null;

export async function generateEmbedding(text: string): Promise<number[]> {
  const openrouterApiKey = process.env.OPENROUTER_API_KEY;
  const geminiApiKey = process.env.GEMINI_API_KEY;
  const isOpenRouter = !!(openrouterApiKey || (geminiApiKey && geminiApiKey.startsWith("sk-or-")));

  if (isOpenRouter) {
    const apiKey = openrouterApiKey || geminiApiKey;
    try {
      const response = await fetch("https://openrouter.ai/api/v1/embeddings", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://github.com/google-gemini/antigravity",
        },
        body: JSON.stringify({
          model: "google/gemini-embedding-2",
          input: text,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`OpenRouter Embeddings Error: ${response.statusText} - ${errorText}`);
      }

      const resData = await response.json();
      if (resData?.data?.[0]?.embedding) {
        const embedding = resData.data[0].embedding;
        // Truncate to 768 dimensions if it returns 3072, due to Matryoshka learning properties.
        if (embedding.length > 768) {
          return embedding.slice(0, 768);
        }
        return embedding;
      }
    } catch (error) {
      console.error("[Embeddings] OpenRouter embedding failed, falling back to Google SDK:", error);
    }
  }

  if (!genAI) {
    const apiKey = geminiApiKey;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not set in Cloud Functions environment');
    }
    genAI = new GoogleGenerativeAI(apiKey);
  }

  // text-embedding-004 returns 768 dimensions
  const model = genAI.getGenerativeModel({ model: "text-embedding-004" });
  
  const result = await model.embedContent(text);
  const embedding = result.embedding.values;
  
  return embedding;
}
