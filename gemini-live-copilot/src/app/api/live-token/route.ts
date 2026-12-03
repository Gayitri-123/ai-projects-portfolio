import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const apiKey = body.apiKey || process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          error: 'MISSING_API_KEY',
          message:
            'No GEMINI_API_KEY found on the server. Paste your Gemini API key in the UI settings or add GEMINI_API_KEY to .env.local.',
        },
        { status: 400 }
      );
    }

    const client = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: 'v1beta' },
    });

    const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(Date.now() + 2 * 60 * 1000).toISOString();

    const token = await client.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
      },
    });

    return NextResponse.json({
      token: token.name,
      expireTime,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to create ephemeral token';
    return NextResponse.json({ error: 'TOKEN_CREATION_FAILED', message }, { status: 500 });
  }
}
