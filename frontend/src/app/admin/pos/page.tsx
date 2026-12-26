import { redirect } from 'next/navigation';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  redirect(
    (await searchParams).view === 'configure'
      ? '/shop?view=configure'
      : '/shop',
  );
}
