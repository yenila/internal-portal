import { useEffect, useRef, useState, type SubmitEvent } from "react";
import { LoaderCircle, Plus } from "lucide-react";
import { z } from "zod";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { NativeSelect } from "../../components/ui/native-select";
import {
  Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger,
} from "../../components/ui/sheet";
import { Textarea } from "../../components/ui/textarea";
import { announcementLimits, announcementSchema } from "../../lib/validation";
import { categories, categoryKeys, type Announcement } from "./announcements";

const publicationTimeout = 15_000;
const uncertainPublication = "Could not confirm publication. The announcement may have been saved. Refresh the list before trying again.";
const publishedAnnouncement = announcementSchema.extend({
  id: z.string().min(1),
  createdAt: z.iso.datetime(),
  author: z.object({ name: z.string() }),
});

type Props = {
  disabled: boolean;
  onCreated: (item: Announcement) => void;
};

type Errors = Partial<Record<"title" | "message" | "category" | "form", string>>;

type CounterProps = {
  field: keyof typeof announcementLimits;
  length: number;
  showFrom: number;
};

function CharacterCounter({ field, length, showFrom }: CounterProps) {
  const limit = announcementLimits[field];
  return (
    <>
      <span id={`${field}-limit`} className="sr-only">Maximum {limit} characters.</span>
      {length >= showFrom && (
        <span className="text-xs text-muted-foreground tabular-nums">{length} / {limit}</span>
      )}
      <span className="sr-only" aria-live="polite">{length === limit && "Character limit reached."}</span>
    </>
  );
}

export function NewAnnouncement({ disabled, onCreated }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [expired, setExpired] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  function clearError(field: keyof Errors) {
    if (errors[field]) setErrors({ ...errors, [field]: undefined });
  }

  function changeOpen(next: boolean) {
    if (next) {
      setTitle("");
      setMessage("");
      setErrors({});
      setExpired(false);
    }
    setOpen(next);
  }

  async function publish(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeRequest.current || expired) return;
    const form = event.currentTarget;
    const input = announcementSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!input.success) {
      const errors: Errors = {};
      for (const issue of input.error.issues) {
        const field = issue.path[0];
        if (field === "title" || field === "category" || field === "message") {
          errors[field] = issue.message;
        }
      }
      setErrors(errors);
      form.querySelector<HTMLElement>(`[name="${Object.keys(errors)[0]}"]`)?.focus();
      return;
    }

    const controller = new AbortController();
    activeRequest.current = controller;
    const { signal } = controller;
    const timer = window.setTimeout(() => {
      // Aborting the browser request cannot roll back a server-side write.
      controller.abort();
      activeRequest.current = null;
      setPending(false);
      setErrors({ form: "Request timed out. " + uncertainPublication });
    }, publicationTimeout);
    signal.addEventListener("abort", () => window.clearTimeout(timer), { once: true });
    setPending(true);
    setErrors({});
    try {
      const response = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
        signal,
      });
      if (signal.aborted) return;
      if (response.status === 401) {
        setExpired(true);
      } else if (response.status === 403) {
        setErrors({ form: "You no longer have permission to publish announcements." });
      } else if (response.status === 400 || response.status === 413) {
        const { field, error } = await response.json();
        if (signal.aborted) return;
        const key = ["title", "category", "message"].includes(field) ? field : "form";
        setErrors({ [key]: error });
      } else if (response.status === 201) {
        const { data } = await response.json();
        if (signal.aborted) return;
        onCreated(publishedAnnouncement.parse(data));
        setOpen(false);
      } else {
        throw new Error();
      }
    } catch {
      if (!signal.aborted) setErrors({ form: uncertainPublication });
    } finally {
      window.clearTimeout(timer);
      if (!signal.aborted) {
        activeRequest.current = null;
        setPending(false);
      }
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!pending) changeOpen(next); }}>
      <SheetTrigger asChild>
        <Button
          disabled={disabled}
          aria-description="Admins can create announcements."
          className="shrink-0"
        >
          <Plus size={18} aria-hidden />
          New announcement
        </Button>
      </SheetTrigger>
      <SheetContent closeDisabled={pending}>
        <div className="border-b p-5 pr-14 sm:p-6 sm:pr-16">
          <SheetTitle className="text-xl font-semibold tracking-tight">New announcement</SheetTitle>
          <SheetDescription className="mt-1 text-sm text-muted-foreground">
            Visible to everyone in your workspace.
          </SheetDescription>
        </div>
        <form onSubmit={publish} method="post" noValidate aria-busy={pending} className="flex flex-1 flex-col">
          <fieldset disabled={pending} className="min-w-0 flex-1 space-y-5 p-5 sm:p-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="title">Title</label>
                <CharacterCounter field="title" length={title.length} showFrom={100} />
              </div>
              <Input
                id="title" name="title" required maxLength={announcementLimits.title}
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  clearError("title");
                }}
                placeholder="Give your announcement a title"
                aria-invalid={!!errors.title} aria-describedby="title-limit title-error"
              />
              <p id="title-error" role="alert">{errors.title}</p>
            </div>
            <div className="space-y-2">
              <label htmlFor="category">Category</label>
              <NativeSelect
                id="category" name="category" required defaultValue=""
                onChange={() => clearError("category")}
                aria-invalid={!!errors.category} aria-describedby="category-error"
              >
                <option value="" disabled>Select a category</option>
                {categoryKeys.map((key) => <option key={key} value={key}>{categories[key]}</option>)}
              </NativeSelect>
              <p id="category-error" role="alert">{errors.category}</p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="message">Message</label>
                <CharacterCounter field="message" length={message.length} showFrom={4500} />
              </div>
              <Textarea
                id="message" name="message" required maxLength={announcementLimits.message} rows={9}
                className="max-h-[40dvh] resize-y"
                value={message}
                onChange={(event) => {
                  setMessage(event.target.value);
                  clearError("message");
                }}
                placeholder="Write your message…"
                aria-invalid={!!errors.message} aria-describedby="message-limit message-error"
              />
              <p id="message-error" role="alert">{errors.message}</p>
            </div>
            {errors.form && <p role="alert">{errors.form}</p>}
            {expired && (
              <p role="alert">Your session has expired. Copy your draft before you <a href="/login" className="underline">sign in again</a>.</p>
            )}
          </fieldset>
          <div className="flex flex-col justify-end gap-3 border-t p-5 min-[375px]:flex-row sm:px-6">
            <SheetClose asChild>
              <Button variant="outline" disabled={pending}>Cancel</Button>
            </SheetClose>
            <Button type="submit" disabled={pending || expired} aria-live="polite">
              {pending && <LoaderCircle aria-hidden size={16} className="animate-spin" />}
              {pending ? "Publishing…" : "Publish announcement"}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
