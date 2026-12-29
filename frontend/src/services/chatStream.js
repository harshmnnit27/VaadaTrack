export async function streamAnswer(payload, signal, receive) {
  const base = process.env.REACT_APP_API_URL || '/api';
  const response = await fetch(base + '/ai/stream', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload), signal,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || 'Assistant unavailable. Please try again.');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) throw new Error('Connection interrupted. Please retry.');
      pending += decoder.decode(value, { stream: true });
      const lines = pending.split('\n');
      pending = lines.pop();
      for (const line of lines) {
        const event = JSON.parse(line);
        if (event.error) throw new Error(event.error);
        if (event.done) return;
        receive(event);
      }
    }
  } finally {
    reader.releaseLock();
  }
}
