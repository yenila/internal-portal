import { useState, type SubmitEvent } from "react";
import { LoaderCircle, Plus } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { NativeSelect } from "../../components/ui/native-select";
import {
  Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger,
} from "../../components/ui/sheet";
import { Textarea } from "../../components/ui/textarea";
import { announcementSchema } from "../../lib/validation";
import { categories, categoryKeys, type Announcement } from "./announcements";

type Props = {
  disabled: boolean;
  onCreated: (item: Announcement) => void;
};

type Errors = Partial<Record<"title" | "message" | "category" | "form", string>>;

export function NewAnnouncement({ disabled, onCreated }: Props) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [expired, setExpired] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");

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
    if (pending || expired) return;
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

    setPending(true);
    setErrors({});
    try {
      const response = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data),
      });
      if (response.status === 401) {
        setExpired(true);
      } else if (response.status === 403) {
        setErrors({ form: "You no longer have permission to publish announcements." });
      } else if (response.status === 400 || response.status === 413) {
        const { field, error } = await response.json();
        const key = ["title", "category", "message"].includes(field) ? field : "form";
        setErrors({ [key]: error });
      } else if (response.status === 201) {
        const { data } = await response.json();
        onCreated(data);
        setOpen(false);
      } else {
        throw new Error();
      }
    } catch {
      setErrors({ form: "Could not confirm publication. Check the list before trying again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!pending) changeOpen(next); }}>
      <SheetTrigger asChild>
        <Button
          disabled={disabled}
          aria-label="New announcement"
          aria-description="Admins can create announcements."
          className="shrink-0 gap-1.5 px-3 sm:gap-2 sm:px-4"
        >
          <Plus size={18} aria-hidden />
          <span>New<span className="hidden sm:inline"> announcement</span></span>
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
          <fieldset disabled={pending} className="min-w-0 flex-1 space-y-6 p-5 sm:p-6">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="title">Title</label>
                <span id="title-limit" className="text-xs text-muted-foreground">{title.length} / 120</span>
              </div>
              <Input
                id="title" name="title" required maxLength={120}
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
                <span id="message-limit" className="text-xs text-muted-foreground">{message.length} / 5000</span>
              </div>
              <Textarea
                id="message" name="message" required maxLength={5000} rows={9}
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
          <div className="flex flex-col-reverse justify-end gap-3 border-t p-5 min-[400px]:flex-row sm:p-6">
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
