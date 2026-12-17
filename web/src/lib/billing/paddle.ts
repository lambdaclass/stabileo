/**
 * Paddle.js, loaded only when a checkout is about to open. The overlay runs on Paddle's own frames,
 * so card details never touch this page. The client-side token is public by design; the backend
 * refuses a live token in this build.
 */

const SRC = 'https://cdn.paddle.com/paddle/v2/paddle.js';

interface PaddleEvent {
  name?: string;
}

interface PaddleGlobal {
  Environment: { set(env: string): void };
  Initialize(options: { token: string; eventCallback?: (event: PaddleEvent) => void }): void;
  Checkout: { open(options: { transactionId: string }): void };
}

let loading: Promise<PaddleGlobal> | null = null;
let initialized: string | null = null;
let completed: (() => void) | null = null;

function load(doc: Document = document): Promise<PaddleGlobal> {
  const existing = (globalThis as { Paddle?: PaddleGlobal }).Paddle;
  if (existing) return Promise.resolve(existing);
  loading ??= new Promise((resolve, reject) => {
    const script = doc.createElement('script');
    script.src = SRC;
    script.async = true;
    script.onload = () => {
      const paddle = (globalThis as { Paddle?: PaddleGlobal }).Paddle;
      if (paddle) resolve(paddle);
      else reject(new Error('Paddle.js loaded without Paddle'));
    };
    script.onerror = () => {
      loading = null;
      reject(new Error('Paddle.js could not be loaded'));
    };
    doc.head.appendChild(script);
  });
  return loading;
}

export async function openPaddleCheckout(options: {
  token: string;
  environment: string;
  transactionId: string;
  onCompleted: () => void;
}): Promise<void> {
  const paddle = await load();
  completed = options.onCompleted;
  if (initialized !== options.token) {
    if (options.environment === 'sandbox') paddle.Environment.set('sandbox');
    paddle.Initialize({
      token: options.token,
      eventCallback: (event) => {
        if (event.name === 'checkout.completed') completed?.();
      },
    });
    initialized = options.token;
  }
  paddle.Checkout.open({ transactionId: options.transactionId });
}
