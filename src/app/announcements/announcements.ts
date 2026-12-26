import type { Announcement } from "../api/announcements/route";

export type { Announcement };
export type Category = Announcement["category"];

export const categories = {
  ACTION_REQUIRED: "Action required",
  TEAM_UPDATE: "Team updates",
  EVENT_REMINDER: "Events & reminders",
} satisfies Record<Category, string>;

export const categoryKeys = Object.keys(categories) as Category[];

export function visibleAnnouncements(
  items: Announcement[], search: string, category: Category | "", oldest: boolean,
) {
  const query = search.trim().toLowerCase();
  const matches = items.filter((item) =>
    (!category || item.category === category) &&
    [item.title, item.message, item.author.name].some((value) => value.toLowerCase().includes(query)),
  );
  // The API returns UTC ISO timestamps and uses the ID to break ties.
  return matches.sort((a, b) => {
    const order = a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id);
    return oldest ? order : -order;
  });
}
