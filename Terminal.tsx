import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Terminal as TerminalIcon } from 'lucide-react';
import { auth } from '../firebase';
import {
  callRudraChatApi,
  isCopyrightRecitationError,
  RudraApiError,
} from '../utils/api';
import type { SavedProject } from '../types';
import StatusAlert from './StatusAlert';

type LineType = 'input' | 'output' | 'error' | 'accent';

type TerminalLine = {
  id: number;
  type: LineType;
  text: string;
};

type TerminalProps = {
  userName: string;
  userEmail: string | null;
  projects: SavedProject[];
  onOpenProject: (project: SavedProject) => void;
  onAiOutput: (prompt: string, answer: string) => void;
};

const INITIAL_LINES: TerminalLine[] = [
  {
    id: 1,
    type: 'accent',
    text: 'RUDRA AI DEVELOPER Terminal — "help" लिखें या नीचे दिए कमांड चुनें।',
  },
];

const QUICK_HINTS = [
  'help',
  'status',
  'whoami',
  'projects',
  'ai एक आधुनिक calculator HTML में बनाओ',
  'clear',
];

export default function Terminal({
  userName,
  userEmail,
  projects,
  onOpenProject,
  onAiOutput,
}: TerminalProps) {
  const [lines, setLines] = useState<TerminalLine[]>(INITIAL_LINES);
  const [command, setCommand] = useState('');
  const [running, setRunning] = useState(false);
  const [copyrightNotice, setCopyrightNotice] = useState<{
    message: string;
    originalCommand: string;
  } | null>(null);

  const bodyRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [lines]);

  function appendLines(entries: Array<{ type: LineType; text: string }>) {
    setLines((prev) => [
      ...prev,
      ...entries.map((entry, idx) => ({
        id: Date.now() + idx + Math.random(),
        type: entry.type,
        text: entry.text,
      })),
    ]);
  }

  async function runCommand(rawInput: string) {
    const trimmed = rawInput.trim();
    if (!trimmed || running) return;

    setCopyrightNotice(null);
    setCommand('');
    appendLines([{ type: 'input', text: `rudra@dev:~$ ${trimmed}` }]);

    const lower = trimmed.toLowerCase();

    if (lower === 'clear') {
      setLines(INITIAL_LINES);
      return;
    }

    if (lower === 'help') {
      appendLines([
        {
          type: 'output',
          text: [
            'उपलब्ध कमांड:',
            '  help            — सभी कमांड की सूची दिखाएँ',
            '  status          — Express सर्वर (/api/health) और Gemini की स्थिति जाँचें',
            '  whoami          — वर्तमान लॉग-इन Firebase उपयोगकर्ता देखें',
            '  projects        — आपके सेव किए गए Projects देखें',
            '  open <number>   — सूची से किसी Project को खोलें (उदा. open 1)',
            '  ai <निर्देश>    — सीधे Terminal से Gemini AI को निर्देश भेजें',
            '  clear           — Terminal स्क्रीन साफ़ करें',
          ].join('\n'),
        },
      ]);
      return;
    }

    if (lower === 'whoami') {
      const uid = auth.currentUser?.uid || 'not-authenticated';
      appendLines([
        {
          type: 'output',
          text: `User: ${userName}\nEmail: ${userEmail || 'N/A'}\nFirebase UID: ${uid}`,
        },
      ]);
      return;
    }

    if (lower === 'projects') {
      if (projects.length === 0) {
        appendLines([
          { type: 'output', text: 'अभी कोई Project सेव नहीं है।' },
        ]);
      } else {
        const list = projects
          .map((p, i) => `  [${i + 1}] ${p.title} (${p.date})`)
          .join('\n');
        appendLines([
          {
            type: 'output',
            text: `कुल Projects (${projects.length}):\n${list}\nकिसी को खोलने के लिए लिखें: open 1`,
          },
        ]);
      }
      return;
    }

    if (lower.startsWith('open ')) {
      const indexStr = trimmed.slice(5).trim();
      const index = Number.parseInt(indexStr, 10);
      if (Number.isNaN(index) || index < 1 || index > projects.length) {
        appendLines([
          {
            type: 'error',
            text: `अमान्य संख्या। कृपया 1 से ${projects.length || 1} के बीच संख्या लिखें।`,
          },
        ]);
        return;
      }
      const chosen = projects[index - 1];
      onOpenProject(chosen);
      appendLines([
        {
          type: 'accent',
          text: `Project "${chosen.title}" मुख्य Editor और Live Preview में खुल गया।`,
        },
      ]);
      return;
    }

    if (lower === 'status') {
      setRunning(true);
      try {
        const res = await fetch('/api/health');
        const data = await res.json();
        appendLines([
          {
            type: res.ok ? 'accent' : 'error',
            text: `Server: ${data.message || 'Unknown'} | Gemini Key: ${
              data.geminiConfigured ? 'Configured' : 'Missing'
            }`,
          },
        ]);
      } catch (err) {
        appendLines([
          {
            type: 'error',
            text: `Server से संपर्क नहीं हो सका: ${
              err instanceof Error ? err.message : 'Unknown error'
            }`,
          },
        ]);
      } finally {
        setRunning(false);
      }
      return;
    }

    const aiPrompt = lower.startsWith('ai ')
      ? trimmed.slice(3).trim()
      : trimmed;

    if (!aiPrompt) {
      appendLines([
        { type: 'error', text: 'कृपया "ai" के बाद अपना निर्देश लिखें।' },
      ]);
      return;
    }

    if (!auth.currentUser) {
      appendLines([
        { type: 'error', text: 'कृपया पहले Firebase से Login करें।' },
      ]);
      return;
    }

    setRunning(true);
    appendLines([{ type: 'output', text: 'Gemini AI से जवाब लाया जा रहा है...' }]);

    try {
      const answer = await callRudraChatApi({
        message: aiPrompt,
        feature: 'Terminal',
      });
      onAiOutput(aiPrompt, answer);
      appendLines([
        { type: 'output', text: answer },
        {
          type: 'accent',
          text: 'जवाब मुख्य पैनल और My Projects में सेव कर दिया गया।',
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      const hint = err instanceof RudraApiError ? err.hint : undefined;
      const copyrightBlocked = isCopyrightRecitationError(err);

      appendLines([
        {
          type: 'error',
          text: hint ? `त्रुटि: ${msg}\n${hint}` : `त्रुटि: ${msg}`,
        },
      ]);

      if (copyrightBlocked) {
        const preservedCommand = trimmed;
        setCommand(preservedCommand);
        setCopyrightNotice({
          message: hint ? `${msg} ${hint}` : msg,
          originalCommand: preservedCommand,
        });
      }
    } finally {
      setRunning(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runCommand(command);
  }

  return (
    <section
      id="terminal-section"
      className="rounded-2xl border border-slate-800 bg-[#0f1624] p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 mb-4 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <TerminalIcon className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-100">
              Developer Terminal
            </h2>
          </div>
          <p className="mt-1.5 text-sm text-slate-400">
            कमांड लिखें या सीधे Terminal से Gemini AI को निर्देश देकर प्रोजेक्ट खोलें और सेव करें।
          </p>
        </div>
      </div>

      <div className="terminal-panel">
        <div className="terminal-bar">
          <div className="terminal-dots" aria-hidden="true">
            <span className="dot dot-red" />
            <span className="dot dot-yellow" />
            <span className="dot dot-green" />
          </div>
          <span className="terminal-title">rudra-ai-developer — bash</span>
          <span className={`terminal-state ${running ? 'is-running' : ''}`}>
            {running ? 'RUNNING' : 'READY'}
          </span>
        </div>

        <div
          ref={bodyRef}
          className="terminal-body"
          onClick={() => inputRef.current?.focus()}
        >
          {lines.map((line) => (
            <pre key={line.id} className={`terminal-line line-${line.type}`}>
              {line.text}
            </pre>
          ))}

          <form className="terminal-prompt" onSubmit={handleSubmit}>
            <span className="terminal-user">rudra@dev:~$</span>
            <input
              ref={inputRef}
              className="terminal-input"
              type="text"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder={
                running ? 'कमांड चल रही है...' : 'help, status, projects या ai <निर्देश> लिखें...'
              }
              disabled={running}
              aria-label="Terminal Command Input"
            />
          </form>
        </div>

        {copyrightNotice && (
          <StatusAlert
            variant="warning"
            message={copyrightNotice.message}
            action={
              <button
                type="button"
                onClick={() => {
                  setCommand(copyrightNotice.originalCommand);
                  const el = inputRef.current;
                  if (el) {
                    el.focus();
                    const len = copyrightNotice.originalCommand.length;
                    el.setSelectionRange(len, len);
                  }
                }}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 hover:bg-amber-500/30 text-amber-100 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                नए शब्दों में Prompt लिखें
              </button>
            }
            className="mx-3 mt-3"
          />
        )}

        <div className="terminal-hints">
          {QUICK_HINTS.map((hint) => (
            <button
              key={hint}
              type="button"
              className="terminal-hint"
              onClick={() => void runCommand(hint)}
              disabled={running}
            >
              {hint}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
