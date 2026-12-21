import { redirect } from "next/navigation";

export default function MyLeadsRedirect() {
  redirect("/contacts?type=lead");
}
