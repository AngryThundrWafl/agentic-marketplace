export declare const LOOPBACK_HOSTS: Set<string>;
export declare const RESERVED_ENV_KEYS: Set<string>;

export interface InterpolateEnvResult {
  ok: boolean;
  value: string;
  missing: string[];
}

export function interpolateEnvString(
  template: string,
  env?: Record<string, string | undefined>,
): InterpolateEnvResult;

export function isAllowedMcpUrl(urlStr: string): boolean;

export function findDuplicateHeader(headers: Record<string, unknown>): [string, string] | null;

export function filterTools<T extends string | { name: string }>(
  tools: T[],
  policy?: { enabledTools?: string[]; disabledTools?: string[] },
): T[];

export function resolveServerRegistration(
  serverName: string,
  spec: Record<string, unknown>,
  env?: Record<string, string | undefined>,
): { ok: true; config: Record<string, unknown> } | { ok: false; reason: string };

export function registerDeclaredMcpServers(
  pi: { registerMcpServer: (name: string, config: Record<string, unknown>) => void },
  serversConfig: Record<string, unknown>,
  env?: Record<string, string | undefined>,
): { registered: string[]; skipped: Array<{ name: string; reason: string }> };
