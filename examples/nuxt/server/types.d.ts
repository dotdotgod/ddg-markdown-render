import 'h3';
declare module 'h3' {
  interface H3EventContext {
    example: { loads: number; html: number; checks: number; hooks: number; user: string | undefined };
  }
}
export {};
