import type { ReactNode } from "react";
import { Card } from "./ui/card";

type Props = {
  title: string;
  description: string;
  children?: ReactNode;
};

export function PageHeader({ title, description, children }: Props) {
  return (
    <Card className="mb-5 flex flex-col gap-4 p-5 sm:mb-6 sm:flex-row sm:items-center sm:justify-between sm:p-6">
      <header>
        <h1 className="sm:text-[1.75rem]">{title}</h1>
        <p className="mt-1 text-[15px] text-balance text-muted-foreground">{description}</p>
      </header>
      {children}
    </Card>
  );
}
