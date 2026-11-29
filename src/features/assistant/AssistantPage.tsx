import React, { useState, useEffect, useRef } from 'react';
import { useProfile } from '../../context/ProfileContext';
import { useLanguage } from '../../i18n';
import { askAssistant } from '../../services/gemini';
import { logger } from '../../services/logger';
import { addCustomPlanAction } from '../../services/customPlan';
import { useForecast } from '../../hooks/useForecast';
import {
  fallbackReply,
  suggestedQuestions as buildSuggestedQuestions,
  welcomeMessage,
  withImpact,
  RecommendedActionWithImpact,
} from '../../lib/ai';

interface RecommendedActionDisplay extends RecommendedActionWithImpact {
  added?: boolean;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  recommendedAction?: RecommendedActionDisplay;
}

const timeNow = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

let messageCounter = 0;
const nextMessageId = () => `msg_${++messageCounter}`;

export const AssistantPage: React.FC = () => {
  const { profile } = useProfile();
  const { language, setLanguage, t } = useLanguage();
  const { forecast, windows: windowsResult } = useForecast(
    profile.location.lat,
    profile.location.lon,
  );
  const [inputQuery, setInputQuery] = useState('');
  const [isSending, setIsSending] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    { id: 'welcome', sender: 'assistant', text: welcomeMessage(profile), timestamp: timeNow() },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  // Profile-grounded starter questions
  const suggestedQuestions = buildSuggestedQuestions(profile);

  const addMessage = (msg: Omit<ChatMessage, 'id' | 'timestamp'>) =>
    setMessages((prev) => [...prev, { ...msg, id: nextMessageId(), timestamp: timeNow() }]);

  const handleSend = async (userText: string) => {
    const question = userText.trim();
    if (!question || isSending) return;

    addMessage({ sender: 'user', text: question });
    setInputQuery('');
    setIsSending(true);

    try {
      const reply = await askAssistant(question, profile, forecast, windowsResult, []);
      if (reply) {
        addMessage({
          sender: 'assistant',
          text: reply.replyText,
          recommendedAction: reply.recommendedAction
            ? withImpact(
                reply.recommendedAction,
                `chat_rec_${Date.now()}`,
                profile,
                forecast?.points ?? null,
              )
            : undefined,
        });
        return;
      }
    } catch (err) {
      logger.warn('Gemini chat error, falling back to deterministic response:', err);
    } finally {
      setIsSending(false);
    }

    // Gemini unavailable: a deterministic answer using only forecast numbers
    addMessage({
      sender: 'assistant',
      text: fallbackReply(question, profile, forecast?.points[0]?.us_aqi, windowsResult),
    });
  };

  const handleAddToPlan = (msgId: string, action: RecommendedActionDisplay) => {
    addCustomPlanAction({
      id: action.id,
      type: action.type,
      title: action.title,
      reason: '',
      params: {},
      start: action.start,
      end: action.end,
      memberId: action.memberId,
      impact: action.impact,
      completed: false,
    });

    // Update message state
    setMessages((prev) =>
      prev.map((msg) => {
        if (msg.id === msgId && msg.recommendedAction) {
          return {
            ...msg,
            recommendedAction: {
              ...msg.recommendedAction,
              added: true,
            },
          };
        }
        return msg;
      }),
    );
  };

  return (
    <div className="flex flex-col gap-space-md w-full max-w-4xl mx-auto h-[calc(100vh-140px)] min-h-[500px]">
      {/* Header */}
      <div className="bg-surface-container-lowest rounded-2xl p-space-md shadow-sm border border-surface-container flex items-center justify-between">
        <div className="flex items-center gap-space-sm">
          <div className="w-10 h-10 rounded-xl bg-primary text-on-primary flex items-center justify-center font-bold">
            <span aria-hidden="true" className="material-symbols-outlined text-[24px]">
              forum
            </span>
          </div>
          <div className="flex flex-col">
            <h1 className="font-headline-sm text-headline-sm text-on-surface font-bold leading-tight">
              {t.assistant.title}
            </h1>
            <span className="font-body-sm text-[12px] text-on-surface-variant">
              {t.assistant.subtitle}
            </span>
          </div>
        </div>

        {/* Right side controls: Location & Language Toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
            className="px-2.5 py-1 rounded-lg border border-surface-container bg-surface-container-low hover:bg-surface-container text-on-surface font-label-sm text-[11px] font-bold transition-colors cursor-pointer"
            title="Toggle Language"
          >
            {language === 'en' ? 'हिन्दी' : 'English'}
          </button>

          <span className="font-label-sm text-[11px] px-2.5 py-1 rounded-full bg-surface-container text-on-surface font-semibold">
            {profile.location.name}
          </span>
        </div>
      </div>

      {/* Suggested Questions Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
        {suggestedQuestions.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => handleSend(q)}
            className="shrink-0 px-3 py-1.5 rounded-full bg-surface-container text-on-surface hover:bg-surface-container-high transition-colors font-label-md text-[12px] font-medium border border-surface-container/60 cursor-pointer"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Message History Area */}
      <div className="flex-1 overflow-y-auto bg-surface-container-lowest rounded-2xl p-space-md shadow-sm border border-surface-container flex flex-col gap-space-md">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col max-w-[85%] sm:max-w-[75%] ${
              msg.sender === 'user' ? 'self-end items-end' : 'self-start items-start'
            }`}
          >
            <div
              className={`p-3.5 rounded-2xl text-[14px] leading-relaxed ${
                msg.sender === 'user'
                  ? 'bg-primary text-on-primary rounded-br-xs font-medium'
                  : 'bg-surface-container-low text-on-surface rounded-bl-xs border border-surface-container'
              }`}
            >
              <p>{msg.text}</p>

              {/* Recommended Action Pill with Real Receipt */}
              {msg.recommendedAction && (
                <div className="mt-2.5 pt-2.5 border-t border-surface-container flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="font-label-sm text-[10px] text-secondary font-bold uppercase tracking-wider">
                      {t.assistant.recommendedRoutineAction}
                    </span>
                    <span className="text-[11px] text-on-surface-variant font-medium">
                      {msg.recommendedAction.start} – {msg.recommendedAction.end}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-semibold text-on-surface text-[13px]">
                      {msg.recommendedAction.title}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {msg.recommendedAction.impact.exposureAvoidedUg !== null && (
                        <span className="px-2 py-0.5 rounded-md bg-primary/10 text-primary font-bold text-[11px]">
                          Avoids {msg.recommendedAction.impact.exposureAvoidedUg} µg PM2.5
                        </span>
                      )}
                      {msg.recommendedAction.impact.co2SavedKg !== null && (
                        <span className="px-2 py-0.5 rounded-md bg-secondary/15 text-secondary font-bold text-[11px]">
                          Saves {msg.recommendedAction.impact.co2SavedKg} kg CO₂
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Add to Plan Button */}
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      disabled={msg.recommendedAction.added}
                      onClick={() => handleAddToPlan(msg.id, msg.recommendedAction!)}
                      className={`px-3 py-1 rounded-lg font-label-sm text-[11px] font-bold flex items-center gap-1 transition-all ${
                        msg.recommendedAction.added
                          ? 'bg-secondary/10 text-secondary cursor-default'
                          : 'bg-primary text-on-primary hover:bg-primary-container cursor-pointer'
                      }`}
                    >
                      <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
                        {msg.recommendedAction.added ? 'check' : 'add'}
                      </span>
                      <span>
                        {msg.recommendedAction.added
                          ? profile.language === 'hi'
                            ? 'दैनिक योजना में जोड़ा गया ✓'
                            : 'Added to plan ✓'
                          : profile.language === 'hi'
                            ? 'मेरी योजना में जोड़ें'
                            : 'Add to my plan'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
            <span className="text-[10px] text-outline mt-1 px-1">{msg.timestamp}</span>
          </div>
        ))}

        {isSending && (
          <div className="self-start flex items-center gap-2 p-3 rounded-2xl bg-surface-container-low border border-surface-container text-on-surface-variant text-[13px]">
            <div className="w-4 h-4 border-2 border-primary/30 border-t-primary rounded-full animate-spin"></div>
            <span>Evaluating atmospheric exposure model…</span>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Box */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend(inputQuery);
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          aria-label={profile.language === 'hi' ? 'सहायक से प्रश्न पूछें' : 'Ask the assistant'}
          value={inputQuery}
          onChange={(e) => setInputQuery(e.target.value)}
          placeholder={
            profile.language === 'hi'
              ? 'आज की वायु गुणवत्ता, आवागमन या परिवार की दिनचर्या के बारे में पूछें…'
              : "Ask a question about today's air quality, commute, or family routines…"
          }
          className="flex-1 px-4 py-3 rounded-2xl bg-surface-container-lowest border border-surface-container text-on-surface font-body-md text-body-md shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
        />

        <button
          type="submit"
          disabled={!inputQuery.trim() || isSending}
          className="px-5 py-3 rounded-2xl bg-primary text-on-primary font-label-md text-label-md font-bold hover:bg-primary-container transition-colors shadow-sm disabled:opacity-50 flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <span>{profile.language === 'hi' ? 'भेजें' : 'Send'}</span>
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]">
            send
          </span>
        </button>
      </form>

      {/* Non-Medical Disclaimer */}
      <div className="flex items-center justify-center gap-1.5 text-outline text-[11px] text-center">
        <span aria-hidden="true" className="material-symbols-outlined text-[14px]">
          info
        </span>
        <span>
          {profile.language === 'hi'
            ? 'साफदिन वायुमंडलीय जोखिम मूल्यांकन प्रदान करता है। व्यक्तिगत चिकित्सीय सलाह के लिए डॉक्टर से परामर्श लें।'
            : 'SaafDin provides atmospheric exposure screening. For personal medical guidance, consult a doctor or healthcare provider.'}
        </span>
      </div>
    </div>
  );
};
