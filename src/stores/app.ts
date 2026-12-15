import { create } from "zustand";
import { read, save } from "../services/storage";
import type { ImportResult } from "../types";
interface State {
  data?: ImportResult;
  loading: boolean;
  theme: string;
  error: string;
  tabs: string[];
  active: string;
  column: string;
  selected: string[];
  panel: number;
  compact: boolean;
}
export const useApp = create<State>(() => ({
  loading: true,
  theme: "system",
  error: "",
  tabs: [],
  active: "",
  column: "",
  selected: [],
  panel: 28,
  compact: false,
}));
export const set = useApp.setState;
export function memory() {
  set({
    error: "Local storage unavailable. Changes may only last for this session.",
  });
}
export function persist(values: Record<string, unknown>) {
  return save(values).catch(memory);
}
export async function restore() {
  try {
    const [data, theme, panel, compact] = await Promise.all([
      read<ImportResult>("dataset"),
      read<string>("theme"),
      read<number>("panel"),
      read<boolean>("compact"),
    ]);
    set({
      data,
      theme: theme || "system",
      panel: panel || 28,
      compact: !!compact,
    });
  } catch {
    memory();
  } finally {
    set({ loading: false });
  }
}
