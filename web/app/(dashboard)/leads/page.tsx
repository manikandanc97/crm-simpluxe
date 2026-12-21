import { redirect } from 'next/navigation';

export default function LeadsRedirect() {
  redirect('/contacts?type=lead');
}
