import { verifyPaddle } from '@/lib/payments/signatures';
import { envFor, type Mode } from '@/lib/payments/core';
import { paddleEvent } from '@/lib/payments/webhooks';

export const runtime = 'nodejs';

export async function POST(req: Request) {
    const raw = await req.text();
    const header = req.headers.get('paddle-signature');

    const sandboxSecret = envFor(
        'paddle',
        'sandbox',
        'WEBHOOK_SECRET'
    );

    const liveSecret = envFor(
        'paddle',
        'live',
        'WEBHOOK_SECRET'
    );

    const parts = (header ?? '')
        .split(';')
        .map(part => part.trim().split('='));

    const timestamp = parts.find(
        part => part[0] === 'ts'
    )?.[1];

    const validTimestamp =
        Boolean(timestamp) &&
        /^\d+$/.test(timestamp!) &&
        Number.isFinite(Number(timestamp));

    const timestampAge = validTimestamp
        ? Math.round(Date.now() / 1000 - Number(timestamp))
        : null;

    const validSignatureFormat = parts.some(
        ([name, value]) =>
            name === 'h1' &&
            /^[0-9a-f]{64}$/i.test(value ?? '')
    );

    const sandboxVerified = verifyPaddle(
        raw,
        header,
        sandboxSecret
    );

    const liveVerified = verifyPaddle(
        raw,
        header,
        liveSecret
    );

    const mode: Mode | undefined = sandboxVerified
        ? 'sandbox'
        : liveVerified
            ? 'live'
            : undefined;

    if (!mode) {
        console.warn('[Paddle] Webhook rejected', {
            signatureHeaderPresent: Boolean(header),
            validSignatureFormat,
            timestampPresent: Boolean(timestamp),
            timestampAgeSeconds: timestampAge,

            timestampAccepted:
                timestampAge !== null &&
                Math.abs(timestampAge) <= 300,

            sandboxSecretConfigured: Boolean(sandboxSecret),
            sandboxSecretHasWhitespace:
                sandboxSecret !== sandboxSecret.trim(),

            liveSecretConfigured: Boolean(liveSecret),
            liveSecretHasWhitespace:
                liveSecret !== liveSecret.trim(),

            sandboxVerified,
            liveVerified,
            requestBodyBytes: Buffer.byteLength(raw, 'utf8')
        });

        return new Response('Invalid signature', {
            status: 401
        });
    }

    console.info('[Paddle] Webhook authenticated', {
        environment: mode
    });

    try {
        await paddleEvent(JSON.parse(raw), mode);

        return new Response('OK');
    } catch (error) {
        console.error(
            '[Paddle] Webhook processing failed',
            error instanceof Error
                ? error.message
                : 'Unknown error'
        );

        return new Response('Retry required', {
            status: 500
        });
    }
}