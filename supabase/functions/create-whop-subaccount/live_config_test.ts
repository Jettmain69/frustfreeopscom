Deno.test('live Whop account credentials can retrieve their platform account', async () => {
  const key = Deno.env.get('WHOP_LIVE_ACCOUNT_API_KEY');
  if (!key) throw new Error('Live Whop API key is missing.');
  const response = await fetch('https://api.whop.com/api/v1/accounts/me', { headers: { Authorization: `Bearer ${key}`, 'Api-Version-Date': '2026-11-25' } });
  await response.arrayBuffer();
  if (!response.ok) throw new Error(`Live Whop account access is unavailable (HTTP ${response.status}); check account API key permissions.`);
});
