import { defineEventHandler } from 'h3';
export default defineEventHandler(event => ({ method: event.method }));
