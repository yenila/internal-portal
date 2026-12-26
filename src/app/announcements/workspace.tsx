"use client";

import { useState } from "react";
import { Columns3, List, X } from "lucide-react";
import { SearchInput } from "../../components/search-input";
import { Button } from "../../components/ui/button";
import { NativeSelect } from "../../components/ui/native-select";
import { CollectionFeedback, useCollection } from "../collection";
import {
  categories, categoryKeys, visibleAnnouncements, type Announcement, type Category,
} from "./announcements";
import { NewAnnouncement } from "./new-announcement";
import { AnnouncementCard, AnnouncementBoard } from "./presentation";

type View = "list" | "board";
const preferenceKey = "internal-portal:announcement-view";

function readView(): View {
  try {
    return typeof window !== "undefined" && localStorage.getItem(preferenceKey) === "board" ? "board" : "list";
  } catch {
    return "list";
  }
}

export function Workspace({ canCreateAnnouncements }: { canCreateAnnouncements: boolean }) {
  const { collection, add, retry } = useCollection<Announcement>("/api/announcements");
  const items = collection.status === "ready" ? collection.items : undefined;
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<Category | "">("");
  const [oldest, setOldest] = useState(false);
  const [preference, setPreference] = useState(readView);
  // Server rendering and hydration both start with the loading state.
  const view = items ? preference : "list";
  const [publishedId, setPublishedId] = useState<string>();
  const filtered = Boolean(search.trim() || category);
  const results = visibleAnnouncements(items ?? [], search, category, oldest);

  function changeView(next: View) {
    setPreference(next);
    try {
      localStorage.setItem(preferenceKey, next);
    } catch {
      // Keep the selection for the current visit.
    }
  }

  function clearFilters() {
    setSearch("");
    setCategory("");
  }

  function onCreated(item: Announcement) {
    add(item);
    setPublishedId(item.id);
  }

  return (
    <>
      <div className="mb-6 flex items-start justify-between gap-2 sm:items-center">
        <div>
          <h1 className="text-[1.375rem] min-[375px]:text-2xl sm:text-[1.75rem]">Announcements</h1>
          <p className="mt-1 text-[15px] text-slate-600">Keep up with what&apos;s happening across your team.</p>
        </div>
        {canCreateAnnouncements && <NewAnnouncement disabled={!items} onCreated={onCreated} />}
      </div>
      <div role="search" className="grid gap-2.5 min-[370px]:grid-cols-[1fr_auto] sm:grid-cols-[1fr_auto_auto] md:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
        <div className="min-w-0 min-[370px]:col-span-2 sm:col-span-3 md:col-span-1">
          <SearchInput label="Search announcements" value={search} onChange={setSearch} />
        </div>
        <NativeSelect
          aria-label="Filter by category"
          value={category}
          className="md:field-sizing-content"
          onChange={(event) => setCategory(event.target.value as Category | "")}
        >
          <option value="">All categories</option>
          {categoryKeys.map((key) => <option key={key} value={key}>{categories[key]}</option>)}
        </NativeSelect>
        <NativeSelect
          aria-label="Sort by date"
          value={oldest ? "oldest" : "newest"}
          onChange={(event) => setOldest(event.target.value === "oldest")}
        >
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
        </NativeSelect>
        <div role="group" aria-label="Announcement view" className="flex h-10 rounded-lg border border-input bg-card p-0.5 min-[370px]:col-span-2 sm:col-span-1">
          {([
            ["list", "List", List],
            ["board", "Board", Columns3],
          ] as const).map(([value, label, Icon]) => (
            <button
              type="button"
              key={value}
              disabled={!items}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-slate-600 hover:bg-muted aria-pressed:bg-blue-50 aria-pressed:text-blue-700"
              aria-pressed={view === value}
              onClick={() => changeView(value)}
            >
              <Icon size={16} aria-hidden /> {label}
            </button>
          ))}
        </div>
      </div>
      {filtered && items && (
        <div className="mt-2 flex items-center justify-between">
          <span role="status" className="text-sm text-slate-600">{results.length} {results.length === 1 ? "result" : "results"}</span>
          <Button variant="ghost" className="px-2 text-primary" onClick={clearFilters}>
            <X aria-hidden size={15} /> Clear filters
          </Button>
        </div>
      )}
      <div aria-live="polite">
        {publishedId && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 text-sm text-blue-950">
            <span>
              Announcement published.
              {!results.some((item) => item.id === publishedId) && " Hidden by the current filters."}
            </span>
            <Button variant="ghost" aria-label="Dismiss" className="ml-auto px-2" onClick={() => setPublishedId(undefined)}>
              <X size={16} />
            </Button>
          </div>
        )}
      </div>
      <section aria-label="Announcements" className="mt-5 space-y-3.5">
        <CollectionFeedback status={collection.status} label="announcements" retry={retry} />
        {items && view === "board" && <AnnouncementBoard items={results} filtered={filtered} />}
        {items && view === "list" && !results.length && (
          <div role="status" className="rounded-xl border bg-card px-4 py-12 text-center">
            <p className="font-medium">{filtered ? "No matching announcements" : "No announcements yet"}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {filtered ? "Try another search or clear the filters." : "New updates will appear here."}
            </p>
          </div>
        )}
        {view === "list" && results.map((item) => <AnnouncementCard key={item.id} item={item} />)}
      </section>
    </>
  );
}
