import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { ChildProcess, execFile, spawn } from 'child_process';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import { createProxyMiddleware } from 'http-proxy-middleware';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify } from 'util';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const FASTAPI_HOST = '127.0.0.1';
const PREFERRED_PORT = Number(process.env.FASTAPI_PORT || 8000);
const FALLBACK_PORT = 8001;

let pythonProcess: ChildProcess | null = null;
let activeFastApiTarget: string | null = null;
let backendInitPromise: Promise<string | null> | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function isSmartTaskBackend(port: number): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 600);
    const res = await fetch(`http://${FASTAPI_HOST}:${port}/api/health`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = (await res.json()) as { service?: string };
    return data?.service === 'smarttask-fastapi';
  } catch {
    return false;
  }
}

async function isAnyPortListening(port: number): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 400);
    await fetch(`http://${FASTAPI_HOST}:${port}/`, { signal: controller.signal });
    clearTimeout(timer);
    return true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : '';
    return !msg.includes('ECONNREFUSED') && !msg.includes('fetch failed');
  }
}

async function resolvePythonUvicorn(backendDir: string): Promise<{ command: string; prefixArgs: string[] }> {
  const venvDir = path.join(backendDir, '.venv');
  const venvPython = path.join(venvDir, 'bin', 'python');
  const venvUvicorn = path.join(venvDir, 'bin', 'uvicorn');

  if (fs.existsSync(venvUvicorn)) {
    return { command: venvUvicorn, prefixArgs: [] };
  }

  // Check if system python3 already has fastapi & uvicorn installed
  try {
    await execFileAsync('python3', ['-c', 'import fastapi, uvicorn'], { cwd: backendDir });
    return { command: 'python3', prefixArgs: ['-m', 'uvicorn'] };
  } catch {
    // Bootstrap isolated virtualenv inside backend/.venv
  }

  console.log('[SmartTask] Bootstrapping Python virtualenv for FastAPI backend...');
  if (!fs.existsSync(venvPython)) {
    try {
      await execFileAsync('python3', ['-m', 'venv', venvDir], { cwd: backendDir });
    } catch {
      await execFileAsync('python3', ['-m', 'venv', '--without-pip', venvDir], { cwd: backendDir });
    }
  }

  const venvPip = path.join(venvDir, 'bin', 'pip');
  if (!fs.existsSync(venvPip)) {
    const getPipRes = await fetch('https://bootstrap.pypa.io/get-pip.py');
    if (!getPipRes.ok) {
      throw new Error(`Failed to download get-pip.py (${getPipRes.status})`);
    }
    const getPipScript = await getPipRes.text();
    const tmpGetPip = path.join('/tmp', `smarttask-get-pip-${process.pid}.py`);
    fs.writeFileSync(tmpGetPip, getPipScript, 'utf8');
    try {
      await execFileAsync(venvPython, [tmpGetPip], { cwd: backendDir });
    } finally {
      try {
        fs.unlinkSync(tmpGetPip);
      } catch {
        // ignore cleanup failure
      }
    }
  }

  const reqFile = path.join(backendDir, 'requirements.txt');
  if (fs.existsSync(reqFile)) {
    console.log('[SmartTask] Installing backend Python dependencies...');
    await execFileAsync(venvPip, ['install', '--no-cache-dir', '-r', reqFile], {
      cwd: backendDir,
      maxBuffer: 10 * 1024 * 1024,
    });
  }

  if (fs.existsSync(venvUvicorn)) {
    return { command: venvUvicorn, prefixArgs: [] };
  }
  return { command: venvPython, prefixArgs: ['-m', 'uvicorn'] };
}

async function ensureFastApiRunning(): Promise<string | null> {
  if (activeFastApiTarget) return activeFastApiTarget;
  if (backendInitPromise) return backendInitPromise;

  backendInitPromise = (async () => {
    try {
      if (await isSmartTaskBackend(PREFERRED_PORT)) {
        const target = `http://${FASTAPI_HOST}:${PREFERRED_PORT}`;
        console.log(`[SmartTask] Detected existing FastAPI backend at ${target}`);
        activeFastApiTarget = target;
        return target;
      }

      let spawnPort = PREFERRED_PORT;
      if (await isAnyPortListening(PREFERRED_PORT)) {
        spawnPort = FALLBACK_PORT;
        if (await isSmartTaskBackend(spawnPort)) {
          const target = `http://${FASTAPI_HOST}:${spawnPort}`;
          console.log(`[SmartTask] Detected existing FastAPI backend at ${target}`);
          activeFastApiTarget = target;
          return target;
        }
      }

      const target = `http://${FASTAPI_HOST}:${spawnPort}`;
      const backendDir = path.resolve(__dirname, 'backend');
      const { command, prefixArgs } = await resolvePythonUvicorn(backendDir);
      const args = [...prefixArgs, 'main:app', '--host', FASTAPI_HOST, '--port', String(spawnPort)];

      console.log(`[SmartTask] Starting FastAPI backend (${command} ${args.join(' ')})...`);
      const child = spawn(command, args, {
        cwd: backendDir,
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1',
        },
        stdio: 'inherit',
      });
      pythonProcess = child;

      child.on('error', (err) => {
        console.error('[SmartTask] FastAPI spawn error:', err);
        if (pythonProcess === child) pythonProcess = null;
        activeFastApiTarget = null;
      });

      child.on('exit', (code) => {
        console.log(`[SmartTask] FastAPI process exited with code ${code}`);
        if (pythonProcess === child) pythonProcess = null;
        activeFastApiTarget = null;
      });

      for (let i = 0; i < 80; i++) {
        if (await isSmartTaskBackend(spawnPort)) {
          console.log(`[SmartTask] FastAPI backend ready at ${target}`);
          activeFastApiTarget = target;
          return target;
        }
        if (pythonProcess !== child) break;
        await new Promise((r) => setTimeout(r, 250));
      }

      console.warn('[SmartTask] FastAPI backend did not respond before timeout.');
      return null;
    } catch (err) {
      console.error('[SmartTask] Failed to initialize FastAPI backend:', err);
      return null;
    } finally {
      backendInitPromise = null;
    }
  })();

  return backendInitPromise;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Kick off FastAPI startup/bootstrap without blocking port 3000 availability
  void ensureFastApiRunning();

  // Wait briefly for FastAPI if a backend request arrives during cold container bootstrap
  app.use(['/api', '/docs', '/redoc', '/openapi.json'], async (_req, res, next) => {
    if (!activeFastApiTarget) {
      const target = await ensureFastApiRunning();
      if (!target) {
        res.status(503).json({
          detail: 'SmartTask backend is starting up. Please retry in a moment.',
        });
        return;
      }
    }
    next();
  });

  // Server-side Gemini AI Assistant chat endpoint (authenticates & persists via FastAPI)
  app.post('/api/assistant/chat', express.json({ limit: '1mb' }), async (req, res) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      res.status(401).json({ detail: 'Authentication required.' });
      return;
    }

    const userMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!userMessage) {
      res.status(400).json({ detail: 'Please enter a message.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        detail:
          'Gemini AI is not configured on the server. Please configure GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const backendTarget = activeFastApiTarget || (await ensureFastApiRunning());
    if (!backendTarget) {
      res.status(503).json({ detail: 'SmartTask backend unavailable.' });
      return;
    }

    try {
      const headers = { Authorization: authHeader, 'Content-Type': 'application/json' };
      const [meRes, tasksRes, eventsRes, alarmsRes, historyRes] = await Promise.all([
        fetch(`${backendTarget}/api/auth/me`, { headers }),
        fetch(`${backendTarget}/api/tasks`, { headers }),
        fetch(`${backendTarget}/api/events`, { headers }),
        fetch(`${backendTarget}/api/alarms`, { headers }),
        fetch(`${backendTarget}/api/assistant/messages`, { headers }),
      ]);

      if (meRes.status === 401 || meRes.status === 403) {
        const errBody = await meRes.json().catch(() => ({ detail: 'Unauthorized' }));
        res.status(meRes.status).json(errBody);
        return;
      }

      const me = (await meRes.json()) as { full_name?: string; timezone?: string };
      const tasks = tasksRes.ok ? ((await tasksRes.json()) as Array<Record<string, unknown>>) : [];
      const events = eventsRes.ok ? ((await eventsRes.json()) as Array<Record<string, unknown>>) : [];
      const alarms = alarmsRes.ok ? ((await alarmsRes.json()) as Array<Record<string, unknown>>) : [];
      const history = historyRes.ok
        ? ((await historyRes.json()) as Array<{ role: string; content: string }>)
        : [];

      const userTimezone =
        (typeof req.body?.timezone === 'string' && req.body.timezone.trim()) ||
        me.timezone ||
        'UTC';

      const taskSnapshot = tasks.slice(0, 15).map((t) => ({
        title: t.title,
        status: t.status,
        priority: t.priority,
        category: t.category,
        due_date: t.due_date,
        is_overdue: t.is_overdue,
      }));
      const eventSnapshot = events.slice(0, 12).map((e) => ({
        title: e.title,
        start_time: e.start_time,
        end_time: e.end_time,
        location: e.location,
        category: e.category,
      }));
      const alarmSnapshot = alarms.slice(0, 10).map((a) => ({
        title: a.title,
        alarm_time: a.alarm_time,
        repeat_rule: a.repeat_rule,
        is_enabled: a.is_enabled,
      }));

      const recentTurns = history.slice(-10).map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

      const nowIso = new Date().toISOString();
      const systemInstruction = [
        `You are SmartTask AI, a warm, helpful personal task, calendar, alarm, and message-drafting assistant for ${me.full_name || 'the user'}.`,
        `Current UTC time: ${nowIso}. User timezone: ${userTimezone}.`,
        'You can:',
        '1. Answer questions using their live tasks, calendar events, and alarms.',
        '2. Draft thoughtful messages, emails, reminders, or replies when asked.',
        '3. Suggest creating a task, calendar event, or day/time alarm whenever the user asks to add, schedule, remind, or set an alarm.',
        'CRITICAL RULE: Never claim a task, event, or alarm is already saved—any proposed item enters SmartTask Pending Confirmation so the user can review and click Confirm first.',
        `Live tasks: ${JSON.stringify(taskSnapshot)}`,
        `Live events: ${JSON.stringify(eventSnapshot)}`,
        `Live alarms: ${JSON.stringify(alarmSnapshot)}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          ...recentTurns,
          { role: 'user', parts: [{ text: userMessage }] },
        ],
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description:
                  'Natural conversational reply to the user (concise, warm, well-formatted).',
              },
              action: {
                type: Type.OBJECT,
                description:
                  'Set kind to "none" for normal Q&A or message replies; set to "task", "event", or "alarm" only when the user wants to create or schedule something.',
                properties: {
                  kind: {
                    type: Type.STRING,
                    enum: ['none', 'task', 'event', 'alarm'],
                  },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  category: { type: Type.STRING },
                  priority: {
                    type: Type.STRING,
                    enum: ['High', 'Medium', 'Low'],
                  },
                  due_date: {
                    type: Type.STRING,
                    description: 'ISO-8601 UTC timestamp for a task due date, if applicable.',
                  },
                  location: { type: Type.STRING },
                  start_time: {
                    type: Type.STRING,
                    description: 'ISO-8601 UTC timestamp for event start.',
                  },
                  end_time: {
                    type: Type.STRING,
                    description: 'ISO-8601 UTC timestamp strictly after start_time.',
                  },
                  alarm_time: {
                    type: Type.STRING,
                    description: 'ISO-8601 UTC timestamp for when the alarm should ring.',
                  },
                  lead_minutes: { type: Type.INTEGER },
                  repeat_rule: {
                    type: Type.STRING,
                    enum: ['once', 'daily', 'weekdays'],
                  },
                  tone: {
                    type: Type.STRING,
                    enum: ['warm_chime', 'gentle_bell', 'soft_pulse'],
                  },
                },
                required: ['kind'],
              },
            },
            required: ['reply', 'action'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      let parsed: {
        reply?: string;
        action?: Record<string, unknown>;
      };
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { reply: rawText || 'I processed your message.', action: { kind: 'none' } };
      }

      const replyText =
        typeof parsed.reply === 'string' && parsed.reply.trim()
          ? parsed.reply.trim()
          : 'I received your message. How else can I help with your schedule?';

      const act = parsed.action;
      let actionProposal: Record<string, unknown> | null = null;
      if (
        act &&
        typeof act.kind === 'string' &&
        (act.kind === 'task' || act.kind === 'event' || act.kind === 'alarm') &&
        typeof act.title === 'string' &&
        act.title.trim()
      ) {
        actionProposal = {
          kind: act.kind,
          title: act.title.trim(),
          description: typeof act.description === 'string' ? act.description : '',
          category: typeof act.category === 'string' && act.category ? act.category : undefined,
          priority:
            act.priority === 'High' || act.priority === 'Medium' || act.priority === 'Low'
              ? act.priority
              : 'Medium',
          due_date: typeof act.due_date === 'string' && act.due_date ? act.due_date : null,
          location: typeof act.location === 'string' ? act.location : '',
          start_time: typeof act.start_time === 'string' && act.start_time ? act.start_time : null,
          end_time: typeof act.end_time === 'string' && act.end_time ? act.end_time : null,
          timezone: userTimezone,
          alarm_time: typeof act.alarm_time === 'string' && act.alarm_time ? act.alarm_time : null,
          lead_minutes: typeof act.lead_minutes === 'number' ? act.lead_minutes : 0,
          repeat_rule:
            act.repeat_rule === 'daily' || act.repeat_rule === 'weekdays'
              ? act.repeat_rule
              : 'once',
          tone:
            act.tone === 'gentle_bell' || act.tone === 'soft_pulse' ? act.tone : 'warm_chime',
        };
      }

      const persistRes = await fetch(`${backendTarget}/api/assistant/messages`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          user_content: userMessage,
          assistant_content: replyText,
          action_proposal: actionProposal,
        }),
      });

      if (!persistRes.ok) {
        const errBody = await persistRes.json().catch(() => ({ detail: 'Failed to save reply.' }));
        res.status(persistRes.status).json(errBody);
        return;
      }

      const saved = await persistRes.json();
      res.status(200).json(saved);
    } catch (err: unknown) {
      console.error('[SmartTask] Gemini assistant chat error:', err);
      const errMsg = err instanceof Error ? err.message : 'AI assistant request failed.';
      if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED')) {
        res.status(400).json({
          detail: 'Invalid Gemini API key. Please check GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (errMsg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          detail: 'Gemini API quota exceeded. Please try again shortly or check Settings > Secrets.',
        });
        return;
      }
      res.status(502).json({ detail: `AI Assistant error: ${errMsg}` });
    }
  });

  const apiProxy = createProxyMiddleware({
    target: `http://${FASTAPI_HOST}:${FALLBACK_PORT}`,
    router: () => activeFastApiTarget || `http://${FASTAPI_HOST}:${FALLBACK_PORT}`,
    changeOrigin: true,
    pathFilter: ['/api', '/docs', '/redoc', '/openapi.json'],
    on: {
      error: (_err, _req, res) => {
        if ('status' in res && typeof res.status === 'function') {
          res.status(502).json({
            detail: 'SmartTask backend proxy unavailable.',
          });
        }
      },
    },
  });

  app.use(apiProxy);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[SmartTask] Server listening on http://0.0.0.0:${PORT}`);
  });

  const cleanup = () => {
    if (pythonProcess) {
      pythonProcess.kill('SIGTERM');
    }
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

startServer().catch((err) => {
  console.error('[SmartTask] Failed to start server:', err);
  process.exit(1);
});
