"use client";

import { useState } from "react";
import { PageHeader } from "../../components/page-header";
import { SearchInput } from "../../components/search-input";
import { Card } from "../../components/ui/card";
import type { TeamMember } from "../api/team/route";
import { CollectionFeedback, useCollection } from "../collection";

export function TeamDirectory() {
  const { collection, retry } = useCollection<TeamMember>("/api/team");
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const members = collection.status === "ready"
    ? collection.items.filter(({ name }) => name.toLowerCase().includes(query))
    : undefined;

  return (
    <>
      <PageHeader title="Team" description="People in your workspace." />
      <div className="mb-5 max-w-md" role="search">
        <SearchInput label="Search team members" value={search} onChange={setSearch} />
      </div>
      <CollectionFeedback status={collection.status} label="team members" retry={retry} />
      {members && (
        <Card className="overflow-hidden">
          <table className="w-full table-fixed text-left text-sm" aria-label="Team members">
            <thead className="bg-muted text-secondary-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium sm:px-6">Name</th>
                <th scope="col" className="w-28 px-4 py-3 font-medium sm:w-1/3 sm:px-6">Role</th>
              </tr>
            </thead>
            <tbody>
              {members.map(({ id, name, role }) => (
                <tr key={id} className="border-t">
                  <th scope="row" className="px-4 py-4 text-[15px] font-medium wrap-anywhere sm:px-6">{name}</th>
                  <td className="px-4 py-4 text-secondary-foreground sm:px-6">{role === "ADMIN" ? "Admin" : "Employee"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!members.length && (
            <p role="status" className="border-t px-4 py-10 text-center text-sm text-secondary-foreground">
              {query ? "No matching team members" : "No team members yet"}
            </p>
          )}
        </Card>
      )}
    </>
  );
}
