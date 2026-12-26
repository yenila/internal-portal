import { Search } from "lucide-react";
import { Input } from "./ui/input";

type Props = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

export function SearchInput({ label, value, onChange }: Props) {
  return (
    <div className="relative min-w-0">
      <Search aria-hidden className="absolute top-2.5 left-3 text-muted-foreground" size={19} />
      <Input
        className="pl-10"
        type="search"
        aria-label={label}
        placeholder={`${label}…`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
