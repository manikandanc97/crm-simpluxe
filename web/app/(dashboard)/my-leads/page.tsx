import { redirect } from "next/navigation";

export default function MyLeadsRedirect() {
  redirect("/leads?type=lead");
}
