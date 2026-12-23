'use client';

import { useParams } from 'next/navigation';
import { OfferForm } from '@/components/admin/OfferForm';

export default function EditOfferPage() {
  const { id } = useParams<{ id: string }>();
  return <OfferForm offerId={id} />;
}
