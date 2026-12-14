import { useCallback, useEffect, useState } from "react";
import { API_KEY_STORAGE_KEY } from "./constants";

export interface ApiKeyState {
  apiKey: string;
  saveKey: (key: string) => void;
  clearKey: () => void;
}

/** The visitor's own provider key, kept in sessionStorage (this tab only). */
export function useApiKey(): ApiKeyState {
  const [apiKey, setApiKey] = useState("");

  useEffect(() => {
    setApiKey(sessionStorage.getItem(API_KEY_STORAGE_KEY) ?? "");
  }, []);

  const saveKey = useCallback((key: string) => {
    const trimmed = key.trim();
    sessionStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
    setApiKey(trimmed);
  }, []);

  const clearKey = useCallback(() => {
    sessionStorage.removeItem(API_KEY_STORAGE_KEY);
    setApiKey("");
  }, []);

  return { apiKey, saveKey, clearKey };
}
