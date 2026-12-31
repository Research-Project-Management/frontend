import { redirect } from 'next/navigation';

/**
 * Reader requires a paper id. Keep the legacy entry point safe instead of
 * allowing the dynamic collection route to interpret "reader" as a UUID.
 */
export default function ReaderEntryPage() {
  redirect('/library');
}
