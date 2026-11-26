import type { APIRoute } from 'astro';
export const POST: APIRoute = () => new Response('Host POST', { status: 202, headers: { 'X-Host-Method': 'POST' } });
