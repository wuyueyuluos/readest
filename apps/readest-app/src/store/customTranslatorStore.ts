import { create } from 'zustand';
import type { EnvConfigType } from '@/services/environment';
import type { CustomTranslator, TranslationPrompt } from '@/types/translation';
import { useSettingsStore } from './settingsStore';
import { isOnDeviceLLMSupported } from '@/services/translators/custom/onDevice';
import {
  DEFAULT_PROMPT_ID,
  DEFAULT_TRANSLATION_PROMPT,
} from '@/services/translators/custom/prompts';

const newId = () => crypto.randomUUID();

const replace = <T extends { id: string }>(list: T[], entry: T): T[] =>
  list.some((e) => e.id === entry.id)
    ? list.map((e) => (e.id === entry.id ? entry : e))
    : [...list, entry];

type TranslatorInput = Omit<CustomTranslator, 'id' | 'addedAt' | 'updatedAt'>;
type PromptInput = Pick<TranslationPrompt, 'name' | 'systemPrompt'>;

interface CustomTranslatorState {
  translators: CustomTranslator[];
  prompts: TranslationPrompt[];
  loaded: boolean;
  getAvailableTranslators(): CustomTranslator[];
  getAvailablePrompts(): TranslationPrompt[];
  addTranslator(input: TranslatorInput): CustomTranslator;
  updateTranslator(id: string, patch: Partial<TranslatorInput>): void;
  removeTranslator(id: string): void;
  addPrompt(input: PromptInput): TranslationPrompt;
  updatePrompt(id: string, patch: Partial<PromptInput>): void;
  removePrompt(id: string): void;
  loadCustomTranslators(envConfig: EnvConfigType): Promise<void>;
  saveCustomTranslators(envConfig: EnvConfigType): Promise<void>;
}

export const useCustomTranslatorStore = create<CustomTranslatorState>((set, get) => ({
  translators: [],
  prompts: [],
  loaded: false,
  getAvailableTranslators: () => get().translators,
  getAvailablePrompts: () => get().prompts,
  addTranslator: (input) => {
    const now = Date.now();
    const translator: CustomTranslator = { ...input, id: newId(), addedAt: now, updatedAt: now };
    set((state) => ({ translators: [...state.translators, translator] }));
    return translator;
  },
  updateTranslator: (id, patch) => {
    const old = get().translators.find((t) => t.id === id);
    if (!old) return;
    set((state) => ({
      translators: replace(state.translators, { ...old, ...patch, updatedAt: Date.now() }),
    }));
  },
  removeTranslator: (id) => {
    set((state) => ({ translators: state.translators.filter((t) => t.id !== id) }));
  },
  addPrompt: (input) => {
    const now = Date.now();
    const prompt: TranslationPrompt = { ...input, id: newId(), addedAt: now, updatedAt: now };
    set((state) => ({ prompts: [...state.prompts, prompt] }));
    return prompt;
  },
  updatePrompt: (id, patch) => {
    const old = get().prompts.find((p) => p.id === id);
    if (!old) return;
    set((state) => ({ prompts: replace(state.prompts, { ...old, ...patch, updatedAt: Date.now() }) }));
  },
  removePrompt: (id) => {
    set((state) => ({ prompts: state.prompts.filter((p) => p.id !== id) }));
  },
  loadCustomTranslators: async () => {
    const { settings } = useSettingsStore.getState();
    set({
      translators: (settings?.customTranslators ?? []).filter((t) => !t.deletedAt),
      prompts: (settings?.translationPrompts ?? []).filter((p) => !p.deletedAt),
      loaded: true,
    });
  },
  saveCustomTranslators: async (envConfig) => {
    const { settings, setSettings, saveSettings } = useSettingsStore.getState();
    settings.customTranslators = get().translators;
    settings.translationPrompts = get().prompts;
    setSettings(settings);
    await saveSettings(envConfig, settings);
  },
}));

export const ensureCustomTranslatorsLoaded = (envConfig: EnvConfigType): void => {
  if (!useCustomTranslatorStore.getState().loaded) {
    void useCustomTranslatorStore.getState().loadCustomTranslators(envConfig);
  }
};

export const getPromptTemplate = (promptId?: string): string => {
  if (!promptId || promptId === DEFAULT_PROMPT_ID) return DEFAULT_TRANSLATION_PROMPT;
  const prompt = useCustomTranslatorStore.getState().getAvailablePrompts().find((p) => p.id === promptId);
  return prompt?.systemPrompt ?? DEFAULT_TRANSLATION_PROMPT;
};

export const findCustomTranslator = (id: string): CustomTranslator | undefined =>
  useCustomTranslatorStore.getState().translators.find((t) => t.id === id) ??
  useSettingsStore.getState().settings?.customTranslators?.find((t) => t.id === id);

export const findTranslationPrompt = (id: string): TranslationPrompt | undefined =>
  useCustomTranslatorStore.getState().prompts.find((p) => p.id === id) ??
  useSettingsStore.getState().settings?.translationPrompts?.find((p) => p.id === id);

export const getLLMTranslators = (): CustomTranslator[] => {
  const { loaded, translators } = useCustomTranslatorStore.getState();
  const list = loaded ? translators : (useSettingsStore.getState().settings?.customTranslators ?? []);
  return list.filter(
    (t) =>
      (t.type === 'openai-compatible' ||
        (t.type === 'apple-intelligence' && isOnDeviceLLMSupported())) &&
      !t.deletedAt &&
      !t.disabled,
  );
};
