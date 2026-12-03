import { getLiteLLMBaseUrl } from "./storage";

// A LiteLLM proxy speaks the OpenAI API: /v1/models, /v1/chat/completions and
// /v1/images/generations, authorised with the proxy's "sk-..." key as a bearer
// token. The shared gemini.ts helpers route here when LiteLLM is the selected
// provider, so the prototypes themselves don't change.

// Accepts the proxy address with or without a trailing "/v1".
function endpoint(path: string): string {
  const base = getLiteLLMBaseUrl().replace(/\/+$/, "");
  if (!base) throw new Error("No LiteLLM proxy URL set. Add one in the Agent dialog.");
  return /\/v1$/.test(base) ? `${base}${path}` : `${base}/v1${path}`;
}

// LiteLLM's own management routes (like /model_group/info) sit at the root,
// not under /v1.
function rootEndpoint(path: string): string {
  const base = getLiteLLMBaseUrl().replace(/\/+$/, "").replace(/\/v1$/, "");
  if (!base) throw new Error("No LiteLLM proxy URL set. Add one in the Agent dialog.");
  return `${base}${path}`;
}

function headers(apiKey: string): Record<string, string> {
  return { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` };
}

async function errorText(res: Response, label: string): Promise<string> {
  let message = `${label} (HTTP ${res.status})`;
  try {
    const body = await res.json();
    const detail = body?.error?.message ?? body?.detail ?? body?.message;
    if (detail) message += `: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`;
  } catch {
    // non-JSON error body; keep the generic message
  }
  if (res.status === 401) message += " — check the key.";
  if (res.status === 429) message += " — rate or budget limit. Wait and try again.";
  return message;
}

// A failed fetch with no response is almost always the proxy being unreachable
// or refusing this page's origin (CORS), so say that instead of "Failed to fetch".
async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Couldn't reach the LiteLLM proxy at ${url} (${reason}). Check the URL, your network/VPN, ` +
        `and that the proxy allows requests from this page (CORS).`
    );
  }
}

// What each model on the proxy is for, as LiteLLM labels it: "chat",
// "responses" (OpenAI's Responses API only), "image_generation", "embedding",
// "audio_transcription", "realtime", … Undefined when the proxy doesn't say.
export interface ProxyModel {
  id: string;
  mode?: string;
}

// Modes that answer a text prompt. A model with no mode is assumed to, unless
// its name says it draws.
const TEXT_MODES = new Set(["chat", "responses", "completion"]);

export function isTextModel(m: ProxyModel): boolean {
  return m.mode ? TEXT_MODES.has(m.mode) : !looksLikeImageModel(m.id);
}

export function isImageModel(m: ProxyModel): boolean {
  return m.mode ? m.mode === "image_generation" : looksLikeImageModel(m.id);
}

// Models answered only through the Responses API, remembered from the last
// listing so calls can go straight there.
const responsesOnly = new Set<string>();

// The models this key can use, which doubles as the connection check, each
// with its mode from LiteLLM's /model_group/info when the proxy offers it.
export async function listLiteLLMModels(apiKey: string): Promise<ProxyModel[]> {
  const res = await send(endpoint("/models"), { headers: headers(apiKey) });
  if (!res.ok) throw new Error(await errorText(res, "LiteLLM proxy error"));
  const body = await res.json();
  const ids: string[] = (Array.isArray(body?.data) ? body.data : [])
    .map((m: { id?: unknown }) => (typeof m?.id === "string" ? m.id : ""))
    .filter(Boolean);

  const modes = new Map<string, string>();
  try {
    const info = await fetch(rootEndpoint("/model_group/info"), { headers: headers(apiKey) });
    if (info.ok) {
      const groups = (await info.json())?.data;
      for (const g of Array.isArray(groups) ? groups : []) {
        if (typeof g?.model_group === "string" && typeof g?.mode === "string") {
          modes.set(g.model_group, g.mode);
        }
      }
    }
  } catch {
    // No mode info: the names decide.
  }

  responsesOnly.clear();
  for (const [id, mode] of modes) if (mode === "responses") responsesOnly.add(id);
  return [...new Set(ids)]
    .sort((a, b) => a.localeCompare(b))
    .map((id) => ({ id, mode: modes.get(id) }));
}

export interface LiteLLMCallOptions {
  temperature?: number;
  json?: boolean;
  image?: { mimeType: string; base64Data: string };
}

export async function callLiteLLM(
  apiKey: string,
  model: string,
  systemInstruction: string,
  userText: string,
  options: LiteLLMCallOptions = {}
): Promise<string> {
  if (!model) throw new Error("No model selected. Pick one in the Agent dialog.");

  const userContent = options.image
    ? [
        { type: "text", text: userText },
        {
          type: "image_url",
          image_url: { url: `data:${options.image.mimeType};base64,${options.image.base64Data}` },
        },
      ]
    : userText;

  const base = {
    model,
    messages: [
      { role: "system", content: systemInstruction },
      { role: "user", content: userContent },
    ],
  };
  const full = {
    ...base,
    temperature: options.temperature ?? 0.7,
    ...(options.json ? { response_format: { type: "json_object" } } : {}),
  };

  const post = (body: object) =>
    send(endpoint("/chat/completions"), {
      method: "POST",
      headers: headers(apiKey),
      body: JSON.stringify(body),
    });

  if (responsesOnly.has(model)) {
    return callResponses(apiKey, model, systemInstruction, userText, options.image);
  }

  // Some models reject a custom temperature or JSON mode. The prompts already
  // ask for JSON and parseJSON tolerates fences, so on a 400 retry once with
  // just the messages rather than failing the call.
  let res = await post(full);
  if (res.status === 400) res = await post(base);
  // Models served only through the Responses API refuse chat completions.
  if (!res.ok && [400, 404, 422].includes(res.status)) {
    const chatError = await errorText(res, `LiteLLM error from ${model}`);
    try {
      const text = await callResponses(apiKey, model, systemInstruction, userText, options.image);
      responsesOnly.add(model);
      return text;
    } catch {
      throw new Error(chatError);
    }
  }
  if (!res.ok) throw new Error(await errorText(res, `LiteLLM error from ${model}`));

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  const text = Array.isArray(content)
    ? content.map((p: { text?: unknown }) => (typeof p?.text === "string" ? p.text : "")).join("")
    : typeof content === "string"
      ? content
      : "";
  if (!text.trim()) throw new Error(`${model} returned an empty response.`);
  return text.trim();
}

// OpenAI's Responses API, for models the proxy serves only that way.
async function callResponses(
  apiKey: string,
  model: string,
  systemInstruction: string,
  userText: string,
  image?: { mimeType: string; base64Data: string }
): Promise<string> {
  const content: object[] = [{ type: "input_text", text: userText }];
  if (image) {
    content.push({ type: "input_image", image_url: `data:${image.mimeType};base64,${image.base64Data}` });
  }
  const res = await send(endpoint("/responses"), {
    method: "POST",
    headers: headers(apiKey),
    body: JSON.stringify({
      model,
      instructions: systemInstruction,
      input: [{ role: "user", content }],
    }),
  });
  if (!res.ok) throw new Error(await errorText(res, `LiteLLM error from ${model}`));
  const data = await res.json();
  const text =
    typeof data?.output_text === "string" && data.output_text
      ? data.output_text
      : (Array.isArray(data?.output) ? data.output : [])
          .flatMap((item: { content?: unknown }) => (Array.isArray(item?.content) ? item.content : []))
          .map((part: { type?: unknown; text?: unknown }) =>
            part?.type === "output_text" && typeof part.text === "string" ? part.text : ""
          )
          .join("");
  if (!text.trim()) throw new Error(`${model} returned an empty response.`);
  return text.trim();
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < buffer.length; i += 0x8000) {
    binary += String.fromCharCode(...buffer.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

// Text-to-image through /images/generations. A reference image isn't sent:
// that endpoint takes a prompt only, so sketches follow the text alone.
// A rough check on a model's name, for when the proxy doesn't give a mode:
// image models are named for it ("…-image", "imagen-…", "dall-e-…",
// "gpt-image-…").
export function looksLikeImageModel(model: string): boolean {
  return /image|imagen|dall-?e|flux|stable-?diffusion|sdxl/i.test(model);
}

export async function generateLiteLLMImage(
  apiKey: string,
  model: string,
  prompt: string
): Promise<{ base64Data: string; mimeType: string }> {
  if (!model) throw new Error("No image model selected. Pick one in the Agent dialog.");
  const res = await send(endpoint("/images/generations"), {
    method: "POST",
    headers: headers(apiKey),
    body: JSON.stringify({ model, prompt, n: 1 }),
  });
  if (!res.ok) {
    const detail = await errorText(res, `LiteLLM image error from ${model}`);
    // A text model asked to draw answers in words, and the proxy finds no image.
    if (/no image/i.test(detail) && !looksLikeImageModel(model)) {
      throw new Error(`${model} can't draw. Pick an image model in the Agent dialog.\n\n${detail}`);
    }
    throw new Error(detail);
  }

  const item = (await res.json())?.data?.[0];
  if (typeof item?.b64_json === "string" && item.b64_json) {
    return { base64Data: item.b64_json, mimeType: "image/png" };
  }
  if (typeof item?.url === "string" && item.url) {
    const img = await fetch(item.url);
    if (!img.ok) throw new Error(`Couldn't download the generated image (HTTP ${img.status}).`);
    const blob = await img.blob();
    return { base64Data: await blobToBase64(blob), mimeType: blob.type || "image/png" };
  }
  throw new Error(`${model} returned no image.`);
}
