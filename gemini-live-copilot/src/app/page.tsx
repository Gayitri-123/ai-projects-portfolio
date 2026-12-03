'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GoogleGenAI, Modality } from '@google/genai';
import {
  Mic,
  MicOff,
  Monitor,
  Camera,
  VideoOff,
  Power,
  Sparkles,
  Brain,
  CheckSquare,
  FileText,
  Code2,
  Timer,
  Send,
  Settings,
  Trash2,
  Copy,
  Check,
  Radio,
  Volume2,
  AlertCircle,
} from 'lucide-react';
import { MicAudioStreamer, PcmAudioPlayer } from '@/lib/audio-engine';
import { COPILOT_TOOL_DECLARATIONS, LiveWidget } from '@/lib/live-tools';

interface TranscriptEntry {
  id: string;
  role: 'user' | 'gemini' | 'system';
  text: string;
  timestamp: string;
}

type VideoMode = 'none' | 'camera' | 'screen';

export default function GeminiLiveCopilotPage() {
  // Connection & Model State
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [useExtendedThinking, setUseExtendedThinking] = useState(false);
  const [interactionStatus, setInteractionStatus] = useState<'IDLE' | 'IN_PROGRESS'>('IDLE');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Audio & Video State
  const [isMuted, setIsMuted] = useState(false);
  const [videoMode, setVideoMode] = useState<VideoMode>('none');
  const [micLevel, setMicLevel] = useState(0);
  const [speakerLevel, setSpeakerLevel] = useState(0);

  // Settings & Text Input
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [textPrompt, setTextPrompt] = useState('');

  // Transcripts & Live Widgets
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([
    {
      id: 'welcome',
      role: 'system',
      text: 'Welcome to Gemini 3.8 Live Multimodal Copilot. Click "Start Live Session" to talk in real time, share your screen or camera, and trigger interactive workspace widgets.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const [widgets, setWidgets] = useState<LiveWidget[]>([
    {
      id: 'demo-checklist',
      type: 'checklist',
      title: 'Quick Start Ideas to Try by Voice',
      createdAt: 'Ready',
      items: [
        { id: '1', text: '"Share my screen and review what I am working on"', done: false },
        { id: '2', text: '"Create an action checklist for launching our AI microservice"', done: false },
        { id: '3', text: '"Display a TypeScript code snippet for WebSocket retry backoff"', done: false },
        { id: '4', text: '"Start a 5-minute focus timer for my code review"', done: false },
      ],
    },
  ]);

  const [copiedWidgetId, setCopiedWidgetId] = useState<string | null>(null);

  // Refs for streaming objects
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sessionRef = useRef<any>(null);
  const micStreamerRef = useRef<MicAudioStreamer | null>(null);
  const audioPlayerRef = useRef<PcmAudioPlayer | null>(null);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const frameIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const visualizerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll transcript
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  // Timer countdown effect for timer widgets
  useEffect(() => {
    const interval = setInterval(() => {
      setWidgets((prev) =>
        prev.map((w) => {
          if (w.type === 'timer' && w.durationSeconds && w.durationSeconds > 0) {
            return { ...w, durationSeconds: w.durationSeconds - 1 };
          }
          return w;
        })
      );
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // Dual Waveform Visualizer Loop (Mic vs Gemini Voice)
  useEffect(() => {
    let animId: number;
    let phase = 0;

    const renderWaveform = () => {
      const canvas = visualizerCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const outLevel = audioPlayerRef.current?.getOutputLevel() || 0;
          setSpeakerLevel(outLevel);

          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          const activeLevel = Math.max(micLevel * 2.4, outLevel * 2.8, isConnected ? 0.04 : 0.01);
          const isGeminiSpeaking = outLevel > 0.02;

          phase += 0.08 + activeLevel * 0.25;

          const bars = 42;
          const barWidth = 4;
          const gap = (w - bars * barWidth) / (bars - 1);

          for (let i = 0; i < bars; i++) {
            const centerDist = Math.abs(i - bars / 2) / (bars / 2);
            const envelope = Math.cos(centerDist * Math.PI * 0.5);
            const wave = Math.sin(i * 0.35 + phase) * 0.5 + 0.5;
            const barHeight = Math.max(
              4,
              Math.min(h - 6, (activeLevel * h * 1.4 * wave + 6) * envelope)
            );

            const x = i * (barWidth + gap);
            const y = (h - barHeight) / 2;

            ctx.fillStyle = isGeminiSpeaking
              ? '#38bdf8' // Cyan when Gemini speaks
              : isConnected
              ? '#a855f7' // Purple when listening to user
              : '#334155'; // Slate when offline

            ctx.beginPath();
            ctx.roundRect(x, y, barWidth, barHeight, 2);
            ctx.fill();
          }
        }
      }
      animId = requestAnimationFrame(renderWaveform);
    };

    animId = requestAnimationFrame(renderWaveform);
    return () => cancelAnimationFrame(animId);
  }, [micLevel, isConnected]);

  const appendTranscript = useCallback((role: 'user' | 'gemini' | 'system', text: string) => {
    const clean = text.trim();
    if (!clean) return;

    setTranscripts((prev) => {
      const last = prev[prev.length - 1];
      // Merge streaming chunks from the same speaker
      if (last && last.role === role && role !== 'system') {
        const updated = [...prev];
        updated[updated.length - 1] = {
          ...last,
          text: `${last.text} ${clean}`.replace(/\s+/g, ' '),
        };
        return updated;
      }
      return [
        ...prev,
        {
          id: `${Date.now()}-${Math.random()}`,
          role,
          text: clean,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ];
    });
  }, []);

  // Handle asynchronous non-blocking tool calls from Gemini Live
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const handleToolCalls = useCallback((functionCalls: any[]) => {
    if (!sessionRef.current) return;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const responses: any[] = [];

    for (const call of functionCalls) {
      const args = call.args || {};
      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

      if (call.name === 'create_sticky_note') {
        const newWidget: LiveWidget = {
          id: `note-${Date.now()}-${Math.random()}`,
          type: 'note',
          title: args.title || 'Copilot Note',
          content: args.content || '',
          createdAt: nowLabel,
        };
        setWidgets((prev) => [newWidget, ...prev]);
        responses.push({
          id: call.id,
          name: call.name,
          response: { status: 'Sticky note created on dashboard' },
        });
      } else if (call.name === 'create_action_checklist') {
        const rawItems: string[] = Array.isArray(args.items) ? args.items : [];
        const newWidget: LiveWidget = {
          id: `list-${Date.now()}-${Math.random()}`,
          type: 'checklist',
          title: args.title || 'Action Checklist',
          items: rawItems.map((item, idx) => ({
            id: `${idx}-${Date.now()}`,
            text: String(item),
            done: false,
          })),
          createdAt: nowLabel,
        };
        setWidgets((prev) => [newWidget, ...prev]);
        responses.push({
          id: call.id,
          name: call.name,
          response: { status: `Created checklist with ${rawItems.length} items` },
        });
      } else if (call.name === 'display_code_snippet') {
        const newWidget: LiveWidget = {
          id: `code-${Date.now()}-${Math.random()}`,
          type: 'code_card',
          title: args.title || 'Code Snippet',
          language: args.language || 'typescript',
          content: args.code || '',
          createdAt: nowLabel,
        };
        setWidgets((prev) => [newWidget, ...prev]);
        responses.push({
          id: call.id,
          name: call.name,
          response: { status: 'Code snippet displayed on user dashboard' },
        });
      } else if (call.name === 'start_focus_timer') {
        const newWidget: LiveWidget = {
          id: `timer-${Date.now()}-${Math.random()}`,
          type: 'timer',
          title: args.label || 'Focus Timer',
          durationSeconds: Number(args.durationSeconds) || 300,
          createdAt: nowLabel,
        };
        setWidgets((prev) => [newWidget, ...prev]);
        responses.push({
          id: call.id,
          name: call.name,
          response: { status: `Started timer for ${args.durationSeconds} seconds` },
        });
      } else {
        responses.push({
          id: call.id,
          name: call.name,
          response: { status: 'Executed' },
        });
      }
    }

    if (responses.length > 0) {
      sessionRef.current.sendToolResponse({
        functionResponses: responses,
      });
    }
  }, []);

  // Stop camera or screen share
  const stopVideoStream = useCallback(() => {
    if (frameIntervalRef.current) {
      clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
    if (videoElementRef.current) {
      videoElementRef.current.srcObject = null;
    }
    setVideoMode('none');
  }, []);

  // Start camera or screen share and stream 1 FPS JPEG frames to Gemini Live
  const startVideoStream = async (mode: 'camera' | 'screen') => {
    stopVideoStream();
    try {
      const stream =
        mode === 'camera'
          ? await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            })
          : await navigator.mediaDevices.getDisplayMedia({
              video: { frameRate: { ideal: 5 } },
            });

      videoStreamRef.current = stream;
      if (videoElementRef.current) {
        videoElementRef.current.srcObject = stream;
        await videoElementRef.current.play().catch(() => {});
      }
      setVideoMode(mode);

      // Handle user clicking browser's "Stop sharing" button
      stream.getVideoTracks()[0].onended = () => {
        stopVideoStream();
      };

      const offscreenCanvas = document.createElement('canvas');
      const ctx = offscreenCanvas.getContext('2d');

      frameIntervalRef.current = setInterval(() => {
        if (!sessionRef.current || !videoElementRef.current || !ctx) return;
        const vid = videoElementRef.current;
        if (vid.videoWidth === 0 || vid.videoHeight === 0) return;

        // Scale down to max 768px width to optimize context & latency
        const scale = Math.min(1, 768 / vid.videoWidth);
        offscreenCanvas.width = Math.round(vid.videoWidth * scale);
        offscreenCanvas.height = Math.round(vid.videoHeight * scale);
        ctx.drawImage(vid, 0, 0, offscreenCanvas.width, offscreenCanvas.height);

        const dataUrl = offscreenCanvas.toDataURL('image/jpeg', 0.72);
        const base64Jpeg = dataUrl.split(',')[1];
        if (base64Jpeg) {
          sessionRef.current.sendRealtimeInput({
            video: { data: base64Jpeg, mimeType: 'image/jpeg' },
          });
        }
      }, 1000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not access video stream';
      setErrorMsg(msg);
    }
  };

  // Disconnect session cleanly
  const disconnectSession = useCallback(() => {
    stopVideoStream();
    if (micStreamerRef.current) {
      micStreamerRef.current.stop();
      micStreamerRef.current = null;
    }
    if (audioPlayerRef.current) {
      audioPlayerRef.current.close();
      audioPlayerRef.current = null;
    }
    if (sessionRef.current) {
      try {
        sessionRef.current.close();
      } catch {}
      sessionRef.current = null;
    }
    setIsConnected(false);
    setIsConnecting(false);
    setMicLevel(0);
    setSpeakerLevel(0);
    setInteractionStatus('IDLE');
  }, [stopVideoStream]);

  // Connect to Gemini 3.8 Live API using ephemeral token
  const connectSession = async () => {
    setErrorMsg(null);
    setIsConnecting(true);

    try {
      // 1. Mint a short-lived ephemeral token from our Next.js backend
      const tokenRes = await fetch('/api/live-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKeyInput.trim() || undefined }),
      });
      const tokenData = await tokenRes.json();

      if (!tokenRes.ok || !tokenData.token) {
        if (tokenData.error === 'MISSING_API_KEY') {
          setShowSettings(true);
        }
        throw new Error(tokenData.message || 'Failed to obtain ephemeral token');
      }

      // 2. Initialize GoogleGenAI with v1beta and the ephemeral token
      const ai = new GoogleGenAI({
        apiKey: tokenData.token,
        httpOptions: { apiVersion: 'v1beta' },
      });

      const selectedModel = useExtendedThinking
        ? 'gemini-3.8-live-extended-thinking'
        : 'gemini-3.8-live';

      audioPlayerRef.current = new PcmAudioPlayer();

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const liveConfig: any = {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: {
          parts: [
            {
              text:
                'You are Aura, a proactive, sharp, real-time Multimodal Desktop & Screen Copilot powered by Gemini 3.8 Live. ' +
                'You can see the user screen or camera when shared, listen and speak naturally with low latency, and proactively trigger dashboard widgets ' +
                '(sticky notes, action checklists, code snippets, and focus timers) using your non-blocking tools whenever helpful.',
            },
          ],
        },
        tools: [{ functionDeclarations: COPILOT_TOOL_DECLARATIONS }],
      };

      if (useExtendedThinking) {
        liveConfig.thinkingConfig = { thinkingLevel: 'low' };
      }

      const session = await ai.live.connect({
        model: selectedModel,
        config: liveConfig,
        callbacks: {
          onopen: () => {
            setIsConnected(true);
            setIsConnecting(false);
            appendTranscript(
              'system',
              `Connected to ${selectedModel}. Speak into your microphone or share your screen!`
            );
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onmessage: (message: any) => {
            if (message.interactionStatus) {
              setInteractionStatus(message.interactionStatus);
            }

            const content = message.serverContent;
            if (content) {
              // 1. Process ALL audio parts
              if (content.modelTurn?.parts) {
                for (const part of content.modelTurn.parts) {
                  if (part.inlineData?.data) {
                    audioPlayerRef.current?.enqueueBase64Pcm(part.inlineData.data);
                  }
                }
              }

              // 2. Process real-time input & output transcriptions
              if (content.inputTranscription?.text) {
                appendTranscript('user', content.inputTranscription.text);
              }
              if (content.outputTranscription?.text) {
                appendTranscript('gemini', content.outputTranscription.text);
              }

              // 3. Handle immediate interruption when user speaks over Gemini
              if (content.interrupted) {
                audioPlayerRef.current?.interrupt();
              }
            }

            // 4. Handle non-blocking asynchronous function calls
            if (message.toolCall?.functionCalls) {
              handleToolCalls(message.toolCall.functionCalls);
            }
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onerror: (err: any) => {
            console.error('Gemini Live Error:', err);
            setErrorMsg(err?.message || 'Live WebSocket connection error occurred.');
          },
          onclose: () => {
            disconnectSession();
          },
        },
      });

      sessionRef.current = session;

      // 3. Start 16kHz microphone capture
      const mic = new MicAudioStreamer();
      micStreamerRef.current = mic;
      await mic.start((base64Pcm, rms) => {
        setMicLevel(rms);
        if (base64Pcm && sessionRef.current) {
          sessionRef.current.sendRealtimeInput({
            audio: { data: base64Pcm, mimeType: 'audio/pcm;rate=16000' },
          });
        }
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to connect to Gemini Live';
      setErrorMsg(msg);
      disconnectSession();
    }
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    micStreamerRef.current?.setMuted(next);
    // Notify Hybrid VAD turn end when user mutes
    if (next && sessionRef.current) {
      sessionRef.current.sendRealtimeInput({ audioStreamEnd: true });
    }
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textPrompt.trim() || !sessionRef.current) return;
    const msg = textPrompt.trim();
    appendTranscript('user', msg);
    sessionRef.current.sendRealtimeInput({ text: msg });
    setTextPrompt('');
  };

  const toggleChecklistItem = (widgetId: string, itemId: string) => {
    setWidgets((prev) =>
      prev.map((w) => {
        if (w.id !== widgetId || !w.items) return w;
        return {
          ...w,
          items: w.items.map((item) =>
            item.id === itemId ? { ...item, done: !item.done } : item
          ),
        };
      })
    );
  };

  const removeWidget = (id: string) => {
    setWidgets((prev) => prev.filter((w) => w.id !== id));
  };

  const copyCode = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedWidgetId(id);
    setTimeout(() => setCopiedWidgetId(null), 1800);
  };

  const formatTimer = (sec = 0) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-purple-500/30">
      {/* Top Command Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md px-6 py-3.5 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-purple-500 via-indigo-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-purple-500/20">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-bold text-lg tracking-tight text-white">
                Aura Live Copilot
              </h1>
              <span className="text-[11px] font-medium uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                {useExtendedThinking ? 'gemini-3.8-live-extended-thinking' : 'gemini-3.8-live'}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Real-Time Voice, Screen & Camera Vision + Non-Blocking Tool Canvas
            </p>
          </div>
        </div>

        {/* Center Status & Model Mode Toggle */}
        <div className="flex items-center gap-3">
          <button
            onClick={() => !isConnected && setUseExtendedThinking(!useExtendedThinking)}
            disabled={isConnected}
            title={
              isConnected
                ? 'Disconnect session to switch thinking model'
                : 'Toggle Extended Thinking background reasoning mode'
            }
            className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
              useExtendedThinking
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
            } ${isConnected ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <Brain className="h-3.5 w-3.5" />
            Extended Thinking: {useExtendedThinking ? 'ON' : 'OFF'}
          </button>

          {isConnected && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-800/90 border border-slate-700 text-xs">
              <span
                className={`h-2 w-2 rounded-full ${
                  interactionStatus === 'IN_PROGRESS'
                    ? 'bg-cyan-400 animate-ping'
                    : 'bg-emerald-400'
                }`}
              />
              <span className="text-slate-300 font-medium">
                {interactionStatus === 'IN_PROGRESS' ? 'Thinking / Speaking' : 'Listening (Idle)'}
              </span>
            </div>
          )}

          <button
            onClick={() => setShowSettings(!showSettings)}
            className="p-2 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700 text-slate-300 transition"
            title="API Key Settings"
          >
            <Settings className="h-4 w-4" />
          </button>

          {!isConnected ? (
            <button
              onClick={connectSession}
              disabled={isConnecting}
              className="flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-gradient-to-r from-purple-600 to-cyan-500 hover:from-purple-500 hover:to-cyan-400 text-white shadow-lg shadow-purple-600/25 transition cursor-pointer disabled:opacity-50"
            >
              <Power className="h-4 w-4" />
              {isConnecting ? 'Connecting...' : 'Start Live Session'}
            </button>
          ) : (
            <button
              onClick={disconnectSession}
              className="flex items-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/25 transition cursor-pointer"
            >
              <Power className="h-4 w-4" />
              End Session
            </button>
          )}
        </div>
      </header>

      {/* Collapsible API Key Bar */}
      {showSettings && (
        <div className="bg-slate-900 border-b border-slate-800 px-6 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-300">
            <span className="font-semibold text-white">Ephemeral Token Auth:</span> Your API key is
            sent once to <code className="text-purple-300">/api/live-token</code> to mint a single-use{' '}
            <code className="text-cyan-300">v1beta</code> ephemeral token. You can also set{' '}
            <code className="text-purple-300">GEMINI_API_KEY</code> in <code className="text-purple-300">.env.local</code>.
          </div>
          <div className="flex items-center gap-2 flex-1 max-w-md">
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder="Paste GEMINI_API_KEY (AIza...)"
              className="w-full px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white focus:outline-none focus:border-purple-500"
            />
            <button
              onClick={() => setShowSettings(false)}
              className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-xs font-medium text-white"
            >
              Save
            </button>
          </div>
        </div>
      )}

      {/* Error Banner */}
      {errorMsg && (
        <div className="mx-6 mt-4 px-4 py-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={() => setErrorMsg(null)}
            className="text-rose-300 hover:text-white underline ml-4"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main 3-Column Bento Grid */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 p-6 max-w-[1600px] w-full mx-auto">
        {/* Left Column: Vision Stage + Audio Waveform Studio (5 cols) */}
        <section className="lg:col-span-5 flex flex-col gap-5">
          {/* Vision Stage Card */}
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800/90 overflow-hidden flex flex-col shadow-xl">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Monitor className="h-4 w-4 text-cyan-400" />
                <h2 className="text-sm font-semibold text-white">Multimodal Vision Feed</h2>
              </div>
              <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-400">
                {videoMode === 'none'
                  ? 'No video active'
                  : videoMode === 'screen'
                  ? 'Streaming Screen (1 FPS)'
                  : 'Streaming Camera (1 FPS)'}
              </span>
            </div>

            <div className="relative aspect-video bg-slate-950 flex items-center justify-center overflow-hidden">
              <video
                ref={videoElementRef}
                muted
                playsInline
                className={`w-full h-full object-contain ${
                  videoMode === 'none' ? 'hidden' : 'block'
                }`}
              />
              {videoMode === 'none' && (
                <div className="text-center p-6 max-w-xs">
                  <div className="mx-auto h-12 w-12 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center mb-3 text-slate-500">
                    <Monitor className="h-6 w-6" />
                  </div>
                  <p className="text-xs text-slate-400 mb-1 font-medium">
                    Share your screen or camera with Aura
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Gemini Live processes video frames alongside your voice so you can point at code, diagrams, or UI bugs.
                  </p>
                </div>
              )}
            </div>

            {/* Vision & Mic Control Strip */}
            <div className="p-3.5 bg-slate-900/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleMute}
                  disabled={!isConnected}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition ${
                    isMuted
                      ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  } disabled:opacity-40`}
                >
                  {isMuted ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-purple-400" />}
                  {isMuted ? 'Mic Muted' : 'Mic Live'}
                </button>

                <button
                  onClick={() =>
                    videoMode === 'screen' ? stopVideoStream() : startVideoStream('screen')
                  }
                  disabled={!isConnected}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition ${
                    videoMode === 'screen'
                      ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  } disabled:opacity-40`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  {videoMode === 'screen' ? 'Stop Screen' : 'Share Screen'}
                </button>

                <button
                  onClick={() =>
                    videoMode === 'camera' ? stopVideoStream() : startVideoStream('camera')
                  }
                  disabled={!isConnected}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition ${
                    videoMode === 'camera'
                      ? 'bg-purple-500/20 border-purple-500/40 text-purple-300'
                      : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                  } disabled:opacity-40`}
                >
                  {videoMode === 'camera' ? (
                    <VideoOff className="h-3.5 w-3.5" />
                  ) : (
                    <Camera className="h-3.5 w-3.5" />
                  )}
                  {videoMode === 'camera' ? 'Stop Cam' : 'Camera'}
                </button>
              </div>
            </div>
          </div>

          {/* Real-Time Acoustic Waveform Visualizer Card */}
          <div className="rounded-2xl bg-slate-900/70 border border-slate-800/90 p-4 flex flex-col gap-3 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-purple-400" />
                <h2 className="text-sm font-semibold text-white">Real-Time Voice Waveform</h2>
              </div>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1 text-purple-300">
                  <span className="h-2 w-2 rounded-full bg-purple-500" /> Mic (16kHz)
                </span>
                <span className="flex items-center gap-1 text-cyan-300">
                  <Volume2 className="h-3 w-3 text-cyan-400" /> Gemini (24kHz)
                </span>
              </div>
            </div>

            <div className="h-24 w-full rounded-xl bg-slate-950 border border-slate-800/80 flex items-center justify-center px-4">
              <canvas
                ref={visualizerCanvasRef}
                width={420}
                height={76}
                className="w-full h-19"
              />
            </div>

            <p className="text-[11px] text-slate-400 leading-relaxed">
              💡 <strong className="text-slate-300">Barge-in ready:</strong> You can interrupt Aura
              mid-sentence at any time—playback queues clear immediately upon detecting your voice.
            </p>
          </div>
        </section>

        {/* Middle Column: Live Streaming Transcript & Multimodal Chat (4 cols) */}
        <section className="lg:col-span-4 rounded-2xl bg-slate-900/70 border border-slate-800/90 flex flex-col h-[calc(100vh-125px)] min-h-[540px] shadow-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-purple-400" />
              <h2 className="text-sm font-semibold text-white">Live Audio & Text Transcript</h2>
            </div>
            <button
              onClick={() =>
                setTranscripts([
                  {
                    id: 'cleared',
                    role: 'system',
                    text: 'Transcript cleared.',
                    timestamp: new Date().toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                  },
                ])
              }
              className="text-[11px] text-slate-400 hover:text-slate-200"
            >
              Clear
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {transcripts.map((entry) => (
              <div
                key={entry.id}
                className={`flex flex-col ${
                  entry.role === 'user'
                    ? 'items-end'
                    : entry.role === 'gemini'
                    ? 'items-start'
                    : 'items-center'
                }`}
              >
                {entry.role === 'system' ? (
                  <div className="px-3 py-2 rounded-xl bg-slate-800/60 border border-slate-700/60 text-[11px] text-slate-300 text-center max-w-sm">
                    {entry.text}
                  </div>
                ) : (
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      entry.role === 'user'
                        ? 'bg-purple-600/90 text-white rounded-br-none'
                        : 'bg-slate-800/90 border border-slate-700/80 text-slate-100 rounded-bl-none'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-1 text-[10px] opacity-70">
                      <span className="font-semibold uppercase tracking-wider">
                        {entry.role === 'user' ? 'You' : 'Aura (Gemini 3.8)'}
                      </span>
                      <span>{entry.timestamp}</span>
                    </div>
                    <p>{entry.text}</p>
                  </div>
                )}
              </div>
            ))}
            <div ref={transcriptEndRef} />
          </div>

          {/* Hybrid Text Input Bar inside Live Session */}
          <form
            onSubmit={handleSendText}
            className="p-3 border-t border-slate-800 bg-slate-900/90 flex items-center gap-2"
          >
            <input
              type="text"
              value={textPrompt}
              onChange={(e) => setTextPrompt(e.target.value)}
              disabled={!isConnected}
              placeholder={
                isConnected
                  ? 'Type a message or ask Aura to create a widget...'
                  : 'Start Live Session to chat or speak...'
              }
              className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!isConnected || !textPrompt.trim()}
              className="p-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white disabled:opacity-40 transition"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </section>

        {/* Right Column: Live Non-Blocking Tool Canvas (3 cols) */}
        <section className="lg:col-span-3 rounded-2xl bg-slate-900/70 border border-slate-800/90 flex flex-col h-[calc(100vh-125px)] min-h-[540px] shadow-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-white">Live Tool Canvas</h2>
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              NON_BLOCKING
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            {widgets.map((widget) => (
              <div
                key={widget.id}
                className="rounded-xl bg-slate-950/90 border border-slate-800 p-3.5 shadow-md hover:border-slate-700 transition"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    {widget.type === 'note' && (
                      <FileText className="h-4 w-4 text-amber-400 shrink-0" />
                    )}
                    {widget.type === 'checklist' && (
                      <CheckSquare className="h-4 w-4 text-emerald-400 shrink-0" />
                    )}
                    {widget.type === 'code_card' && (
                      <Code2 className="h-4 w-4 text-cyan-400 shrink-0" />
                    )}
                    {widget.type === 'timer' && (
                      <Timer className="h-4 w-4 text-purple-400 shrink-0" />
                    )}
                    <h3 className="text-xs font-semibold text-white leading-snug">
                      {widget.title}
                    </h3>
                  </div>
                  <button
                    onClick={() => removeWidget(widget.id)}
                    className="text-slate-500 hover:text-rose-400 transition"
                    title="Remove card"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Sticky Note Widget */}
                {widget.type === 'note' && (
                  <p className="text-xs text-slate-300 whitespace-pre-wrap leading-relaxed">
                    {widget.content}
                  </p>
                )}

                {/* Action Checklist Widget */}
                {widget.type === 'checklist' && widget.items && (
                  <ul className="space-y-1.5 mt-2">
                    {widget.items.map((item) => (
                      <li
                        key={item.id}
                        onClick={() => toggleChecklistItem(widget.id, item.id)}
                        className="flex items-start gap-2 text-xs cursor-pointer group"
                      >
                        <input
                          type="checkbox"
                          checked={item.done}
                          onChange={() => {}}
                          className="mt-0.5 rounded border-slate-700 bg-slate-900 text-purple-500 focus:ring-0 cursor-pointer"
                        />
                        <span
                          className={`leading-snug ${
                            item.done
                              ? 'line-through text-slate-500'
                              : 'text-slate-300 group-hover:text-white'
                          }`}
                        >
                          {item.text}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Code Snippet Card Widget */}
                {widget.type === 'code_card' && (
                  <div className="mt-2">
                    <div className="flex items-center justify-between px-2.5 py-1 rounded-t-lg bg-slate-900 border border-b-0 border-slate-800 text-[10px] text-slate-400">
                      <span>{widget.language}</span>
                      <button
                        onClick={() => copyCode(widget.id, widget.content || '')}
                        className="flex items-center gap-1 text-slate-300 hover:text-white"
                      >
                        {copiedWidgetId === widget.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-2.5 rounded-b-lg bg-slate-900/60 border border-slate-800 text-[11px] text-cyan-200 overflow-x-auto font-mono">
                      <code>{widget.content}</code>
                    </pre>
                  </div>
                )}

                {/* Focus Timer Widget */}
                {widget.type === 'timer' && (
                  <div className="mt-2 flex items-center justify-between bg-slate-900/90 px-3 py-2 rounded-lg border border-slate-800">
                    <span className="text-lg font-mono font-bold text-purple-300">
                      {formatTimer(widget.durationSeconds)}
                    </span>
                    <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-purple-500/20 text-purple-300">
                      {widget.durationSeconds && widget.durationSeconds > 0
                        ? 'Running'
                        : 'Completed'}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
