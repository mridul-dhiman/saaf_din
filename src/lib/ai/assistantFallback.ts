import type { HourlyForecastPoint, PlannedAction, Profile } from '../../types';
import type { DayWindowsResult } from '../aqi';
import { computeActionImpact, makePm25Lookup, ActionImpactResult } from '../impact';
import type { AssistantRecommendedAction } from './validateAssistantReply';

type Lang = Profile['language'];
type Topic = 'ventilation' | 'mask' | 'commute' | 'general';

/**
 * Wording for the Assistant when Gemini is unavailable. Only numbers taken from the
 * forecast (AQI, window times) are ever inserted; nothing is invented.
 */
const COPY = {
  en: {
    welcome: (place: string) =>
      `Hello! I am your clean air assistant. Based on today's forecast for ${place}, how can I help protect your household?`,
    todayWithAqi: (place: string, aqi: number) =>
      `Today in ${place}, current US AQI is around ${aqi}. `,
    today: (place: string) => `Today in ${place}: `,
    bestWindow: (start: string, end: string) =>
      `The safest ventilation window is between ${start} and ${end}.`,
    keepSealed:
      'Outdoor air quality remains heavily polluted, so it is safer to keep windows sealed.',
    mask: 'Wearing an N95 respirator significantly reduces inhaled particulate exposure during outdoor transit.',
    commute:
      'Switching from solo driving to Metro rail avoids tailpipe emissions and reduces in-cabin particulate exposure.',
    general:
      'I recommend prioritizing indoor air filtration and shifting outdoor exercise away from morning peak traffic.',
    questions: {
      ventilate: 'When is the best window to ventilate today?',
      childMask: (name: string) => `Should ${name} wear an N95 mask to school?`,
      mask: 'When should I wear an N95 mask outdoors?',
      elderlyWalk: (name: string) => `Is it safe for ${name} to walk outside today?`,
      indoors: 'How much exposure do I avoid by staying indoors?',
      metro: 'What is the impact of taking the Metro instead of driving?',
    },
  },
  hi: {
    welcome: (place: string) =>
      `नमस्ते! मैं आपका स्वच्छ वायु सहायक हूँ। ${place} के आज के वायु पूर्वानुमान के आधार पर मैं आपकी कैसे मदद कर सकता हूँ?`,
    todayWithAqi: (place: string, aqi: number) => `आज ${place} में US AQI लगभग ${aqi} है। `,
    today: (place: string) => `आज ${place} में: `,
    bestWindow: (start: string, end: string) =>
      `हवादार करने का सबसे सुरक्षित समय ${start} से ${end} के बीच है।`,
    keepSealed: 'बाहरी हवा अत्यधिक प्रदूषित है, इसलिए खिड़कियाँ बंद रखना सुरक्षित है।',
    mask: 'बाहरी यात्रा के दौरान N95 मास्क पहनने से श्वसन सुरक्षा मिलती है।',
    commute: 'निजी वाहन के बजाय मेट्रो से यात्रा करने से उत्सर्जन कम होता है और स्वच्छ हवा मिलती है।',
    general:
      'घर के अंदर वायु निस्पंदन का उपयोग करने और सुबह के व्यस्त समय में बाहरी व्यायाम से बचने की सलाह दी जाती है।',
    questions: {
      ventilate: 'आज खिड़कियाँ खोलने का सबसे अच्छा समय कब है?',
      childMask: (name: string) => `क्या ${name} को स्कूल के लिए N95 मास्क पहनना चाहिए?`,
      mask: 'मुझे बाहर N95 मास्क कब पहनना चाहिए?',
      elderlyWalk: (name: string) => `क्या आज ${name} के लिए बाहर टहलना सुरक्षित है?`,
      indoors: 'घर के अंदर रहकर कितना प्रदूषण बचाया जा सकता है?',
      metro: 'कार के बजाय मेट्रो लेने का क्या प्रभाव है?',
    },
  },
} satisfies Record<Lang, unknown>;

const TOPIC_KEYWORDS: [Topic, string[]][] = [
  ['ventilation', ['ventilate', 'window', 'खिड़की']],
  ['mask', ['mask', 'मास्क']],
  ['commute', ['metro', 'commute', 'मेट्रो']],
];

export function detectTopic(question: string): Topic {
  const q = question.toLowerCase();
  return TOPIC_KEYWORDS.find(([, words]) => words.some((w) => q.includes(w)))?.[0] ?? 'general';
}

export function welcomeMessage(profile: Profile): string {
  return COPY[profile.language].welcome(profile.location.name);
}

/** Starter questions that name the household's own child or elder when there is one. */
export function suggestedQuestions(profile: Profile): string[] {
  const q = COPY[profile.language].questions;
  const child = profile.members.find((m) => m.ageGroup === 'child');
  const elderly = profile.members.find((m) => m.ageGroup === 'elderly');
  return [
    q.ventilate,
    child ? q.childMask(child.name) : q.mask,
    elderly ? q.elderlyWalk(elderly.name) : q.indoors,
    q.metro,
  ];
}

/** A deterministic, forecast-grounded answer used when Gemini is unavailable. */
export function fallbackReply(
  question: string,
  profile: Profile,
  currentAqi: number | null | undefined,
  windows: DayWindowsResult,
): string {
  const copy = COPY[profile.language];
  const place = profile.location.name;
  const intro = currentAqi != null ? copy.todayWithAqi(place, currentAqi) : copy.today(place);

  switch (detectTopic(question)) {
    case 'ventilation':
      return (
        intro +
        (windows.canVentilateToday && windows.bestWindow
          ? copy.bestWindow(windows.bestWindow.startTime, windows.bestWindow.endTime)
          : copy.keepSealed)
      );
    case 'mask':
      return intro + copy.mask;
    case 'commute':
      return intro + copy.commute;
    default:
      return intro + copy.general;
  }
}

/** A recommended action from the Assistant, with its receipt from the impact model. */
export interface RecommendedActionWithImpact extends AssistantRecommendedAction {
  id: string;
  impact: ActionImpactResult;
}

export function withImpact(
  action: AssistantRecommendedAction,
  id: string,
  profile: Profile,
  points: HourlyForecastPoint[] | null,
): RecommendedActionWithImpact {
  const planned: PlannedAction = { ...action, id, reason: '', params: {} };
  const lookup = points ? makePm25Lookup(points) : () => null;
  return { ...action, id, impact: computeActionImpact(planned, profile, lookup) };
}
