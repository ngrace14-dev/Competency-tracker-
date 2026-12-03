export interface SessionCanaryRecord {
  sessionId: string;
  createdAtMs: number;
  /**
   * Maps questionId -> unique per-session canary marker token
   */
  markersByQuestionId: Record<string, string[]>;
}

const SESSION_CANARY_MAP = new Map<string, SessionCanaryRecord>();

export function registerSessionCanaries(
  sessionId: string,
  markersByQuestionId: Record<string, string[]>
): void {
  SESSION_CANARY_MAP.set(sessionId, {
    sessionId,
    createdAtMs: Date.now(),
    markersByQuestionId,
  });

  // Bound in-memory store to most recent 200 sessions
  if (SESSION_CANARY_MAP.size > 200) {
    const oldestKey = SESSION_CANARY_MAP.keys().next().value;
    if (oldestKey) SESSION_CANARY_MAP.delete(oldestKey);
  }
}

export function getSessionCanaries(sessionId: string): Record<string, string[]> {
  return SESSION_CANARY_MAP.get(sessionId)?.markersByQuestionId || {};
}
