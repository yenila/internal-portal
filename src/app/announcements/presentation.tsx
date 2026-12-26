import { categories, categoryKeys, type Announcement } from "./announcements";

const timestamp = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
});

export function AnnouncementCard({ item, board = false }: { item: Announcement; board?: boolean }) {
  const Heading = board ? "h3" : "h2";
  return (
    <article className={`rounded-xl border bg-card wrap-anywhere ${board ? "p-4" : "p-4 sm:px-6 sm:py-5"}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
        <Heading className={`font-semibold tracking-tight ${board ? "text-base" : "text-lg leading-snug"}`}>
          {item.title}
        </Heading>
        {!board && <span className="text-[13px] text-muted-foreground">{categories[item.category]}</span>}
      </div>
      <p className="mt-2 text-[15px] leading-6 whitespace-pre-wrap text-slate-700">{item.message}</p>
      <footer className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
        <span className="font-medium text-slate-600">{item.author.name}</span>
        <time dateTime={item.createdAt}>{timestamp.format(new Date(item.createdAt))}</time>
      </footer>
    </article>
  );
}

export function AnnouncementBoard({ items, filtered }: { items: Announcement[]; filtered: boolean }) {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {categoryKeys.map((key) => {
        const posts = items.filter((item) => item.category === key);
        return (
          <section key={key} aria-labelledby={key} className="min-w-0 space-y-3 rounded-xl bg-slate-100 p-3">
            <div className="flex items-baseline justify-between gap-2 px-1 pt-1">
              <h2 id={key} className="text-[15px] font-semibold">{categories[key]}</h2>
              <span className="text-sm text-slate-600 tabular-nums">{posts.length}</span>
            </div>
            {posts.map((item) => <AnnouncementCard key={item.id} item={item} board />)}
            {!posts.length && (
              <p className="px-1 py-5 text-center text-sm text-slate-600">
                {filtered ? "No matching announcements" : "No announcements yet"}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
