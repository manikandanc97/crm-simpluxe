import { redirect } from "next/navigation";

export default async function CompaniesRedirectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  query.set("type", "companies");
  if (params.new === "true") {
    query.set("new", "true");
  }
  redirect(`/contacts?${query.toString()}`);
}
