import React, { useMemo, useRef, useState } from 'react';
import { Phone, Play, Pause, Upload, Search, X, FileAudio, CheckCircle2 } from 'lucide-react';
import type { CallRecord, ModuleKey } from '../types';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';
import { formatDuration, formatInr, searchCalls } from '../lib/crmLogic';

interface CallIntelligenceProps {
  data: BootstrapPayload;
  ctx: ApiContext;
  initialFocusId?: string;
  onRefresh: () => Promise<void>;
  onNavigate: (mod: ModuleKey, entityId?: string) => void;
}

export const CallIntelligenceView: React.FC<CallIntelligenceProps> = ({
  data,
  ctx,
  initialFocusId,
  onRefresh,
  onNavigate,
}) => {
  const [viewMode, setViewMode] = useState<'all' | 'agent' | 'lead'>('all');
  const [query, setQuery] = useState('');
  const [scoreFilter, setScoreFilter] = useState('All');
  const [selectedCallId, setSelectedCallId] = useState<string | null>(
    initialFocusId && data.calls.some((c) => c.id === initialFocusId) ? initialFocusId : data.calls[0]?.id ?? null
  );
  const [selectedAgentId, setSelectedAgentId] = useState<string>(data.agentPerformance[0]?.agentId ?? 'emp-amit');
  const [selectedCompany, setSelectedCompany] = useState<string>(data.calls[0]?.companyName ?? '');

  // Playback scrubber state
  const [isPlaying, setIsPlaying] = useState(false);
  const [playTimeSec, setPlayTimeSec] = useState(0);
  const timerRef = useRef<number | null>(null);

  // Dialer & AI Analyze Modal
  const [showDialer, setShowDialer] = useState(false);
  const [dialCompany, setDialCompany] = useState('');
  const [dialContact, setDialContact] = useState('');
  const [dialPhone, setDialPhone] = useState('+91 ');
  const [dialLang, setDialLang] = useState<'Hinglish' | 'Hindi' | 'English'>('Hinglish');
  const [consentChecked, setConsentChecked] = useState(true);
  const [rawTranscript, setRawTranscript] = useState('');
  const [audioFile, setAudioFile] = useState<{ base64: string; mimeType: string; name: string } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [dialErr, setDialErr] = useState('');
  const [dialSuccess, setDialSuccess] = useState('');

  const filteredCalls = useMemo(
    () => searchCalls(data.calls, query, scoreFilter),
    [data.calls, query, scoreFilter]
  );

  const companies = useMemo(() => {
    const names = Array.from(new Set(data.calls.map((c) => c.companyName)));
    return names;
  }, [data.calls]);

  const activeCall: CallRecord | null = selectedCallId
    ? data.calls.find((c) => c.id === selectedCallId) ?? null
    : null;

  function togglePlayback() {
    if (!activeCall) return;
    if (isPlaying) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      setIsPlaying(false);
    } else {
      setIsPlaying(true);
      timerRef.current = window.setInterval(() => {
        setPlayTimeSec((prev) => {
          if (prev + 1 >= Math.max(1, activeCall.durationSec)) {
            if (timerRef.current) window.clearInterval(timerRef.current);
            setIsPlaying(false);
            return 0;
          }
          return prev + 1;
        });
      }, 1000);
    }
  }

  function seekTo(sec: number) {
    setPlayTimeSec(sec);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const base64 = res.split(',')[1] || '';
      setAudioFile({ base64, mimeType: file.type || 'audio/mp3', name: file.name });
    };
    reader.readAsDataURL(file);
  }

  async function handleLogOnly() {
    setDialErr('');
    if (!dialCompany.trim() || !dialPhone.trim()) {
      setDialErr('Company name and phone number are required.');
      return;
    }
    const res = await api.logCall(
      {
        companyName: dialCompany,
        contactName: dialContact,
        phoneNumber: dialPhone,
        language: dialLang,
        consentRecorded: consentChecked,
        durationSec: 120,
        status: 'Connected',
        notes: rawTranscript.slice(0, 240),
      },
      ctx
    );
    await onRefresh();
    setSelectedCallId(res.call.id);
    setShowDialer(false);
  }

  async function handleAiAnalyze(e: React.FormEvent) {
    e.preventDefault();
    setDialErr('');
    setDialSuccess('');
    if (!dialCompany.trim()) {
      setDialErr('Company name is required.');
      return;
    }
    if (!audioFile && !rawTranscript.trim()) {
      setDialErr('Upload a call audio recording or paste a Hindi/English/Hinglish transcript to analyze.');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await api.analyzeCall(
        {
          companyName: dialCompany.trim(),
          contactName: dialContact.trim() || 'Prospect',
          languageHint: dialLang,
          audioBase64: audioFile?.base64,
          mimeType: audioFile?.mimeType,
          rawTranscriptText: rawTranscript.trim() || undefined,
        },
        ctx
      );
      await onRefresh();
      setSelectedCallId(res.call.id);
      setDialSuccess('Call transcribed, scored, and consolidated into AI Call Intelligence.');
      setAudioFile(null);
      setRawTranscript('');
      setTimeout(() => setShowDialer(false), 700);
    } catch (err: any) {
      setDialErr(err.message || 'AI Call analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">AI Call Intelligence</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Recorded VoIP logs, Hindi/English/Hinglish transcripts, traceable fact extraction, and explainable lead scoring.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`rounded px-3 py-1.5 font-medium whitespace-nowrap ${viewMode === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              All Calls
            </button>
            <button
              type="button"
              onClick={() => setViewMode('agent')}
              className={`rounded px-3 py-1.5 font-medium whitespace-nowrap ${viewMode === 'agent' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Agent Wise
            </button>
            <button
              type="button"
              onClick={() => setViewMode('lead')}
              className={`rounded px-3 py-1.5 font-medium whitespace-nowrap ${viewMode === 'lead' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              Lead Wise
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setDialErr('');
              setDialSuccess('');
              setShowDialer(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26] whitespace-nowrap shrink-0"
          >
            <Phone className="h-3.5 w-3.5" />
            Dialer / Analyze Call
          </button>
        </div>
      </div>

      {/* Filters for All Calls */}
      {viewMode === 'all' && (
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search company, summary, or transcript line..."
              aria-label="Search call transcripts"
              className="h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-xs focus:border-[#C8102E] focus:outline-none"
            />
          </div>
          <select
            value={scoreFilter}
            onChange={(e) => setScoreFilter(e.target.value)}
            aria-label="Filter calls by AI classification"
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
          >
            <option value="All">All AI Classifications</option>
            <option value="High Intent">High Intent</option>
            <option value="Medium Intent">Medium Intent</option>
            <option value="Low Intent">Low Intent</option>
            <option value="Dormant">Dormant</option>
          </select>
        </div>
      )}

      {/* Agent Wise View */}
      {viewMode === 'agent' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
            {data.agentPerformance.map((a) => (
              <button
                type="button"
                key={a.agentId}
                onClick={() => setSelectedAgentId(a.agentId)}
                className={`w-full text-left px-4 py-3.5 text-xs transition-colors ${
                  selectedAgentId === a.agentId ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-900'
                }`}
              >
                <div className="flex justify-between font-semibold">
                  <span>{a.name}</span>
                  <span className="font-mono tabular-nums">{a.connectedCalls}/{a.totalCalls} calls</span>
                </div>
                <div className={`text-[11px] mt-1 ${selectedAgentId === a.agentId ? 'text-slate-300' : 'text-slate-500'}`}>
                  {a.convertedLeads} converted · {a.pendingLeads} pending · {a.followUpDisciplinePct}% follow-up discipline
                </div>
              </button>
            ))}
          </div>
          <div className="lg:col-span-2 space-y-4">
            {(() => {
              const ag = data.agentPerformance.find((p) => p.agentId === selectedAgentId);
              const agCalls = data.calls.filter((c) => c.agentId === selectedAgentId);
              if (!ag) return null;
              return (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 bg-white rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs">
                    <div className="p-4">
                      <div className="text-slate-500">Connected Calls</div>
                      <div className="font-mono text-lg font-semibold text-slate-900 mt-0.5 tabular-nums">{ag.connectedCalls}</div>
                    </div>
                    <div className="p-4">
                      <div className="text-slate-500">Unique Customers</div>
                      <div className="font-mono text-lg font-semibold text-slate-900 mt-0.5 tabular-nums">{ag.uniqueCustomers}</div>
                    </div>
                    <div className="p-4">
                      <div className="text-slate-500">Conversion Rate</div>
                      <div className="font-mono text-lg font-semibold text-emerald-700 mt-0.5 tabular-nums">{ag.conversionRatePct}%</div>
                    </div>
                    <div className="p-4">
                      <div className="text-slate-500">Revenue Won</div>
                      <div className="font-mono text-lg font-semibold text-slate-900 mt-0.5 tabular-nums">{formatInr(ag.revenueInr, true)}</div>
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 text-xs">
                    <div className="px-4 py-3 font-semibold text-slate-900 bg-slate-50">
                      Call Recordings & Summaries — {ag.name} ({agCalls.length})
                    </div>
                    {agCalls.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSelectedCallId(c.id);
                          setViewMode('all');
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-slate-50"
                      >
                        <div className="flex justify-between font-medium text-slate-900">
                          <span>{c.companyName} · {c.language}</span>
                          <span className="font-mono text-slate-500">{formatDuration(c.durationSec)} · {c.aiClassification}</span>
                        </div>
                        <p className="text-slate-600 mt-1">{c.aiSummary}</p>
                      </button>
                    ))}
                    {agCalls.length === 0 && <div className="p-5 text-slate-500">No calls logged for this agent yet.</div>}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Lead Wise View */}
      {viewMode === 'lead' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
            {companies.map((comp) => {
              const count = data.calls.filter((c) => c.companyName === comp).length;
              return (
                <button
                  type="button"
                  key={comp}
                  onClick={() => setSelectedCompany(comp)}
                  className={`w-full text-left px-4 py-3 text-xs transition-colors ${
                    selectedCompany === comp ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-900'
                  }`}
                >
                  <div className="font-semibold">{comp}</div>
                  <div className={`text-[11px] mt-0.5 ${selectedCompany === comp ? 'text-slate-300' : 'text-slate-500'}`}>
                    {count} recorded {count === 1 ? 'conversation' : 'conversations'}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="lg:col-span-2 rounded-lg border border-slate-200 bg-white divide-y divide-slate-100 text-xs">
            <div className="px-4 py-3 bg-slate-50 flex items-center justify-between">
              <span className="font-semibold text-slate-900">Consolidated Timeline — {selectedCompany}</span>
              <button
                type="button"
                onClick={() => onNavigate('customers')}
                className="text-[#C8102E] font-medium hover:underline"
              >
                Open Customer 360°
              </button>
            </div>
            {data.calls
              .filter((c) => c.companyName === selectedCompany)
              .map((c) => {
                const ag = data.employees.find((e) => e.id === c.agentId);
                return (
                  <div key={c.id} className="p-4 space-y-2">
                    <div className="flex justify-between font-medium text-slate-900">
                      <span>{ag?.name ?? 'Agent'} → {c.contactName} ({c.language})</span>
                      <span className="font-mono text-slate-500">{c.dateTime.slice(0, 10)} · {formatDuration(c.durationSec)}</span>
                    </div>
                    <p className="text-slate-700">{c.aiSummary}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCallId(c.id);
                        setViewMode('all');
                      }}
                      className="text-[#C8102E] font-medium hover:underline"
                    >
                      Inspect full transcript & timestamps
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* All Calls Split View + Transcript Inspector */}
      {viewMode === 'all' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* List */}
          <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white overflow-hidden divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
            {filteredCalls.map((call) => {
              const ag = data.employees.find((e) => e.id === call.agentId);
              const active = call.id === selectedCallId;
              return (
                <button
                  key={call.id}
                  type="button"
                  onClick={() => {
                    if (timerRef.current) window.clearInterval(timerRef.current);
                    setIsPlaying(false);
                    setPlayTimeSec(0);
                    setSelectedCallId(call.id);
                  }}
                  className={`w-full text-left p-4 transition-colors ${active ? 'bg-slate-900 text-white' : 'hover:bg-slate-50 text-slate-900'}`}
                >
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <div className="font-semibold truncate">{call.companyName}</div>
                    <span className={`font-mono text-[11px] shrink-0 tabular-nums ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                      {formatDuration(call.durationSec)}
                    </span>
                  </div>
                  <div className={`text-[11px] mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                    {call.contactName} · Agent: {ag?.name ?? '—'} · {call.language}
                  </div>
                  <div className="flex items-center justify-between mt-2 text-[11px]">
                    <span className={`font-medium ${active ? 'text-amber-300' : call.aiClassification === 'High Intent' ? 'text-emerald-700' : 'text-slate-600'}`}>
                      {call.aiClassification}
                    </span>
                    <span className={`font-mono ${active ? 'text-slate-400' : 'text-slate-400'}`}>
                      {call.dateTime.slice(0, 10)}
                    </span>
                  </div>
                </button>
              );
            })}
            {filteredCalls.length === 0 && (
              <div className="p-8 text-center text-xs text-slate-500">No calls match your search filter.</div>
            )}
          </div>

          {/* Inspector */}
          <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white overflow-hidden">
            {activeCall ? (
              <div className="divide-y divide-slate-200">
                <div className="p-5 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-slate-500">
                      {activeCall.direction} · {activeCall.language} · {activeCall.recordingLabel}
                    </div>
                    <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
                      {activeCall.companyName} — {activeCall.contactName}
                    </h2>
                    <div className="text-xs text-slate-500 font-mono mt-0.5">{activeCall.phoneNumber}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-slate-500">AI Lead Classification</div>
                    <div className="text-sm font-semibold text-emerald-700">{activeCall.aiClassification}</div>
                  </div>
                </div>

                {/* Audio Scrubber Timeline */}
                <div className="px-5 py-3.5 bg-slate-50 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={togglePlayback}
                    aria-label={isPlaying ? 'Pause playback timeline' : 'Play transcript timeline'}
                    className="h-9 w-9 rounded-full bg-[#C8102E] text-white flex items-center justify-center hover:bg-[#A60D26] shrink-0"
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                  </button>
                  <div className="flex-1">
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, activeCall.durationSec)}
                      value={playTimeSec}
                      onChange={(e) => seekTo(Number(e.target.value))}
                      aria-label="Call playback timeline scrubber"
                      className="w-full accent-[#C8102E]"
                    />
                    <div className="flex justify-between font-mono text-[10px] text-slate-500 tabular-nums">
                      <span>{formatDuration(playTimeSec)}</span>
                      <span>{formatDuration(activeCall.durationSec)}</span>
                    </div>
                  </div>
                </div>

                {/* AI Summary & Extracted Facts */}
                <div className="p-5 space-y-4 text-xs">
                  <div>
                    <h3 className="font-semibold text-slate-900 mb-1">AI Call Summary</h3>
                    <p className="text-slate-700 leading-relaxed">{activeCall.aiSummary}</p>
                  </div>

                  {activeCall.extractedFacts.length > 0 && (
                    <div>
                      <h3 className="font-semibold text-slate-900 mb-2">Traceable Extracted Customer Facts</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {activeCall.extractedFacts.map((f, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => seekTo(f.timestampSec)}
                            className="text-left rounded border border-slate-200 bg-slate-50 p-2.5 hover:border-[#C8102E] transition-colors"
                          >
                            <div className="flex justify-between text-[11px] text-slate-500">
                              <span>{f.field}</span>
                              <span className="font-mono text-[#C8102E]">{formatDuration(f.timestampSec)}</span>
                            </div>
                            <div className="font-semibold text-slate-900 mt-0.5">{f.value}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeCall.nextActions.length > 0 && (
                    <div>
                      <h3 className="font-semibold text-slate-900 mb-1.5">Suggested Next Actions</h3>
                      <ul className="space-y-1 text-slate-700">
                        {activeCall.nextActions.map((act, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0 mt-0.5" />
                            <span>{act}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Speaker-Diarized Transcript */}
                <div className="p-5 space-y-2.5 text-xs">
                  <h3 className="font-semibold text-slate-900 mb-2">Speaker-Identified Transcript (click any line to seek)</h3>
                  {activeCall.transcript.length === 0 ? (
                    <p className="text-slate-500">No transcript available for this call record.</p>
                  ) : (
                    activeCall.transcript.map((seg) => {
                      const isCurrent = playTimeSec >= seg.startSec && playTimeSec <= seg.endSec;
                      return (
                        <button
                          key={seg.id}
                          type="button"
                          onClick={() => seekTo(seg.startSec)}
                          className={`w-full text-left rounded-md px-3 py-2.5 transition-colors border ${
                            isCurrent
                              ? 'border-[#C8102E] bg-[#C8102E]/5'
                              : 'border-transparent hover:bg-slate-50'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] mb-0.5">
                            <span className={`font-semibold ${seg.speaker === 'Agent' ? 'text-slate-900' : 'text-[#C8102E]'}`}>
                              {seg.speakerName} ({seg.speaker})
                            </span>
                            <span className="font-mono text-slate-400 tabular-nums">{formatDuration(seg.startSec)}</span>
                          </div>
                          <p className="text-slate-700 leading-relaxed">{seg.text}</p>
                        </button>
                      );
                    })
                  )}
                </div>

                {(activeCall.communicationQualityNotes || activeCall.productKnowledgeNote) && (
                  <div className="p-4 bg-slate-50 grid grid-cols-1 sm:grid-cols-2 gap-4 text-[11px]">
                    <div>
                      <div className="font-semibold text-slate-800">Communication Quality</div>
                      <p className="text-slate-600 mt-0.5">{activeCall.communicationQualityNotes}</p>
                    </div>
                    <div>
                      <div className="font-semibold text-slate-800">Product Knowledge Assessment</div>
                      <p className="text-slate-600 mt-0.5">{activeCall.productKnowledgeNote}</p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-12 text-center text-sm text-slate-500">Select a call record to inspect transcript and AI intelligence.</div>
            )}
          </div>
        </div>
      )}

      {/* Dialer / Upload Audio & AI Analysis Modal */}
      {showDialer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleAiAnalyze} className="w-full max-w-xl rounded-lg bg-white border border-slate-200 shadow-xl flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">Integrated Dialer & AI Call Analyzer</h2>
              <button type="button" onClick={() => setShowDialer(false)} className="text-slate-400 hover:text-slate-700"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
              {dialErr && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-red-700 font-medium">{dialErr}</div>}
              {dialSuccess && <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800 font-medium">{dialSuccess}</div>}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Company Name *</label>
                  <input value={dialCompany} onChange={(e) => setDialCompany(e.target.value)} placeholder="e.g. L&T Metro Corridor" className="h-9 w-full rounded-md border border-slate-300 px-3" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Contact Person</label>
                  <input value={dialContact} onChange={(e) => setDialContact(e.target.value)} placeholder="e.g. Vinay Deshpande" className="h-9 w-full rounded-md border border-slate-300 px-3" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Phone Number</label>
                  <input value={dialPhone} onChange={(e) => setDialPhone(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Call Language</label>
                  <select value={dialLang} onChange={(e) => setDialLang(e.target.value as any)} className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5">
                    <option value="Hinglish">Hinglish</option>
                    <option value="Hindi">Hindi</option>
                    <option value="English">English</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-slate-700">
                <input type="checkbox" checked={consentChecked} onChange={(e) => setConsentChecked(e.target.checked)} />
                Recording consent confirmed with customer before analysis
              </label>

              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
                <FileAudio className="h-6 w-6 text-slate-400 mx-auto mb-1.5" />
                <div className="font-medium text-slate-700">Upload Call Recording Audio (MP3 / WAV / WebM)</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Audio is transcribed and analyzed securely by the CRM</div>
                <label className="inline-flex h-8 mt-2.5 cursor-pointer items-center gap-1.5 rounded border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-100">
                  <Upload className="h-3.5 w-3.5" />
                  {audioFile ? audioFile.name : 'Choose Audio File'}
                  <input type="file" accept="audio/*" onChange={handleFileChange} className="hidden" />
                </label>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Or Paste Call Transcript (Hindi / English / Hinglish)</label>
                <textarea
                  rows={4}
                  value={rawTranscript}
                  onChange={(e) => setRawTranscript(e.target.value)}
                  placeholder="Agent: Namaste sir, Spartan India se... Customer: Humein 2 SBM 42 bar bending machines chahiye..."
                  className="w-full rounded-md border border-slate-300 p-2.5"
                />
              </div>
            </div>
            {rawTranscript.trim() && <details className="px-5 py-2 text-xs bg-blue-50">
              <summary className="cursor-pointer font-semibold text-blue-900">Quick transcript review · keyword demo</summary>
              <p className="mt-2">Models · {[...new Set(data.products.filter(p=>rawTranscript.toLowerCase().includes(p.model.toLowerCase())).map(p=>p.model))].join(', ') || 'Confirm model with customer'}</p>
              <p>Suggested next step · {/quote|quotation|price|rate/i.test(rawTranscript) ? 'Prepare a quotation' : 'Schedule a requirements call'}</p>
            </details>}
            <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={handleLogOnly}
                className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                Log Call Only
              </button>
              <button
                type="submit"
                disabled={analyzing}
                className="h-9 rounded-md bg-[#C8102E] px-5 text-xs font-semibold text-white hover:bg-[#A60D26] disabled:opacity-60"
              >
                {analyzing ? 'Transcribing & Analyzing...' : 'Analyze with AI'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
