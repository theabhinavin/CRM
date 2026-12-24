import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Send, Volume2, VolumeX, Square, ArrowRight } from 'lucide-react';
import type { ModuleKey } from '../types';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  usedTools?: string[];
  actions?: { navigate?: { module: ModuleKey; entityId?: string; label: string }; mutated?: boolean }[];
  dataSnippet?: { title: string; items: { label: string; value: string }[] };
  error?: boolean;
}

interface SpartanAiProps {
  data: BootstrapPayload;
  ctx: ApiContext;
  compact?: boolean;
  onNavigate: (mod: ModuleKey, entityId?: string) => void;
  onRefresh: () => Promise<void>;
}

const SAMPLE_PROMPTS = [
  'Is mahine kitni sales hui?',
  'Sabse achha lead conversion kisne kiya?',
  'ABC Construction ke saath last time kya baat hui thi?',
  'Kaunsi AMCs expire hone wali hain?',
  'Kitni high-intent leads pending hain?',
];

function sampleAnswer(question: string, data: BootstrapPayload) {
  const month = data.orders.map(o=>o.monthKey).sort().at(-1);
  const total = data.orders.filter(o=>o.monthKey===month).reduce((n,o)=>n+o.totalValueInr,0);
  const top = [...data.agentPerformance].filter(a=>a.totalLeads).sort((a,b)=>b.conversionRatePct-a.conversionRatePct)[0];
  const call = data.calls.filter(c=>/ABC Construction/i.test(c.companyName)).sort((a,b)=>b.dateTime.localeCompare(a.dateTime))[0];
  switch (question) {
    case SAMPLE_PROMPTS[0]: return month ? month+' · Orders worth ₹'+total.toLocaleString('en-IN') : 'No orders in this view.';
    case SAMPLE_PROMPTS[1]: return top ? top.name+' · '+top.conversionRatePct+'% conversion' : 'No agent activity.';
    case SAMPLE_PROMPTS[2]: return call?.aiSummary || 'No matching calls in this view.';
    case SAMPLE_PROMPTS[3]: return data.machines.filter(m=>m.amcStatus==='Expiring Soon').map(m=>m.customerName+' · '+m.serialNumber).join(', ') || 'No upcoming renewals.';
    case SAMPLE_PROMPTS[4]: return data.leads.filter(l=>l.aiScore==='High Intent' && !['Converted','Lost'].includes(l.status)).length+' open high-intent leads.';
  }
}

export const SpartanAiView: React.FC<SpartanAiProps> = ({
  data,
  ctx,
  compact = false,
  onNavigate,
  onRefresh,
}) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Namaste! Main Spartan AI hoon — Your Business. Your Data. Just Ask. Sales, leads, Amit ke follow-ups, ABC Construction ki last call, ya expiring AMCs ke baare mein poochiye.',
    },
  ]);
  const [input, setInput] = useState('');
  const [lang, setLang] = useState<'auto' | 'hinglish' | 'hi' | 'en'>('auto');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recRef = useRef<any>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  function stopSpeaking() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }

  async function speakText(text: string) {
    if (!voiceEnabled) return;
    stopSpeaking();
    setSpeaking(true);
    try {
      const tts = await api.synthesizeVoice(
        { text, language: lang === 'hi' ? 'hi-IN' : 'en-IN' },
        ctx
      );
      const audio = new Audio(`data:${tts.mimeType};base64,${tts.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => setSpeaking(false);
      await audio.play();
    } catch {
      // Fall back gracefully to silent text if TTS playback blocked or unavailable
      setSpeaking(false);
    }
  }

  function startListening() {
    stopSpeaking(); // Barge-in support
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setMessages((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: 'assistant',
          text: 'Voice microphone input requires a Chromium-based browser with Speech Recognition support. You can type your question below.',
          error: true,
        },
      ]);
      return;
    }
    const rec = new SR();
    rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput(transcript);
        void sendMessage(transcript);
      }
    };
    recRef.current = rec;
    rec.start();
  }

  async function sendMessage(textOverride?: string) {
    const query = (textOverride ?? input).trim();
    if (!query || loading) return;
    stopSpeaking();
    setInput('');
    const userMsg: Message = { id: `u-${Date.now()}`, role: 'user', text: query };
    const nextHistory = [...messages, userMsg]
      .filter((m) => !m.error)
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    try {
      const demo = sampleAnswer(query, data);
      if (!data.hasAiProviderKey && demo) {
        setMessages(prev=>[...prev,{id:'demo-'+Date.now(),role:'assistant',text:'Demo · '+demo}]);
        return;
      }
      const res = await api.askAssistant(
        { message: query, history: nextHistory.slice(0, -1), preferredLanguage: lang },
        ctx
      );
      const aiMsg: Message = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        usedTools: res.usedTools,
        actions: res.actions,
        dataSnippet: res.dataSnippet,
      };
      setMessages((prev) => [...prev, aiMsg]);
      if (res.actions?.some((a) => a.mutated)) {
        await onRefresh();
      }
      if (voiceEnabled) {
        void speakText(res.reply);
      }
    } catch (err: any) {
      const fallback = sampleAnswer(query, data);
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: fallback ? 'Live response unavailable · Demo · '+fallback : err.message || 'Spartan AI could not reach the live reasoning service.',
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={`flex flex-col ${compact ? 'h-full' : 'h-[calc(100vh-120px)] min-h-[540px]'} rounded-lg border border-slate-200 bg-white overflow-hidden`}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#0F141C] px-5 py-3.5 text-white">
        <div>
          <div className="font-display text-lg font-semibold tracking-tight leading-none">Spartan AI</div>
          <div className="text-[11px] text-slate-400 mt-1">
            Your Business. Your Data. Just Ask. · Scope: {ctx.role.replace('_', ' ')}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Spartan AI language preference"
            value={lang}
            onChange={(e) => setLang(e.target.value as any)}
            className="h-8 rounded border border-slate-700 bg-slate-800 px-2.5 text-xs text-slate-100"
          >
            <option value="auto">Auto (Hi/En/Hinglish)</option>
            <option value="hinglish">Hinglish</option>
            <option value="hi">Hindi</option>
            <option value="en">English</option>
          </select>
          <button
            type="button"
            onClick={() => {
              if (voiceEnabled) stopSpeaking();
              setVoiceEnabled(!voiceEnabled);
            }}
            aria-label={voiceEnabled ? 'Mute voice replies' : 'Enable voice replies'}
            className="h-8 w-8 rounded border border-slate-700 bg-slate-800 flex items-center justify-center text-slate-200 hover:bg-slate-700"
          >
            {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
          {speaking && (
            <button
              type="button"
              onClick={stopSpeaking}
              aria-label="Stop speaking"
              className="inline-flex h-8 items-center gap-1 rounded bg-[#C8102E] px-2.5 text-[11px] font-medium text-white"
            >
              <Square className="h-3 w-3 fill-white" />
              Stop
            </button>
          )}
        </div>
      </div>

      {/* Message Stream */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F7F8FA]">
        {messages.map((m) => (
          <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
            <div
              className={`max-w-[88%] rounded-lg px-4 py-3 text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-[#C8102E] text-white'
                  : m.error
                  ? 'bg-red-50 border border-red-200 text-red-800'
                  : 'bg-white border border-slate-200 text-slate-800'
              }`}
            >
              <p className="whitespace-pre-wrap">{m.text}</p>

              {m.dataSnippet && (
                <div className="mt-3 pt-3 border-t border-slate-200">
                  <div className="text-[11px] font-semibold text-slate-500 mb-1.5">{m.dataSnippet.title}</div>
                  <div className="grid grid-cols-2 gap-2">
                    {m.dataSnippet.items.map((item, idx) => (
                      <div key={idx} className="rounded bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-xs">
                        <div className="text-slate-500 truncate">{item.label}</div>
                        <div className="font-mono font-semibold text-slate-900 tabular-nums">{item.value}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {m.actions && m.actions.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {m.actions
                    .filter((a) => a.navigate)
                    .map((a, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onNavigate(a.navigate!.module, a.navigate!.entityId)}
                        className="inline-flex h-8 items-center gap-1.5 rounded bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800"
                      >
                        {a.navigate!.label}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ))}
                </div>
              )}

              {m.role === 'assistant' && !m.error && m.usedTools && m.usedTools.length > 0 && (
                <div className="mt-2 text-[10px] font-mono text-slate-400">
                  Live CRM tools: {m.usedTools.join(', ')}
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="text-xs text-slate-500 italic">Querying live Spartan CRM database...</div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick Prompts */}
      <div className="border-t border-slate-200 bg-white px-4 py-2.5 flex items-center gap-2 overflow-x-auto">
        {SAMPLE_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            onClick={() => void sendMessage(prompt)}
            className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:border-[#C8102E] hover:text-[#C8102E] whitespace-nowrap shrink-0 transition-colors"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="border-t border-slate-200 bg-white p-3.5 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={() => {
            if (listening) {
              recRef.current?.stop();
              setListening(false);
            } else {
              startListening();
            }
          }}
          aria-label={listening ? 'Stop voice listening' : 'Speak to Spartan AI'}
          className={`h-10 w-10 rounded-md flex items-center justify-center shrink-0 transition-colors ${
            listening
              ? 'bg-[#C8102E] text-white'
              : 'border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Spartan AI in Hindi, English, or Hinglish..."
          aria-label="Ask Spartan AI"
          className="h-10 flex-1 rounded-md border border-slate-300 px-3.5 text-sm focus:border-[#C8102E] focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send question to Spartan AI"
          className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26] disabled:opacity-50 shrink-0"
        >
          <Send className="h-4 w-4" />
          Ask
        </button>
      </form>
    </div>
  );
};
