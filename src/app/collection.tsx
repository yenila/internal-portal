import { useEffect, useState } from "react";
import { Button } from "../components/ui/button";

type Collection<T> =
  | { status: "loading" | "expired" | "error" }
  | { status: "ready"; items: T[] };

export function useCollection<T extends { id: string }>(path: string) {
  const [collection, setCollection] = useState<Collection<T>>({ status: "loading" });

  useEffect(() => {
    if (collection.status !== "loading") return;
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      try {
        const response = await fetch(path, { signal, cache: "no-store" });
        if (response.status === 401) {
          if (!signal.aborted) setCollection({ status: "expired" });
          return;
        }
        if (!response.ok) throw new Error();
        const { data } = await response.json();
        if (!Array.isArray(data)) throw new Error();
        if (!signal.aborted) setCollection({ status: "ready", items: data });
      } catch {
        if (!signal.aborted) setCollection({ status: "error" });
      }
    }

    void load();
    return () => controller.abort();
  }, [collection.status, path]);

  function add(item: T) {
    setCollection((current) => {
      if (current.status !== "ready") return current;
      return { status: "ready", items: [item, ...current.items.filter(({ id }) => id !== item.id)] };
    });
  }

  return { collection, add, retry: () => setCollection({ status: "loading" }) };
}

type FeedbackProps = {
  status: Collection<unknown>["status"];
  label: string;
  retry: () => void;
};

export function CollectionFeedback({ status, label, retry }: FeedbackProps) {
  if (status === "ready") return null;
  if (status === "expired") {
    return <p role="alert">Your session has expired. <a className="underline" href="/login">Sign in again</a></p>;
  }
  return (
    <div className="space-y-3 rounded-xl border bg-card p-8 text-center">
      {status === "loading" ? (
        <p role="status" className="text-sm text-muted-foreground">Loading {label}…</p>
      ) : (
        <>
          <p role="alert">Unable to load {label}.</p>
          <Button variant="outline" onClick={retry}>Try again</Button>
        </>
      )}
    </div>
  );
}
