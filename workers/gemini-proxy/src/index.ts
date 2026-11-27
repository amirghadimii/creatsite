export interface Env {
  GEMINI_API_KEY?: string;
  INTERNAL_SECRET?: string;
  GEMINI_MODEL?: string;
}

export type ProxyAction = 'fast' | 'custom' | 'edit-style' | 'edit-structure' | 'enrich';

export interface GenerateRequestBody {
  action: ProxyAction;
  prompt: string;
  systemInstruction?: string;
  currentConfig?: any;
  responseSchema?: any;
  imagePart?: {
    mimeType: string;
    data: string; // Base64
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, X-Internal-Secret',
        },
      });
    }

    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // 1. Validate internal security secret if configured
    const clientSecret = request.headers.get('X-Internal-Secret');
    if (env.INTERNAL_SECRET && clientSecret !== env.INTERNAL_SECRET) {
      return new Response(JSON.stringify({ error: 'Unauthorized: Invalid internal secret' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const apiKey = env.GEMINI_API_KEY;
    if (!apiKey) {
      return new Response(JSON.stringify({ error: 'GEMINI_API_KEY is not configured on worker' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    try {
      const body = (await request.json()) as GenerateRequestBody;
      const { action, prompt, systemInstruction, responseSchema, imagePart } = body;

      if (!action || !prompt) {
        return new Response(JSON.stringify({ error: 'action and prompt are required' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      // 2. Strict mapping of action to thinkingLevel (LOW, MEDIUM, HIGH)
      let thinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH';
      switch (action) {
        case 'fast':
        case 'edit-style':
          thinkingLevel = 'LOW';
          break;
        case 'edit-structure':
          thinkingLevel = 'MEDIUM';
          break;
        case 'custom':
          thinkingLevel = 'HIGH';
          break;
        case 'enrich':
          thinkingLevel = 'MEDIUM';
          break;
        default:
          return new Response(
            JSON.stringify({ error: `Invalid action "${action}". Must be fast, custom, edit-style, edit-structure, or enrich.` }),
            { status: 400, headers: { 'Content-Type': 'application/json' } }
          );
      }

      // 3. Assemble Gemini 3.8 Flash Request Body
      // HARD CONSTRAINT: NEVER send thinking_budget, temperature, top_p, top_k
      // thinkingLevel must be LOW, MEDIUM, or HIGH (never MINIMAL)
      const parts: any[] = [{ text: prompt }];
      if (imagePart) {
        parts.push({
          inlineData: {
            mimeType: imagePart.mimeType,
            data: imagePart.data,
          },
        });
      }

      const geminiRequestBody: any = {
        contents: [
          {
            role: 'user',
            parts,
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          thinkingConfig: {
            thinkingLevel,
          },
        },
      };

      if (responseSchema) {
        geminiRequestBody.generationConfig.responseSchema = responseSchema;
      }

      if (systemInstruction) {
        geminiRequestBody.systemInstruction = {
          parts: [{ text: systemInstruction }],
        };
      }

      const model = env.GEMINI_MODEL || 'gemini-3.8-flash';
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

      const geminiResponse = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(geminiRequestBody),
      });

      if (!geminiResponse.ok) {
        const errText = await geminiResponse.text();
        return new Response(
          JSON.stringify({
            error: 'Gemini API Error',
            status: geminiResponse.status,
            details: errText,
          }),
          { status: geminiResponse.status, headers: { 'Content-Type': 'application/json' } }
        );
      }

      const result = await geminiResponse.json();
      const candidateText = result?.candidates?.[0]?.content?.parts?.[0]?.text;

      let parsedData = null;
      if (candidateText) {
        try {
          parsedData = JSON.parse(candidateText);
        } catch {
          parsedData = candidateText;
        }
      }

      return new Response(
        JSON.stringify({
          success: true,
          action,
          thinkingLevel,
          data: parsedData,
          usageMetadata: result?.usageMetadata,
        }),
        {
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
          },
        }
      );
    } catch (err: any) {
      return new Response(
        JSON.stringify({ error: 'Internal Worker Exception', message: err?.message }),
        { status: 500, headers: { 'Content-Type': 'application/json' } }
      );
    }
  },
};
