import { ChatMessage, ChatSessionRecord } from './ai-types';

export const MAX_CHAT_MESSAGES = 40;
export const MAX_CHAT_CHARS = 80_000;
export const MAX_CONTEXT_MESSAGES = 12;
export const MAX_CONTEXT_CHARS = 24_000;

/**
 * Enforces strict chat length limits: when message count or total character budget
 * is exceeded, truncates the oldest 50% of messages to make space for new queries.
 */
export function enforceChatLengthLimits(session: ChatSessionRecord): ChatSessionRecord {
    let messages = [...session.messages];
    let truncatedCount = session.truncatedCount;

    const totalChars = (list: ChatMessage[]) =>
        list.reduce((sum, m) => sum + m.content.length + (m.reasoning?.length ?? 0), 0);

    while (
        messages.length > 2 &&
        (messages.length > MAX_CHAT_MESSAGES || totalChars(messages) > MAX_CHAT_CHARS)
    ) {
        const dropCount = Math.max(1, Math.floor(messages.length / 2));
        messages = messages.slice(dropCount);
        truncatedCount += dropCount;
    }

    return {
        ...session,
        truncatedCount,
        messages
    };
}

/**
 * Selects a strict, token-efficient tail window of chat history for query context.
 */
export function buildContextHistoryWindow(messages: ChatMessage[]): Array<{ role: 'user' | 'assistant'; content: string }> {
    const recent = messages.slice(-MAX_CONTEXT_MESSAGES);
    const result: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    let chars = 0;

    for (let i = recent.length - 1; i >= 0; i--) {
        const m = recent[i];
        const trimmed = m.content.slice(0, 4000);
        if (chars + trimmed.length > MAX_CONTEXT_CHARS && result.length > 0) {
            break;
        }
        chars += trimmed.length;
        result.unshift({ role: m.role, content: trimmed });
    }

    return result;
}
