import { useCallback, useEffect, useState } from "react";
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_IMAGE_MODEL,
  DEFAULT_LITELLM_BASE_URL,
  GEMINI_MODEL_OPTIONS,
  IMAGE_MODEL_OPTIONS,
  type Provider,
} from "../config";
import type { ConnectionState } from "../connection";
import { isImageModel, isTextModel, listLiteLLMModels, type ProxyModel } from "../litellm";
import { ModelCombobox } from "./ModelCombobox";
import {
  clearApiKey,
  getImageModel,
  getLiteLLMBaseUrl,
  getModel,
  getProvider,
  getSavedKey,
  setApiKey,
  setImageModel,
  setLiteLLMBaseUrl,
  setModel,
  setProvider,
} from "../storage";

interface Props {
  connection: ConnectionState;
  onConnectionChanged: () => void;
  onClose: () => void;
}

const TABS: { id: Provider; label: string }[] = [
  { id: "litellm", label: "LiteLLM" },
  { id: "gemini", label: "Gemini" },
];

const PROVIDER_NAMES: Record<Provider, string> = {
  gemini: "the Gemini API",
  litellm: "the LiteLLM proxy",
};

function statusLabel(connection: ConnectionState, provider: Provider): string {
  switch (connection.state) {
    case "no-key":
      return provider === "litellm" && !getLiteLLMBaseUrl()
        ? "No proxy URL configured."
        : "No API key configured.";
    case "checking":
      return "Checking connection…";
    case "connected":
      return `Connected to ${PROVIDER_NAMES[provider]}.`;
    case "error":
      return `Connection failed: ${connection.message}`;
  }
}

type ModelList =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "loaded"; models: ProxyModel[] }
  | { state: "error"; message: string };

export function AgentDialog({ connection, onConnectionChanged, onClose }: Props) {
  const [provider, setProviderState] = useState<Provider>(getProvider());
  const [draft, setDraft] = useState("");
  const [savedKey, setSavedKey] = useState(getSavedKey(getProvider()));
  const [baseUrl, setBaseUrl] = useState(getLiteLLMBaseUrl());
  const [model, setModelState] = useState(getModel());
  const [imageModel, setImageModelState] = useState(getImageModel());
  const [modelList, setModelList] = useState<ModelList>({ state: "idle" });

  const isLiteLLM = provider === "litellm";

  // LiteLLM's models come from the proxy, so the list is fetched with the
  // saved URL and key. With no model chosen yet, the first one is picked so
  // calls work straight away.
  const loadModels = useCallback(async () => {
    const key = getSavedKey("litellm");
    if (!key || !getLiteLLMBaseUrl()) {
      setModelList({ state: "idle" });
      return;
    }
    setModelList({ state: "loading" });
    try {
      const models = await listLiteLLMModels(key);
      setModelList({ state: "loaded", models });
      const firstText = models.find(isTextModel);
      if (!getModel() && firstText) {
        setModel(firstText.id);
        setModelState(firstText.id);
      }
    } catch (err) {
      setModelList({ state: "error", message: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  useEffect(() => {
    if (isLiteLLM) void loadModels();
  }, [isLiteLLM, loadModels]);

  const changeProvider = (p: Provider) => {
    setProvider(p);
    setProviderState(p);
    setSavedKey(getSavedKey(p));
    setModelState(getModel());
    setImageModelState(getImageModel());
    setDraft("");
    onConnectionChanged();
  };

  const urlChanged = isLiteLLM && baseUrl.trim() !== getLiteLLMBaseUrl();
  const canSave = Boolean(draft.trim()) || urlChanged;

  const save = () => {
    if (!canSave) return;
    if (isLiteLLM) setLiteLLMBaseUrl(baseUrl);
    if (draft.trim()) {
      setApiKey(draft, provider);
      setSavedKey(draft.trim());
      setDraft("");
    }
    onConnectionChanged();
    if (isLiteLLM) void loadModels();
  };

  const clear = () => {
    clearApiKey(provider);
    setSavedKey(null);
    if (isLiteLLM) setModelList({ state: "idle" });
    onConnectionChanged();
  };

  const changeModel = (m: string) => {
    setModel(m);
    setModelState(m);
  };

  const changeImageModel = (m: string) => {
    setImageModel(m);
    setImageModelState(m);
  };

  const proxyModels = modelList.state === "loaded" ? modelList.models : [];
  // Each picker offers only the models that can do its job.
  const textModels = proxyModels.filter(isTextModel).map((m) => m.id);
  const imageModels = proxyModels.filter(isImageModel).map((m) => m.id);
  // A typed name isn't checked against the proxy, so flag one that isn't in
  // the picker's list (a typo, a model this key can't reach, or the wrong
  // kind of model) before a call fails on it.
  const offList = (name: string, list: string[]) =>
    modelList.state === "loaded" && Boolean(name) && !list.includes(name);

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h2>Agent</h2>
        {/* The selected tab is the provider every call uses. */}
        <div className="dialog-tabs" role="tablist" aria-label="Provider">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={provider === tab.id}
              className={`dialog-tab${provider === tab.id ? " active" : ""}`}
              onClick={() => provider !== tab.id && changeProvider(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="dialog-status">
          <span className={`status-dot ${connection.state}`} />
          {statusLabel(connection, provider)}
          {savedKey && ` Key ends in …${savedKey.slice(-4)}.`}
        </p>

        {isLiteLLM && (
          <label className="dialog-field">
            <span>
              Proxy URL
              {baseUrl.trim() === DEFAULT_LITELLM_BASE_URL && (
                <span className="dialog-hint"> — CMU AI Gateway</span>
              )}
            </span>
            <input
              type="url"
              placeholder={DEFAULT_LITELLM_BASE_URL}
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && save()}
            />
          </label>
        )}
        <input
          type="password"
          placeholder={isLiteLLM ? "Paste your LiteLLM key (sk-...)" : "Paste your Gemini API key"}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />

        {isLiteLLM ? (
          <>
            <div className="dialog-field">
              <span>
                Model
                {offList(model, textModels) && (
                  <span className="dialog-hint"> — not a text model on this proxy</span>
                )}
              </span>
              <ModelCombobox
                value={model}
                options={textModels}
                onChange={changeModel}
                placeholder="Type or pick a model, e.g. gpt-4o"
              />
            </div>
            <div className="dialog-field">
              <span>
                Image model
                {offList(imageModel, imageModels) && (
                  <span className="dialog-hint"> — not an image model on this proxy</span>
                )}
              </span>
              <ModelCombobox
                value={imageModel}
                options={imageModels}
                onChange={changeImageModel}
                emptyLabel="None — no sketches"
              />
            </div>
            <p className="dialog-note">
              {modelList.state === "loading" && "Loading models from the proxy…"}
              {modelList.state === "loaded" &&
                `${textModels.length} text · ${imageModels.length} image models`}
              {modelList.state === "error" && `Couldn't list models: ${modelList.message}`}
              {modelList.state === "idle" && "Save a proxy URL and key to list the models."}{" "}
              {modelList.state !== "loading" && (
                <button className="dialog-link" onClick={() => void loadModels()}>
                  Refresh
                </button>
              )}
            </p>
          </>
        ) : (
          <>
            <div className="dialog-field">
              <span>Model</span>
              <ModelCombobox
                value={model}
                options={GEMINI_MODEL_OPTIONS}
                onChange={changeModel}
                placeholder={DEFAULT_GEMINI_MODEL}
                optionNote={(m) => (m === DEFAULT_GEMINI_MODEL ? "(default)" : null)}
              />
            </div>
            <div className="dialog-field">
              <span>Image model</span>
              <ModelCombobox
                value={imageModel}
                options={IMAGE_MODEL_OPTIONS}
                onChange={changeImageModel}
                placeholder={DEFAULT_IMAGE_MODEL}
                optionNote={(m) => (m === DEFAULT_IMAGE_MODEL ? "(default)" : null)}
              />
            </div>
          </>
        )}

        <div className="dialog-actions">
          <button onClick={save} disabled={!canSave}>
            Save
          </button>
          <button onClick={clear} disabled={!savedKey}>
            Clear key
          </button>
          <button onClick={onConnectionChanged}>Test connection</button>
          <button onClick={onClose}>Close</button>
        </div>
        <p className="dialog-note">
          The key is stored only in this browser's local storage and is sent only to{" "}
          {isLiteLLM ? "the proxy URL above" : "the Gemini API"}. It never leaves your machine
          otherwise.
        </p>
      </div>
    </div>
  );
}
