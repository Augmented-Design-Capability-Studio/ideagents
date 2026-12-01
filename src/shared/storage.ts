import {
  API_KEY_STORAGE_KEY,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_IMAGE_MODEL,
  DEFAULT_LITELLM_BASE_URL,
  DEFAULT_PROVIDER,
  IMAGE_MODEL_STORAGE_KEY,
  LITELLM_API_KEY_STORAGE_KEY,
  LITELLM_BASE_URL_STORAGE_KEY,
  LITELLM_IMAGE_MODEL_STORAGE_KEY,
  LITELLM_MODEL_STORAGE_KEY,
  MODEL_STORAGE_KEY,
  PROVIDER_STORAGE_KEY,
  type Provider,
} from "./config";

// Every prototype reads its key and models through getApiKey / getModel /
// getImageModel, so these answer for whichever provider is selected in the
// Agent dialog. Each provider keeps its own key and models, so switching back
// and forth doesn't lose either.

export function getProvider(): Provider {
  const saved = localStorage.getItem(PROVIDER_STORAGE_KEY);
  return saved === "gemini" || saved === "litellm" ? saved : DEFAULT_PROVIDER;
}

export function setProvider(provider: Provider): void {
  localStorage.setItem(PROVIDER_STORAGE_KEY, provider);
}

function keyStorage(provider: Provider): string {
  return provider === "litellm" ? LITELLM_API_KEY_STORAGE_KEY : API_KEY_STORAGE_KEY;
}

// LiteLLM needs a proxy address as well as a key, so without one it counts as
// not configured — callers then open the Agent dialog, as they do with no key.
export function getApiKey(): string | null {
  const provider = getProvider();
  if (provider === "litellm" && !getLiteLLMBaseUrl()) return null;
  return localStorage.getItem(keyStorage(provider));
}

export function getSavedKey(provider: Provider): string | null {
  return localStorage.getItem(keyStorage(provider));
}

export function setApiKey(key: string, provider: Provider = getProvider()): void {
  localStorage.setItem(keyStorage(provider), key.trim());
}

export function clearApiKey(provider: Provider = getProvider()): void {
  localStorage.removeItem(keyStorage(provider));
}

export function getLiteLLMBaseUrl(): string {
  return localStorage.getItem(LITELLM_BASE_URL_STORAGE_KEY) ?? DEFAULT_LITELLM_BASE_URL;
}

export function setLiteLLMBaseUrl(url: string): void {
  localStorage.setItem(LITELLM_BASE_URL_STORAGE_KEY, url.trim());
}

export function getModel(): string {
  if (getProvider() === "litellm") return localStorage.getItem(LITELLM_MODEL_STORAGE_KEY) ?? "";
  // A cleared field means "use the default", not an empty model name.
  return localStorage.getItem(MODEL_STORAGE_KEY) || DEFAULT_GEMINI_MODEL;
}

export function setModel(model: string): void {
  localStorage.setItem(
    getProvider() === "litellm" ? LITELLM_MODEL_STORAGE_KEY : MODEL_STORAGE_KEY,
    model
  );
}

export function getImageModel(): string {
  if (getProvider() === "litellm") {
    return localStorage.getItem(LITELLM_IMAGE_MODEL_STORAGE_KEY) ?? "";
  }
  return localStorage.getItem(IMAGE_MODEL_STORAGE_KEY) || DEFAULT_IMAGE_MODEL;
}

export function setImageModel(model: string): void {
  localStorage.setItem(
    getProvider() === "litellm" ? LITELLM_IMAGE_MODEL_STORAGE_KEY : IMAGE_MODEL_STORAGE_KEY,
    model
  );
}
