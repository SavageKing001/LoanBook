import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return new Response(
      JSON.stringify({ error: 'Method not allowed' }),
      { status: 405, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
    );
  }

  try {
    const { to, borrowerName, amount, dueDate, lenderName } = await req.json();

    if (!to || !borrowerName || !amount) {
      return new Response(
        JSON.stringify({ error: 'Missing required fields: to, borrowerName, amount' }),
        { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    const accountSid = Deno.env.get('TWILIO_ACCOUNT_SID') ?? '';
    const authToken  = Deno.env.get('TWILIO_AUTH_TOKEN')  ?? '';
    const fromNumber = Deno.env.get('TWILIO_FROM_NUMBER') ?? '';

    if (!accountSid || !authToken || !fromNumber) {
      return new Response(
        JSON.stringify({ error: 'Twilio credentials not configured' }),
        { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    const body = `Hi ${borrowerName}, this is a reminder that ${amount} is due on ${dueDate ?? 'your next due date'}. Please contact ${lenderName ?? 'your lender'} for details. - LoanBook`;

    const formData = new URLSearchParams({ To: to, From: fromNumber, Body: body });
    const credentials = btoa(`${accountSid}:${authToken}`);

    const twilioResp = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${credentials}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: formData.toString(),
      },
    );

    const result = await twilioResp.json();

    if (!twilioResp.ok) {
      return new Response(
        JSON.stringify({ error: result.message ?? 'Twilio error' }),
        { status: 502, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
      );
    }

    return new Response(
      JSON.stringify({ success: true, sid: result.sid }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } },
    );
  }
});
