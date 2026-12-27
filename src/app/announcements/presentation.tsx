import { categories, categoryKeys, type Announcement } from "./announcements";

const timestamp = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
});

export function AnnouncementCard({ item, board = false }: { item: Announcement; board?: boolean }) {
  const Heading = board ? "h3" : "h2";
  return (
    <article className={`border bg-card wrap-anywhere ${board ? "flex min-h-49 flex-col rounded-lg p-4" : "rounded-xl p-4 sm:px-6 sm:py-5"}`}>
      <div className="flex flex-col gap-x-5 gap-y-1 sm:flex-row sm:flex-wrap sm:items-baseline sm:justify-between">
        <Heading className={`leading-snug font-semibold tracking-tight ${board ? "text-base" : "text-lg"}`}>
          {item.title}
        </Heading>
        {!board && <span className="text-[13px] text-muted-foreground">{categories[item.category]}</span>}
      </div>
      <p className="mt-2 text-[15px] leading-6 text-pretty whitespace-pre-wrap text-body">{item.message}</p>
      <footer className={`flex gap-x-3 gap-y-0.5 text-[13px] text-muted-foreground ${board ? "mt-auto flex-col pt-4" : "mt-4 flex-wrap items-baseline"}`}>
        <span className="font-medium text-secondary-foreground">{item.author.name}</span>
        <time dateTime={item.createdAt}>{timestamp.format(new Date(item.createdAt))}</time>
      </footer>
    </article>
  );
}

export function AnnouncementBoard({ items, filtered }: { items: Announcement[]; filtered: boolean }) {
  return (
    <div className="grid gap-4 @2xl:grid-cols-3">
      {categoryKeys.map((key) => {
        const posts = items.filter((item) => item.category === key);
        return (
          <section
            key={key}
            aria-labelledby={key}
            className="grid min-w-0 gap-3 rounded-xl bg-muted p-3 @2xl:row-span-2 @2xl:grid-rows-subgrid @min-[60rem]:gap-4 @min-[60rem]:p-4"
          >
            <div className="flex items-baseline justify-between gap-2 border-b border-input/40 px-1 pt-1 pb-3">
              <h2 id={key} className="text-[15px] font-semibold tracking-tight">{categories[key]}</h2>
              <span className="text-sm font-medium text-secondary-foreground tabular-nums">{posts.length}</span>
            </div>
            {/* Align a lone card with its neighbors without stretching it to match a long feed. */}
            <div className="space-y-3 @2xl:min-h-49 @2xl:[&>:only-child]:min-h-[min(100%,16.5rem)] @min-[60rem]:space-y-4">
              {posts.map((item) => <AnnouncementCard key={item.id} item={item} board />)}
              {!posts.length && (
                <p className="grid place-items-center px-1 py-5 text-center text-sm text-secondary-foreground">
                  {filtered ? "No matching announcements" : "No announcements yet"}
                </p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
