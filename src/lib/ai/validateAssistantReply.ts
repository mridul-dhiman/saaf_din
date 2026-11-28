import { ActionType, Profile } from '../../types';
import { ALLOWED_ACTION_TYPES } from './validatePlan';
import { containsQuantity } from './containsQuantity';

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface AssistantRecommendedAction {
  type: ActionType;
  title: string;
  start: string;
  end: string;
  memberId: string | null;
}

export interface ValidatedAssistantReply {
  replyText: string;
  recommendedAction?: AssistantRecommendedAction;
}

/**
 * Validates the assistant model response.
 * Enforces:
 * - replyText is verified against the quantity detector, allowing ONLY values passed in from forecast
 * - recommendedAction.type is verified against ALLOWED_ACTION_TYPES
 * - memberId must be an existing member in profile or null
 * - Action title has no quantitative claims
 * Returns null if validation fails.
 */
export function validateAssistantReply(
  input: unknown,
  profile: Profile,
  allowedForecastValues: (number | string)[] = [],
): ValidatedAssistantReply | null {
  if (!input || typeof input !== 'object') {
    return null;
  }
  const data = input as Record<string, unknown>;

  // 1. Reply Text
  if (typeof data.replyText !== 'string' || data.replyText.trim().length === 0) {
    return null;
  }

  const replyText = data.replyText.trim();

  // Quantity check: only allow values explicitly passed in from the forecast
  if (containsQuantity(replyText, allowedForecastValues)) {
    return null;
  }

  // 2. Recommended Action (Optional)
  let recommendedAction: AssistantRecommendedAction | undefined = undefined;

  if (data.recommendedAction && typeof data.recommendedAction === 'object') {
    const rawAct = data.recommendedAction as Record<string, unknown>;
    if (
      typeof rawAct.type === 'string' &&
      (ALLOWED_ACTION_TYPES as string[]).includes(rawAct.type)
    ) {
      const type = rawAct.type as ActionType;

      // Title and times must come from the model. Without them there is no real action
      // (and no real window to compute impact for), so drop the card but keep the reply.
      const title = typeof rawAct.title === 'string' ? rawAct.title.trim() : '';
      if (title && containsQuantity(title)) {
        return null;
      }

      // Member ID
      let memberId: string | null = null;
      const rawMemberId = rawAct.memberId;
      if (rawMemberId && typeof rawMemberId === 'string') {
        const found = profile.members.find((m) => m.id === rawMemberId);
        if (found) {
          memberId = found.id;
        }
      }

      const rawStart = rawAct.start;
      const rawEnd = rawAct.end;
      const start = typeof rawStart === 'string' && TIME_REGEX.test(rawStart) ? rawStart : null;
      const end = typeof rawEnd === 'string' && TIME_REGEX.test(rawEnd) ? rawEnd : null;

      if (title && start && end && end > start) {
        recommendedAction = {
          type,
          title,
          start,
          end,
          memberId,
        };
      }
    }
  }

  return {
    replyText,
    recommendedAction,
  };
}
