/* Test-only: the store of someone with no account, as this browser keeps it under its one key (pageStorage.ts), read and
   put one value at a time in the storage a test made. */
const KEY = "bastah-guest-store";
type Kept = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void };

export const guestStore = (storage: () => Kept = () => localStorage) => {
  const all = (): Record<string, string> => JSON.parse(storage().getItem(KEY) ?? '{"values":{}}').values;
  return {
    get: (key: string): string | null => all()[key] ?? null,
    set: (key: string, text: string) => storage().setItem(KEY, JSON.stringify({ values: { ...all(), [key]: text } })),
  };
};
