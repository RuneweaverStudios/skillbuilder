import { useState, useEffect, useRef, useCallback } from 'react';
import { fetchChatConfig, createSkill } from '../api';

function uuid() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16)
  );
}

function shortId() {
  return Math.random().toString(36).slice(2, 12);
}

export default function Chat({ onSaveAsSkill }) {
  const [chatConfig, setChatConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState('disconnected'); // disconnected | connecting | connected | error
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [currentReplyId, setCurrentReplyId] = useState(null);
  const wsRef = useRef(null);
  const connectReqIdRef = useRef(null);
  const agentReqIdRef = useRef(null);
  const messagesEndRef = useRef(null);
  const pendingChallengeRef = useRef(null);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  useEffect(() => {
    let cancelled = false;
    fetchChatConfig()
      .then((c) => { if (!cancelled) setChatConfig(c); })
      .catch((err) => { if (!cancelled) setError(err.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const connect = useCallback(() => {
    if (!chatConfig?.gatewayWsUrl) return;
    setError(null);
    setStatus('connecting');
    const url = chatConfig.gatewayToken
      ? `${chatConfig.gatewayWsUrl}?token=${encodeURIComponent(chatConfig.gatewayToken)}`
      : chatConfig.gatewayWsUrl;
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      const id = uuid();
      connectReqIdRef.current = id;
      const deviceId = 'openclaw-manager-' + shortId();
      ws.send(JSON.stringify({
        type: 'req',
        id,
        method: 'connect',
        params: {
          minProtocol: 3,
          maxProtocol: 3,
          client: { id: 'openclaw-manager', version: '0.1.0', platform: 'web', mode: 'operator' },
          role: 'operator',
          scopes: ['operator.read', 'operator.write'],
          caps: [],
          commands: [],
          permissions: {},
          auth: chatConfig.gatewayToken ? { token: chatConfig.gatewayToken } : {},
          locale: 'en-US',
          userAgent: 'openclaw-manager/0.1.0',
          device: { id: deviceId },
        },
      }));
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'event') {
          if (msg.event === 'connect.challenge') {
            pendingChallengeRef.current = msg.payload;
            setStatus('error');
            setError('Gateway requires device pairing. Use OpenClaw Control UI or CLI to connect from this machine first.');
            return;
          }
          if (msg.event === 'agent' || msg.event === 'agent.stream') {
            const payload = msg.payload || {};
            const runId = payload.runId;
            const delta = payload.delta ?? payload.text ?? payload.content ?? '';
            if (typeof delta === 'string' && delta && currentReplyId) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === currentReplyId ? { ...m, content: (m.content || '') + delta } : m
                )
              );
            }
            return;
          }
        }
        if (msg.type === 'res') {
          if (msg.id === connectReqIdRef.current) {
            connectReqIdRef.current = null;
            if (msg.ok) {
              setStatus('connected');
            } else {
              setStatus('error');
              setError(msg.error?.message || msg.error || 'Connect failed');
            }
            return;
          }
          if (msg.id === agentReqIdRef.current) {
            agentReqIdRef.current = null;
            setSending(false);
            if (!msg.ok) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === currentReplyId ? { ...m, content: (m.content || '') + '\n[Error: ' + (msg.error?.message || msg.error) + ']' } : m
                )
              );
            }
            setCurrentReplyId(null);
            return;
          }
        }
      } catch (_) {}
    };

    ws.onclose = () => {
      wsRef.current = null;
      setStatus('disconnected');
    };

    ws.onerror = () => {
      setStatus('error');
      setError('WebSocket error. Is the OpenClaw Gateway running (e.g. openclaw gateway)?');
    };
  }, [chatConfig, status]);

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setStatus('disconnected');
  }, []);

  const sendMessage = useCallback(() => {
    const text = input.trim();
    if (!text || sending || status !== 'connected') return;
    setInput('');
    const userMsg = { id: uuid(), role: 'user', content: text };
    const replyId = uuid();
    setMessages((prev) => [...prev, userMsg, { id: replyId, role: 'assistant', content: '' }]);
    setCurrentReplyId(replyId);
    setSending(true);
    const reqId = uuid();
    agentReqIdRef.current = reqId;
    try {
      wsRef.current?.send(JSON.stringify({
        type: 'req',
        id: reqId,
        method: 'agent',
        params: {
          message: text,
          idempotencyKey: uuid(),
          sessionKey: 'main',
        },
      }));
    } catch (err) {
      setSending(false);
      setCurrentReplyId(null);
      setMessages((prev) => prev.map((m) => (m.id === replyId ? { ...m, content: 'Failed to send: ' + err.message } : m)));
    }
  }, [input, sending, status]);

  const handleSaveAsSkill = useCallback(
    async (content, description) => {
      if (!content?.trim()) return;
      const name = (description || content.slice(0, 50)).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 64) || 'new-skill';
      if (onSaveAsSkill) {
        onSaveAsSkill({ body: content.trim(), description: description || content.slice(0, 120).trim() });
        return;
      }
      try {
        await createSkill({ name, description: description || content.slice(0, 120), body: content });
      } catch (err) {
        console.error(err);
      }
    },
    [onSaveAsSkill]
  );

  if (loading) return <div className="p-6 text-gray-400">Loading chat config…</div>;

  if (!chatConfig) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <p className="text-gray-400">Could not load Gateway config. Set up OpenClaw (openclaw.json with gateway.port and gateway.auth.token).</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] max-w-4xl mx-auto p-4">
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-xl font-semibold">Chat</h1>
        <div className="flex items-center gap-2">
          {status === 'disconnected' && (
            <button
              type="button"
              onClick={connect}
              className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-sm hover:bg-indigo-700"
            >
              Connect to Gateway
            </button>
          )}
          {(status === 'connected' || status === 'connecting') && (
            <button
              type="button"
              onClick={disconnect}
              className="px-3 py-1.5 rounded-lg border border-gray-600 text-sm hover:bg-gray-700"
            >
              {status === 'connecting' ? 'Connecting…' : 'Disconnect'}
            </button>
          )}
          <span className={`text-xs ${status === 'connected' ? 'text-green-400' : status === 'error' ? 'text-red-400' : 'text-gray-500'}`}>
            {status}
          </span>
        </div>
      </div>

      {error && (
        <div className="mb-3 p-3 rounded-lg bg-red-900/30 text-red-200 text-sm">
          {error}
        </div>
      )}

      <p className="text-gray-400 text-sm mb-3">
        Chat with your OpenClaw agent. Ask it to help you build skills in natural language, then use “Save as skill” on a reply to add it to the manager.
      </p>

      <div className="flex-1 min-h-0 rounded-lg border border-gray-700 bg-gray-900/50 flex flex-col overflow-hidden">
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
            <div className="text-gray-500 text-sm text-center py-8">
              {status === 'connected'
                ? 'Send a message to start. Try: "Create a skill that helps me run calendar commands" or "Write a skill for API documentation."'
                : 'Connect to the OpenClaw Gateway to chat. Run openclaw gateway if needed.'}
            </div>
          )}
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-lg px-4 py-2 text-sm ${
                  m.role === 'user'
                    ? 'bg-indigo-600/80 text-white'
                    : 'bg-gray-800 text-gray-200 border border-gray-700'
                }`}
              >
                <div className="whitespace-pre-wrap break-words">{m.content || '…'}</div>
                {m.role === 'assistant' && m.content && (
                  <button
                    type="button"
                    onClick={() => handleSaveAsSkill(m.content, null)}
                    className="mt-2 text-xs text-indigo-400 hover:text-indigo-300"
                  >
                    Save as skill
                  </button>
                )}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
        <div className="p-3 border-t border-gray-700 flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
            placeholder="Message the agent…"
            disabled={status !== 'connected' || sending}
            className="flex-1 px-3 py-2 rounded-lg border border-gray-600 bg-gray-800 text-white text-sm placeholder-gray-500 disabled:opacity-50"
          />
          <button
            type="button"
            onClick={sendMessage}
            disabled={!input.trim() || status !== 'connected' || sending}
            className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            {sending ? 'Sending…' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  );
}
